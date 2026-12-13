"""W02-R independent, synthetic protocol oracles. Loaded only by recovery_probes.py."""
from functools import partial
import hashlib
import json

W1, W2 = "worker-1", "worker-2"


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def count(events, op, task="A"):
    return sum(item["op"] == op and item["task"] == task for item in events)


def worker_exit(t, staged):
    t.start(t.job())
    _, lease = t.claim(worker=not staged)
    sha = t.candidate()
    if staged:
        t.record_candidate(sha, worker=True)
    prior = t.task(expected="CHECKPOINTED" if staged else "CLAIMED",
                   checkpoint=sha if staged else None, evidence=None)
    delayed = t.req("checkpoint", sha=sha)
    t.refuse(t.req("reconcile", observed="isolated", now_ms=lease["expires_ms"] - 1))
    generations = t.resume()
    t.refuse(delayed)
    t.refuse(t.req("progress", lease=prior["lease"], next="Old process"))
    t.record_candidate(sha)
    t.finish(sha)
    events = t.history()
    check(count(events, "claim") == 2 and count(events, "review") == 1, "lost or double action")
    return {"before_exit": prior["state"], "worker_exit": 87, "generations": generations,
            "completed": 1, "old_checkpoint": prior["checkpoint"]}


def supervisor_exit(t, point):
    t.start(t.job())
    claim = t.req("claim")
    original = t.history()
    t.ask(claim, fault=point, interrupted=True)
    # No direct access to the ledger. A hot journal may need a real writer.
    first = t.first_crash_read()
    recovered = False
    if not first["ok"]:
        check(point == "before-commit", "unexplained post-commit status error")
        t.plan(t.job("B", owner=W2, reviewer=W1))
        recovered = True
    else:
        check(first["tasks"]["A"]["state"] ==
              ("READY" if point == "before-commit" else "CLAIMED"), "wrong post-crash state")
    observed = t.history()
    check(observed[:len(original)] == original, "lost preceding history")
    check(count(observed, "claim") == int(point == "after-commit"), "wrong commit boundary")
    receipt = t.ask(claim)
    t.replay(claim, receipt)
    t.task(expected="CLAIMED", lease=receipt["lease"], generation=receipt["generation"])
    check(count(t.history(), "claim") == 1, "duplicate claim after replay")
    return {"fault": point, "needed_writer": recovered, "final_claims": 1}


def context_reset(t):
    t.start(t.job(), t.job("B", owner=W2, reviewer=W1, deps=["A"]))
    sha = t.staged()
    failed = t.verify(sha, outcome="TIMEOUT")
    when, first = failed["retry_after_ms"], failed["evidence"]
    check(0 < when < 5000, "timeout retry bound")
    t.refuse(t.req("verify", sha=sha, now_ms=when - 1))
    evidence = t.verify(sha, now=when, attempt=2)["evidence"]
    t.task(expected="REVIEW", first_failure=first)
    t.refuse(t.review(sha, evidence))
    t.refuse(t.review(sha, evidence, ack=evidence))
    t.ask(t.review(sha, evidence, ack=first))
    done = t.task(expected="DONE", first_failure=first, evidence=evidence)
    t.claim("B")
    t.ask(t.req("progress", "B", next="Check retained fixture", now_ms=when + 1))
    pending = t.task("B", "CLAIMED", next="Check retained fixture")
    events = t.history()
    record = t.rebuild()
    check(record == {"base": t.base, "head": events[-1]["digest"], "tree": t.git("rev-parse", sha+"^{tree}"),
                     "last_review": [e for e in events if e["op"] == "review"][-1],
                     "reviewed": done, "pending": {"B": pending}, "first_failure": first},
          "fresh interpreter could not reconstruct exact context")
    check(t.history() == events, "context recovery mutated history")
    return {"first_failure": first, "approved": evidence, "pending": "B"}


def expiry(t):
    t.start(t.job())
    _, receipt = t.claim(now=10)
    bound = receipt["expires_ms"]
    check(bound == 60010, "lease length")
    t.ask(t.req("progress", now_ms=20, next="Validate prices"))
    t.ask(t.req("heartbeat", now_ms=30))
    b = t.task(expected="CLAIMED", heartbeat_ms=30, progress_ms=20, next="Validate prices")
    end = b["expires_ms"]
    t.refuse(t.req("progress", now_ms=29, next="Clock regression"))
    sha = t.record_candidate(t.candidate())
    t.refuse(t.req("verify", sha=sha, now_ms=end))
    check(t.status(now_ms=end)["tasks"]["A"]["expired"], "expiry projection wrong")
    check(t.status()["now_ms"] == 30, "projection changed time")
    good = t.verify(sha, now=end-1)
    stale = t.review(sha, good["evidence"], now_ms=end)
    t.refuse(stale)
    t.refuse(t.req("heartbeat", now_ms=end))
    t.refuse(t.req("claim", now_ms=end))
    generations = t.resume()
    t.refuse(stale)
    t.record_candidate(sha)
    t.refuse(t.review(sha, good["evidence"]))
    t.finish(sha, attempt=2)
    t.artifact(good["evidence"])
    return {"generations": generations, "expiry": end, "accepted_reviews": count(t.history(), "review")}


def cap(t):
    t.start(t.job())
    t.claim()
    for moment in range(50000, 300000, 50000):
        t.ask(t.req("heartbeat", now_ms=moment))
        observed = t.task(expected="CLAIMED", heartbeat_ms=moment)["expires_ms"]
        check(observed == min(moment + 60000, 300000), "wrong renewal cap")
    t.refuse(t.req("heartbeat", now_ms=300000))
    return {"absolute_limit": observed}


def bad_plans(t):
    t.start()
    a, b = t.job(), t.job("B", owner=W2, reviewer=W1)
    for tasks in ([a, a], [a, dict(b, reviewer=W2)], [a, dict(b, deps=["Z"])],
                  [dict(a, deps=["B"]), dict(b, deps=["A"])]):
        t.ask(t.req("plan", None, tasks=tasks), denied=True)
        check(not t.status()["tasks"], "partial plan was committed")
    t.plan(a, dict(b, deps=["A"]), t.job("C"))
    t.refuse(t.req("claim", "B"))
    packet, receipt = t.claim()
    t.replay(packet, receipt)
    t.refuse({**packet, "task": "C"})
    t.refuse(t.req("claim", "C"))
    t.refuse(t.req("claim", "B"))
    t.finish(t.record_candidate(t.candidate()))
    t.claim("B")
    return {"invalid_batches": 4, "recovered_dependency": "B"}


def contenders(t, collision):
    first = t.job(paths=["fixture/a.json", "fixture/local"])
    second = t.job("B", owner=W2, reviewer=W1, paths=["fixture/b.json", "fixture/local/north"])
    t.start(first, second, t.job("C", owner="prime", reviewer=W2,
                                 paths=["fixture/c.json", "fixture/locality"]))
    left = t.req("claim")
    right = left if collision == "same-request" else t.req("claim", "B" if collision == "path" else "A")
    responses = t.race(left, right)
    wins = [i for i, response in enumerate(responses) if response["ok"]]
    if collision == "same-request":
        check(wins == [0, 1] and responses[0] == responses[1], "unstable duplicate race")
    else:
        check(len(wins) == 1, "race did not have exactly one winner")
    events = t.history()
    check(sum(e["op"] == "claim" for e in events) == 1, "multiple claim events")
    winner = (left, right)[wins[0]]
    receipt = responses[wins[0]]
    t.replay(winner, receipt)
    t.leases[winner["task"]] = receipt["lease"]
    t.task(winner["task"], "CLAIMED", lease=receipt["lease"])
    t.refuse(t.req("claim", "B" if winner["task"] == "A" else "A"))
    t.claim("C")  # "locality" is a sibling, not a descendant of "local".
    key = winner["task"]
    t.finish(t.record_candidate(t.candidate(key), key), key)
    check(count(t.history(), "review", key) == 1, "wrong winner completion count")
    return {"collision": collision, "winner": key, "entries": len(wins), "committed_claims_at_gate": 1}


def diverged(t):
    sha = t.prepared()
    good = t.verify(sha)["evidence"]
    artifact = t.artifact(good)
    t.git("switch", "-q", "main")
    changed = t.commit({"fixture/base.json": t.fixture(251)})
    check(changed != t.base and changed == t.git("rev-parse", "main"), "missing divergence")
    t.ask({"op": "status"}, denied=True)
    t.ask(t.review(sha, good), denied=True)
    check(hashlib.sha256(artifact.read_bytes()).hexdigest() == good, "lost original evidence")
    return {"changed": changed, "preserved": good}


def arithmetic_failure(t):
    t.start(t.job())
    sha = t.staged(total=251)
    receipt = t.verify(sha, outcome="FAIL")
    first = receipt["evidence"]
    t.task(expected="BLOCKED", first_failure=first, retry_after_ms=None)
    t.refuse(t.review(sha, first, ack=first))
    t.refuse(t.req("verify", sha=sha))
    t.refuse(t.req("seal", None))
    t.artifact(first)
    return {"first_failure": first, "attempts": 1}


def timeouts(t):
    sha = t.prepared()
    now, failures = 0, []
    for attempt in (1, 2, 3):
        receipt = t.verify(sha, outcome="TIMEOUT", now=now, attempt=attempt)
        failures.append(receipt["evidence"])
        t.task(first_failure=failures[0])
        for evidence in failures:
            t.artifact(evidence)
        due = receipt["retry_after_ms"]
        if attempt < 3:
            check(0 < due - now < 5000, "retry is immediate or unbounded")
            t.refuse(t.req("verify", sha=sha, now_ms=due - 1))
            now = due
        else:
            check(due is None, "extra retry scheduled")
    t.refuse(t.req("verify", sha=sha, now_ms=now + 5000))
    t.refuse(t.review(sha, failures[-1], ack=failures[0]))
    return {"attempts": 3, "failures": failures}


def interrupted_test(t):
    sha = t.prepared()
    t.ask(t.req("verify", sha=sha), fault="runner-exit", interrupted=True)
    t.task(expected="RUNNING", evidence=None)
    t.refuse(t.req("verify", sha=sha))
    t.refuse(t.review(sha, "0" * 64))
    generations = t.resume()
    t.refuse(t.req("verify", sha=sha))
    t.record_candidate(sha)
    t.artifact(t.task()["first_failure"])
    t.finish(sha, attempt=2)
    return {"generations": generations, "reviews": count(t.history(), "review")}


def mixed_budget(t):
    """Neither a lapse nor a missing receipt replenishes the three-start budget."""
    sha = t.prepared()
    t.verify(sha)
    t.resume()
    t.record_candidate(sha)
    t.ask(t.req("verify", sha=sha), fault="runner-exit", interrupted=True)
    t.task(expected="RUNNING", attempt=2)
    t.resume()
    t.record_candidate(sha)
    first = t.task()["first_failure"]
    t.artifact(first)
    t.verify(sha, outcome="TIMEOUT", attempt=3)
    t.task(expected="BLOCKED", first_failure=first, retry_after_ms=None, attempt=3)
    t.refuse(t.req("verify", sha=sha))
    t.refuse(t.req("claim"))
    return {"sequence": ["PASS-before-expiry", "INTERRUPTED", "TIMEOUT"], "starts": 3}


def conflict(t):
    t.start(t.job())
    t.claim()
    outside = t.candidate(extra={"fixture/unleased.json": t.fixture()})
    t.refuse(t.req("checkpoint", sha=outside))
    indirect = t.commit({"fixture/a.json": {"quantity": 1, "unit_fils": 10, "total_fils": 10}})
    t.refuse(t.req("checkpoint", sha=indirect))
    sha = t.record_candidate(t.candidate())
    replacement = t.candidate(total=251)
    t.refuse(t.req("checkpoint", sha=replacement))
    t.refuse(t.req("verify", sha=replacement))
    valid = t.verify(sha)["evidence"]  # checkout now contains a different committed total
    t.refuse(t.review(replacement, valid))
    t.refuse(t.review(sha, valid, actor=W1))
    t.refuse(t.review(sha, valid, actor="prime"))
    t.refuse(t.review(sha, "0" * 64))
    reject = {**t.review(sha, valid), "decision": "reject"}
    t.ask(reject)
    t.task(expected="BLOCKED")
    t.refuse(t.review(sha, valid))
    return {"rejected": sha, "not_tested": replacement}


def damaged(t, damage):
    sha = t.prepared()
    previous = None
    if damage == "earlier-failure":
        failed = t.verify(sha, outcome="TIMEOUT")
        previous = failed["evidence"]
        evidence = t.verify(sha, now=failed["retry_after_ms"], attempt=2)["evidence"]
    else:
        evidence = t.verify(sha)["evidence"]
    path = t.artifact(previous or evidence)
    preserved = t.root / "preserved.json"
    path.rename(preserved)
    if damage != "missing":
        path.write_bytes(t.artifact(evidence).read_bytes() if previous else b'{"wrong":true}\n')
    t.ask({"op": "status"}, denied=True)
    ack = {"ack": previous} if previous else {}
    t.ask(t.review(sha, evidence, **ack), denied=True)
    check(hashlib.sha256(preserved.read_bytes()).hexdigest() == (previous or evidence),
          "first bytes overwritten")
    return {"damage": damage, "preserved": previous or evidence}


def seal_pair(t):
    t.start(t.job(), t.job("B", owner=W2, reviewer=W1, deps=["A"]),
            t.job("C"), t.job("D", owner=W2, reviewer=W1, deps=["B"]))
    originals = {}
    for key in ("A", "B"):
        sha = t.staged(key)
        originals[key] = t.finish(sha, key)
    unfinished_sha = t.staged("C")
    old_claim = t.task("C")
    old_progress = t.req("progress", "C", next="Do not resume")
    live_head = t.status()["head"]
    live = dict(op="restore", source=str(t.state), expected_head=live_head)
    t.ask(live, denied=True, state=t.root / "not-sealed")
    head = t.ask(t.req("seal", None))["head"]
    t.ask(old_progress, denied=True)
    journal = t.history()
    check(head == journal[-1]["digest"], "sealed head differs from operator receipt")
    t.ask(live, denied=True, state=t.root / "old-head")
    new = t.root / "restored"
    recover = {**live, "expected_head": head}
    restored = t.ask(recover, state=new)
    t.ask(recover, denied=True, state=t.root / "second-transfer")
    check(restored["epoch"] != t.epoch, "old epoch restored")
    t.state, t.epoch = new, restored["epoch"]
    check(t.status()["mode"] == "HOLD" and t.history()[:len(journal)] == journal,
          "no hold or changed source history")
    t.refuse(old_progress)
    t.refuse(t.req("claim", "D"))
    return originals, old_claim, unfinished_sha, head


def confirm_all(t, originals):
    for key, original in originals.items():
        snap = t.task(key, checkpoint=original["checkpoint"], tested=original["tested"],
                      evidence=original["evidence"])
        t.artifact(snap["evidence"])
        confirm = t.req("confirm", key, sha=snap["tested"], evidence=snap["evidence"])
        t.refuse({**confirm, "actor": snap["owner"]})
        t.refuse({**confirm, "evidence": "0" * 64})
        t.ask(confirm)
        if key == "A":
            check(t.status()["mode"] == "HOLD", "resumed before all confirmations")
            t.refuse(t.req("claim", "D"))
    check(t.status()["mode"] == "ACTIVE", "not released after all confirmations")
    t.task("A", "DONE")
    t.task("B", "DONE")


def transfer(t):
    originals, old, sha, head = seal_pair(t)
    confirm_all(t, originals)
    inert = t.task("C", expired=True, checkpoint=sha)
    check(inert["lease"] and old["lease"] != inert["lease"], "old authority survived")
    t.refuse(t.req("claim", "C"))
    t.refuse(t.req("reconcile", "C", observed="isolated"))  # still has the old lease
    t.leases["C"] = inert["lease"]
    t.refuse(t.req("progress", "C", next="Not yet isolated"))
    t.ask(t.req("reconcile", "C", observed="isolated"))
    _, receipt = t.claim("C")
    check(receipt["generation"] > old["generation"], "unfinished task not fenced")
    t.record_candidate(sha, "C")
    t.finish(sha, "C")
    t.claim("D")
    return {"sealed_head": head, "confirmed": 2, "generation": receipt["generation"]}


def lost_confirmation(t, interruptions):
    originals, _, _, _ = seal_pair(t)
    a = originals["A"]
    proof = dict(sha=a["tested"], evidence=a["evidence"])
    first = None
    for start in range(1, interruptions + 1):
        now = t.status()["now_ms"]
        t.ask(t.req("confirm", **proof), fault="confirm-exit", interrupted=True)
        pending = t.task("A", "DONE", confirm_attempt=start, tested=a["tested"],
                         evidence=a["evidence"], expires_ms=now + 60000)
        check(t.status()["mode"] == "HOLD" and pending["lease"], "interruption lost fence")
        t.leases["A"] = pending["lease"]
        t.refuse(t.req("claim", "D"))
        t.refuse(t.req("confirm", **proof))
        due = pending["expires_ms"]
        t.refuse(t.req("reconcile", observed="isolated", now_ms=due - 1))
        t.ask(t.req("reconcile", observed="isolated", now_ms=due))
        first = first or t.task()["confirm_interruption"]
        t.artifact(first)
        t.task("A", "DONE", confirm_interruption=first, evidence=a["evidence"], attempt=a["attempt"])
    if interruptions == 3:
        check(t.status()["mode"] == "QUARANTINED", "fourth confirmation possible")
        t.task("A", "DONE", blocked_reason="CONFIRM_ATTEMPTS", confirm_attempt=3,
               tested=a["tested"], evidence=a["evidence"])
        t.refuse(t.req("claim", "D"))
        t.refuse(t.req("confirm", **proof))
    else:
        check(t.status()["mode"] == "HOLD", "reconciliation is not review")
        confirm_all(t, originals)
        t.task("A", "DONE", confirm_attempt=2, attempt=a["attempt"], confirm_interruption=first)
    t.artifact(a["evidence"])
    return {"interruptions": interruptions, "mode": t.status()["mode"]}


def untrusted_restore(t):
    originals, _, _, head = seal_pair(t)
    a = originals["A"]
    path = t.artifact(a["evidence"])
    path.rename(t.root / "pre-confirm.json")
    path.write_bytes(b'{"invalid":true}\n')
    t.ask(t.req("confirm", sha=a["tested"], evidence=a["evidence"]), denied=True)
    t.ask(t.req("claim", "D"), denied=True)
    t.ask({"op": "status"}, denied=True)
    return {"prior_head": head, "refused": a["evidence"]}


def unindexed(t):
    sha = t.prepared()
    raw = json.dumps({"outcome": "PASS", "sha": sha}).encode()
    digest = hashlib.sha256(raw).hexdigest()
    directory = t.state / "evidence"
    directory.mkdir(mode=0o700, exist_ok=True)
    with (directory / (digest + ".json")).open("xb") as f:
        f.write(raw)
    t.refuse(t.review(sha, digest))
    t.task(expected="CHECKPOINTED", evidence=None)
    good = t.finish(sha)
    check(good["evidence"] != digest, "orphan substituted for fixed command")
    return {"unindexed": digest, "recognized": good["evidence"]}


def system_time(t):
    t.start(t.job(), clock="system")
    t.refuse(t.req("claim", now_ms=0))
    t.ask({"op": "status", "now_ms": 0}, denied=True)
    _, claim = t.claim()
    check(claim["expires_ms"] > 60000, "system clock did not advance")
    return {"override_refused": True}


def same_tree(t):
    """Equal tree, different authoring event: a review must still bind the exact commit."""
    sha = t.prepared()
    t.git("switch", "-qc", "twin", t.base)
    other = t.commit({"fixture/a.json": t.fixture()}, message="Another synthetic revision")
    tree = t.git("rev-parse", sha + "^{tree}")
    check(other != sha and tree == t.git("rev-parse", other + "^{tree}"), "bad twin control")
    t.refuse(t.req("verify", sha=other))
    proof = t.verify(sha)["evidence"]
    t.refuse(t.review(other, proof))
    accept = t.review(sha, proof)
    t.replay(accept, t.ask(accept))
    t.task(expected="DONE", tested=sha)
    check(count(t.history(), "review") == 1, "twin accepted")
    return {"same_tree": tree, "accepted": sha, "refused": other}


def invalid_envelopes(t):
    t.start(t.job())
    bad = t.req("claim")
    for packet in [
        {**bad, "now_ms": True}, {**bad, "actor": "worker-3"},
        {**bad, "runner": "other"}, {**bad, "op": "unknown"},
        {**bad, "request": "r" * 65}, {**bad, "now_ms": -1},
        (json.dumps(bad)[:-1] + ', "task": "A"}').encode(),
    ]:
        t.refuse(packet)
    t.claim()
    return {"refusals": 7}


CASES = [
    ("01-before-report", partial(worker_exit, staged=False)),
    ("01-after-checkpoint", partial(worker_exit, staged=True)),
    ("02-before-commit", partial(supervisor_exit, point="before-commit")),
    ("02-after-commit", partial(supervisor_exit, point="after-commit")),
    ("03-context", context_reset),
    ("04-expiry", expiry),
    ("04-renewal-bound", cap),
    ("05-dependencies", bad_plans),
    *((f"05-{kind}-{n}", partial(contenders, collision=kind))
      for kind in ("same-request", "same-task", "path") for n in (1, 2)),
    ("06-divergent-base", diverged),
    ("07-wrong-total", arithmetic_failure),
    ("07-timeouts", timeouts),
    ("07-unreported-check", interrupted_test),
    ("07-mixed-budget", mixed_budget),
    ("08-conflict", conflict),
    ("08-altered", partial(damaged, damage="altered")),
    ("08-missing", partial(damaged, damage="missing")),
    ("09-restore", transfer),
    ("09-damaged-hold", untrusted_restore),
    ("09-confirm-resume", partial(lost_confirmation, interruptions=1)),
    ("09-confirm-quarantine", partial(lost_confirmation, interruptions=3)),
    ("10-unindexed", unindexed),
    ("10-system-time", system_time),
    ("10-identical-tree", same_tree),
    ("10-original-failure-replaced", partial(damaged, damage="earlier-failure")),
    ("10-invalid-inputs", invalid_envelopes),
]
