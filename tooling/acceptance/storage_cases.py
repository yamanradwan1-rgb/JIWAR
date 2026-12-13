"""Independent W02 protocol-1 examples. Called only by storage_probes.py.

Each case uses a fresh repository and clock domain. No implementation imports,
SQL schema assumptions, sockets, shared tasks, environmental credentials or remotes.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from itertools import count
import json
import os
import shutil
import subprocess

PRIME, OWNER, REVIEWER = "prime", "worker-1", "worker-2"
FIXTURE = {"quantity": 2, "unit_fils": 125, "total_fils": 250}
LIMIT = 30


def check(ok, reason):
    if not ok:
        raise AssertionError(reason)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def digest(b):
    return sha256(b).hexdigest()


def bits(folder):
    return {p.relative_to(folder): digest(p.read_bytes()) for p in folder.rglob("*") if p.is_file()}


def task(name="A", owner=OWNER, *, paths=None, deps=()):
    return dict(id=name, owner=owner, reviewer=REVIEWER if owner == OWNER else OWNER,
                paths=paths or ["fixture/" + name.lower() + ".json"], deps=list(deps))


class Trial:
    def __init__(self, folder, report, transport, env):
        self.folder, self.report, self.env = folder, report, env
        self.transport = transport
        self.repo = folder / "repo"
        self.serial = count()
        self.invoke, self.race = transport.invoke, transport.race
        self.worker_exit = transport.worker_exit
        self.base = self.baseline()
        self.report["base"] = self.base

    def baseline(self):
        self.repo.mkdir()
        self.git("init", "-q", "--template=", "-b", "main", "--object-format=sha1")
        (self.repo / "fixture").mkdir()
        (self.repo / "fixture/base.json").write_bytes(b"{}")
        return self.commit()

    @property
    def state(self):
        return self.transport.state

    def git(self, *args):
        cmd = ["git", "-c", "user.name=W02 fixture", "-c", "user.email=fixture@test.invalid",
               "-c", "core.hooksPath=" + os.devnull, *args]
        proc = subprocess.run(cmd, cwd=self.repo, env=self.env, capture_output=True,
                              timeout=LIMIT, check=True)
        return proc.stdout.decode("ascii").strip()

    def commit(self):
        self.git("add", "--", "fixture")
        self.git("commit", "-q", "-m", "W02 fixture")
        sha = self.git("rev-parse", "HEAD")
        self.report.setdefault("commits", {})[sha] = self.git("rev-parse", "HEAD^{tree}")
        return sha

    def candidate(self, name="A", data=FIXTURE, *, parent=None, extra=False):
        self.git("switch", "-q", "-c", f"branch-{next(self.serial)}", parent or self.base)
        (self.repo / "fixture" / (name.lower() + ".json")).write_bytes(canonical(data))
        if extra:
            (self.repo / "fixture/other.json").write_bytes(b"{}")
        return self.commit()

    def msg(self, op, actor=PRIME, **kwargs):
        return dict(op=op, request=f"test-{next(self.serial)}", actor=actor,
                    epoch=self.epoch, **kwargs)

    def init(self, *items, clock="manual"):
        self.epoch = self.invoke(dict(op="init", repo=str(self.repo), clock=clock))["epoch"]
        check(self.epoch and (self.state / "ledger.sqlite").is_file(), "missing epoch or DB")
        if items:
            self.invoke(self.plan(*items))

    def plan(self, *items):
        return self.msg("plan", tasks=[dict(i, base=self.base) for i in items])

    def status(self, **kwargs):
        s = self.invoke(dict(op="status", **kwargs))
        check(s["epoch"] == self.epoch, "epoch drift")
        return s

    def snapshot(self, name="A"):
        return self.status()["tasks"][name]

    def history(self):
        rows = self.invoke({"op": "history"})["events"]
        status = self.status()
        check(status["events"] == len(rows) and status["head"] == rows[-1]["digest"],
              "event watermark drift")
        check(all(x["seq"] < y["seq"] and x["at_ms"] <= y["at_ms"]
                  for x, y in zip(rows, rows[1:])), "event order")
        with (self.folder / "histories.jsonl").open("ab") as f:
            f.write(canonical(rows) + b"\n")
        return rows

    def claim(self, name="A", actor=OWNER):
        return self.msg("claim", actor, task=name)

    def command_for(self, claim, op, actor=OWNER, name="A", **extra):
        return self.msg(op, actor, task=name, lease=claim["lease"], **extra)

    def staged(self, name="A", data=FIXTURE):
        grant = self.invoke(self.claim(name))
        sha = self.candidate(name, data)
        self.invoke(self.command_for(grant, "checkpoint", name=name, sha=sha))
        return grant, sha

    def reviewed(self, name="A"):
        grant, sha = self.staged(name)
        result = self.invoke(self.command_for(grant, "verify", name=name, sha=sha))
        check(result["outcome"] == "PASS", "passing fixture")
        review = self.command_for(grant, "review", REVIEWER, name, decision="approve",
                                  sha=sha, evidence=result["evidence"])
        return review


def dag(t):
    t.init()
    initial = t.status()
    for pair in [(task(deps=["B"]), task("B", deps=["A"])), (task(), task("B", deps=["Z"])),
                 (task(), task()), (task(), dict(task("B"), reviewer=OWNER)),
                 (task(), task("B", paths=["fixture/../b.json"])),
                 (task(), task("B", paths=["fixture//b.json"]))]:
        t.invoke(t.plan(*pair), False)
    t.invoke(dict(t.plan(task()), actor=OWNER), False)
    t.invoke(dict(t.plan(task()), now_ms=True), False)
    t.invoke(dict(t.plan(task()), extra=True), False)
    t.invoke(b'{"op":"status","op":"status"}', False)
    check(t.status() == initial, "partial plan or rejection mutation")
    t.invoke(t.plan(task(), task("B", REVIEWER, deps=["A"])))
    t.invoke(t.claim("B", REVIEWER), False)
    review = t.reviewed()
    t.invoke(t.claim("B", REVIEWER), False)
    t.invoke(dict(review, actor=OWNER), False)
    t.invoke(dict(review, sha=t.base), False)
    t.invoke(dict(review, evidence="0" * 64), False)
    t.invoke(review)
    check(t.status()["ready"] == ["B"], "dependency not released on approval")
    t.invoke(t.claim("B", REVIEWER))
    check(t.snapshot()["state"] == "DONE", "not done")


def expect_append(before, after, requests):
    """Every distinct winner adds its own event, with the complete prefix intact."""
    keys = ("op", "task", "actor", "epoch")
    expected = {tuple(r[k] for k in keys) for r in requests}
    delta = after[len(before):]
    check(after[:len(before)] == before and len(delta) == len(expected), "event prefix or count")
    check({tuple(e[k] for k in keys) for e in delta} == expected and
          all(e["seq"] == i for i, e in enumerate(delta, len(before) + 1)), "event identity")


def race_claims(t, flavor):
    a, b, parallel = task(), task("B", REVIEWER), False
    if flavor == "same-owner":
        b = task("B")
    if flavor == "exact-path":
        b["paths"] = list(a["paths"])
    if flavor in {"parent-path", "sibling-path"}:
        a["paths"].append("fixture/team")
        b["paths"] = ["fixture/" + ("team" if flavor == "parent-path" else "teams") + "/b.json"]
        parallel = flavor == "sibling-path"
    t.init(a, b)
    initial = t.history()
    first = t.claim()
    rival = t.claim("B", b["owner"])
    batch = {"replay": [first] * 3, "same-task": [first, t.claim(), t.claim()]}.get(
        flavor, [first, rival])
    results = t.race(batch)
    winners = [(r, a) for r, a in zip(batch, results) if a["ok"]]
    check(len(winners) == (3 if flavor == "replay" else 2 if parallel else 1), "race winners")
    events = t.history()
    expect_append(initial, events, [req for req, _ in winners])
    check(len(events) - len(initial) == (2 if parallel else 1), "race claim count")
    for req, reply in winners:
        check(t.invoke(req) == reply and t.snapshot(req["task"])["lease"] == reply["lease"],
              "historical duplicate")
    req = winners[0][0]
    conflict = t.invoke(dict(req, now_ms=1), False)
    t.transport.denied_as(conflict, "REQUEST_CONFLICT")
    check(t.history() == events, "receipt replay mutated history")


def crash(t, fault):
    t.init(task())
    req = t.claim()
    prior = t.history()
    t.invoke(req, fault=fault)
    new = t.history()
    check(new[:len(prior)] == prior and len(new) == len(prior) + int(fault == "after-commit"),
          "partial or lost commit")
    check(t.snapshot()["state"] == ("CLAIMED" if fault == "after-commit" else "READY"),
          "state vs interrupted claim")
    got = t.invoke(req)
    check(got == t.invoke(req) and t.snapshot()["lease"] == got["lease"], "replay identity")
    check(len(t.history()) == len(prior) + 1 and t.history()[-1]["op"] == "claim", "claim count")


def fence(t):
    t.init(task(), task("B"))
    request = t.claim()
    old = t.invoke(request)
    check(old["expires_ms"] == 60_000, "initial expiry")
    t.invoke(t.command_for(old, "progress", now_ms=1, next="check synthetic state"))
    archive = bits(t.state)
    check(t.status(now_ms=60_000)["tasks"]["A"]["expired"], "equality projection")
    check(t.status()["now_ms"] == 1 and archive == bits(t.state), "status wrote state")
    t.invoke(t.command_for(old, "heartbeat", now_ms=0), False)
    for now in range(50_000, 250_001, 50_000):
        t.invoke(t.command_for(old, "heartbeat", now_ms=now))
        row = t.snapshot()
        check(row["progress_ms"] == 1 and row["heartbeat_ms"] == now and
              row["expires_ms"] == min(now + 60_000, 300_000), "heartbeat changed progress or cap")
    t.invoke(t.command_for(old, "reconcile", PRIME, observed="isolated", now_ms=299_999), False)
    t.invoke(t.command_for(old, "heartbeat", now_ms=300_000), False)
    t.invoke(dict(t.claim("B"), now_ms=300_000), False)
    t.invoke(t.command_for(old, "reconcile", PRIME, observed="isolated", now_ms=300_000))
    fresh = t.invoke(t.claim())
    check(old["lease"] != fresh["lease"] and fresh["generation"] > old["generation"], "fence")
    t.invoke(t.command_for(old, "progress", next="late"), False)
    check(t.invoke(request) == old and t.snapshot()["lease"] == fresh["lease"], "resurrection")


def checkpoint_scope(t):
    t.init(task())
    grant = t.invoke(t.claim())
    first = t.candidate()
    alternate = t.candidate(data=dict(FIXTURE, total_fils=1))
    descendant = t.candidate(data=dict(FIXTURE, total_fils=2), parent=first)
    for sha in [t.base, first[:8], descendant, t.candidate(extra=True)]:
        t.invoke(t.command_for(grant, "checkpoint", sha=sha), False)
    t.invoke(t.command_for(grant, "checkpoint", sha=first))
    t.invoke(t.command_for(grant, "checkpoint", sha=alternate), False)
    t.invoke(t.command_for(grant, "verify", sha=alternate), False)
    t.git("switch", "-q", "--detach", alternate)
    result = t.invoke(t.command_for(grant, "verify", sha=first))
    check(result["outcome"] == "PASS" and t.snapshot()["tested"] == first, "checked worktree")


def interruption(t, runner):
    t.init(task())
    grant = t.invoke(t.claim())
    sha = t.candidate()
    checkpoint = t.command_for(grant, "checkpoint", sha=sha)
    verify = t.command_for(grant, "verify", sha=sha)
    if runner:
        t.invoke(checkpoint)
        t.invoke(verify, fault="runner-exit")
        state = "RUNNING"
    else:
        t.worker_exit(checkpoint)
        state = "CHECKPOINTED"
    current = t.snapshot()
    check(current["state"] == state and current["checkpoint"] == sha and not current["evidence"],
          "incorrect recovery from interruption")
    t.invoke(t.command_for(grant, "reconcile", PRIME, observed="isolated", now_ms=60_001))
    retained = t.snapshot()
    check(retained["last_checkpoint"] == sha and retained["checkpoint"] is None and
          retained["state"] == "READY" and retained["lease"] is None, "lost or live stage")
    next_claim = t.invoke(t.claim())
    fresh = t.snapshot()
    check(fresh["last_checkpoint"] == sha and fresh["checkpoint"] is None and
          fresh["tested"] is None and fresh["evidence"] is None and
          fresh["attempt"] == int(runner) and next_claim["generation"] > grant["generation"],
          "reissued task inherited active work")
    t.invoke(verify, False)
    t.invoke(t.command_for(next_claim, "verify", sha=sha), False)
    t.invoke(t.command_for(next_claim, "checkpoint", sha=sha))
    t.invoke(t.command_for(next_claim, "verify", sha=sha))
    final = t.snapshot()
    check(final["state"] == "REVIEW" and final["tested"] == sha and
          final["attempt"] == 1 + int(runner), "new attempt not isolated")


def denied(t, kind):
    t.init(task())
    if kind == "total":
        claim, sha = t.staged(data=dict(FIXTURE, total_fils=1))
        result = t.invoke(t.command_for(claim, "verify", sha=sha))
        check(result["outcome"] == "FAIL" and result["evidence"] == t.snapshot()["first_failure"],
              "failure not retained")
        t.invoke(t.command_for(claim, "verify", sha=sha), False)
    else:
        t.invoke(dict(t.reviewed(), decision="reject"))
    check(t.snapshot()["state"] == "BLOCKED", "rejected task eligible")
    t.invoke(t.msg("seal"), False)


def transient(t, exhaust):
    t.init(task())
    grant, sha = t.staged()
    verify = t.command_for(grant, "verify", sha=sha)
    now = 0
    for attempt in range(1, 4 if exhaust else 2):
        req = dict(verify, now_ms=now, request=f"timeout-{attempt}")
        result = t.invoke(req, fault="timeout")
        check((result["outcome"], result["attempt"]) == ("TIMEOUT", attempt), "timeout attempt")
        if attempt == 1:
            first = result["evidence"]
        row = t.snapshot()
        check(row["first_failure"] == first and row["attempt"] == attempt, "first failure")
        check(t.invoke(req) == result and t.snapshot() == row, "replayed timeout mutated state")
        if attempt < 3:
            deadline = result["retry_after_ms"]
            check(now < deadline <= now + 5000 and row["state"] == "RETRY", "backoff bounds")
            t.invoke(dict(verify, request=f"early-{attempt}", now_ms=deadline - 1), False)
            now = deadline
    if exhaust:
        check(row["state"] == "BLOCKED", "retry ceiling")
        t.invoke(dict(verify, now_ms=now + 5000), False)
        return
    success = t.invoke(dict(verify, now_ms=now))
    check(success["outcome"] == "PASS" and success["attempt"] == 2, "scheduled retry")
    review = t.command_for(grant, "review", REVIEWER, sha=sha,
                           decision="approve", evidence=success["evidence"])
    t.invoke(review, False)
    t.invoke(dict(review, ack="0" * 64), False)
    t.invoke(dict(review, ack=first))
    check(t.snapshot()["first_failure"] == first and t.snapshot()["state"] == "DONE", "ack")


def corruption(t, mode):
    t.init(task())
    review = t.reviewed()
    history = t.history()
    evidence = t.state / "evidence" / (review["evidence"] + ".json")
    check(evidence.is_file(), "missing evidence file")
    if mode == "missing":
        evidence.rename(t.folder / "withheld.json")
    elif mode == "altered":
        evidence.write_bytes(canonical({"status": "synthetic edit"}))
    elif mode == "changed-base":
        t.git("switch", "-q", "main")
        (t.repo / "fixture/base.json").write_bytes(canonical(FIXTURE))
        check(t.commit() != t.base, "base control")
    else:
        db = t.state / "ledger.sqlite"
        data = db.read_bytes()
        old = history[-2]["digest"].encode()
        check(old in data, "history digest not addressable; inspect fixture format")
        db.write_bytes(data.replace(old, b"0" * len(old)))
    t.invoke({"op": "status"}, False)
    t.invoke(review, False)


def transfer(t):
    t.init(task(), task("B"), task("C"), task("D", REVIEWER))
    confirmations = []
    for name in "AB":
        req = t.reviewed(name)
        t.invoke(req)
        confirmations.append(dict(task=name, sha=req["sha"], evidence=req["evidence"]))
    stale = t.invoke(t.claim("C"))
    prior = t.history()
    claim = t.claim("D", REVIEWER)
    sealed = t.invoke(t.msg("seal"))
    t.invoke(claim, False)
    restore = dict(op="restore", source=str(t.state), expected_head=sealed["head"])
    t.invoke(dict(restore, expected_head="0" * 64), False, target=t.folder / "invalid")
    destinations = [t.folder / "transfer-a", t.folder / "transfer-b"]
    answers = t.race([restore, restore], targets=destinations)
    winners = [(dst, a) for dst, a in zip(destinations, answers) if a["ok"]]
    check(len(winners) == 1, "more or less than one restore")
    t.transport.state, ack = winners[0]
    check(ack["epoch"] != t.epoch, "old epoch after restore")
    t.epoch = ack["epoch"]
    check(t.status()["mode"] == "HOLD", "restore not fenced")
    check(t.history()[:len(prior)] == prior, "lost event prefix")
    t.invoke(claim, False)
    for item in confirmations:
        t.invoke(t.claim("D", REVIEWER), False)
        t.invoke(t.msg("confirm", OWNER, **item), False)
        t.invoke(t.msg("confirm", REVIEWER, **dict(item, evidence="0" * 64)), False)
        t.invoke(t.msg("confirm", REVIEWER, **item))
    check(t.status()["mode"] == "ACTIVE", "no resume after independent confirmations")
    t.invoke(claim, False)
    t.invoke(t.command_for(stale, "heartbeat", name="C"), False)
    current = t.snapshot("C")
    check(current["expired"] and current["lease"] != stale["lease"], "live lease transferred")
    t.invoke(t.claim("C"), False)
    t.invoke(t.command_for(current, "reconcile", PRIME, name="C", observed="isolated"))
    fresh = t.invoke(t.claim("C"))
    check(fresh["generation"] > stale["generation"], "restore generation reused")
    t.invoke(restore, False, target=t.folder / "repeated")


def expect_approval(request, receipt, task_row, generation):
    sha, proof = request["sha"], request["evidence"]
    check(receipt["ok"] is True and receipt["state"] == "DONE" and
          receipt["sha"] == sha and receipt["evidence"] == proof, "wrong approval receipt")
    check(task_row["state"] == "DONE" and task_row["decision"] == "approve" and
          task_row["checkpoint"] == task_row["tested"] == sha and task_row["evidence"] == proof
          and task_row["owner"] == OWNER and task_row["reviewer"] == REVIEWER and
          task_row["lease"] is None and task_row["generation"] == generation, "wrong DONE target")


def late_review(t):
    """A new owner-generation tests the same object; its predecessor cannot authorize it."""
    t.init(task())
    old = t.reviewed()
    t.transport.denied_as(t.invoke(dict(old, now_ms=60_000), False), "EXPIRED")
    t.invoke(t.command_for(old, "reconcile", PRIME, observed="isolated", now_ms=60_000))
    fresh = t.invoke(t.claim())
    t.invoke(t.command_for(fresh, "checkpoint", sha=old["sha"]))
    result = t.invoke(t.command_for(fresh, "verify", sha=old["sha"]))
    check(result["outcome"] == "PASS" and result["evidence"] != old["evidence"], "old proof")
    t.transport.denied_as(t.invoke(dict(old, request="late-approval"), False), "STALE_LEASE")
    check(t.snapshot()["state"] == "REVIEW", "stale reviewer released task")
    current = t.command_for(fresh, "review", REVIEWER, sha=old["sha"], decision="approve",
                            evidence=result["evidence"])
    before = t.history()
    pair = [current, dict(current, request="second-approval")]
    replies = t.race(pair)
    winners = [(q, r) for q, r in zip(pair, replies, strict=True) if r["ok"]]
    check(len(winners) == 1 and not any(e["op"] == "review" for e in before), "duplicate approval")
    winner, reply = winners[0]
    history, done = t.history(), t.snapshot()
    expect_append(before, history, [winner])
    expect_approval(winner, reply, done, fresh["generation"])
    check(t.invoke(winner) == reply and t.history() == history and t.snapshot() == done,
          "approval not idempotent")


def expect_window(before, after, verification, rival, expiry):
    """Check the ordered durable effects, not which thread returned first."""
    start = dict(verification, op="verify:start")
    steps = [start, rival] if expiry else [start, rival, verification]
    check(after[:len(before)] == before, "overlap prefix changed")
    check([e["op"] for e in after[len(before):]] == [step["op"] for step in steps],
          "inconclusive: start/competing claim/finish window not established")
    for index, request in enumerate(steps, len(before)):
        expect_append(after[:index], after[:index + 1], [request])
        expected_clock = rival["now_ms"] if index > len(before) else 0
        check(after[index]["at_ms"] == expected_clock, "overlap clock")


def expect_expired(deny, answer, task_row, grant, sha):
    deny(answer, "EXPIRED")
    check(not {"outcome", "evidence", "sha"} & answer.keys(), "denial provided result")
    check(task_row["state"] == "RUNNING" and task_row["expired"] is True and
          task_row["lease"] == grant["lease"] and task_row["generation"] == grant["generation"]
          and task_row["attempt"] == 1 and task_row["checkpoint"] == sha and
          task_row["tested"] is None and task_row["evidence"] is None, "late result active")


def expect_reset(task_row, grant, sha, fresh=None):
    check(task_row["last_checkpoint"] == sha and task_row["attempt"] == 1 and
          all(task_row[key] is None for key in ("active_run", "target", "checkpoint",
                                                "tested", "evidence")), "active result inherited")
    if fresh is None:
        check(task_row["state"] == "READY" and task_row["lease"] is None and
              task_row["generation"] == grant["generation"], "not reconciled")
    else:
        check(task_row["state"] == "CLAIMED" and not task_row["expired"] and fresh["lease"] and
              task_row["lease"] == fresh["lease"] != grant["lease"] and
              task_row["generation"] == fresh["generation"] == grant["generation"] + 1,
              "reissue not exactly once")


def finish_expiry(t, grant, sha, after):
    reconcile = t.command_for(grant, "reconcile", PRIME, observed="isolated")
    t.invoke(reconcile)
    recovered = t.history()
    expect_append(after, recovered, [reconcile])
    expect_reset(t.snapshot(), grant, sha)
    claim = t.claim()
    fresh = t.invoke(claim)
    expect_append(recovered, t.history(), [claim])
    expect_reset(t.snapshot(), grant, sha, fresh)


def running(t, expiry=False):
    """The observer reduces scheduling noise; only the recorded order can prove overlap."""
    t.init(task(), task("B", REVIEWER))
    grant, sha = t.staged()
    verification = t.command_for(grant, "verify", sha=sha)
    rival = dict(t.claim("B", REVIEWER), now_ms=60_001 if expiry else 0)
    competitor = None
    with t.transport.pending(rival) as submit:
        before = t.history()
        check([e["op"] for e in before] == ["init", "plan", "claim", "checkpoint"],
              "unexpected history before verification")
        with ThreadPoolExecutor(max_workers=1) as pool:
            job = pool.submit(t.invoke, verification, None, fault="timeout")
            for _ in range(8):
                if job.done():
                    break
                if t.snapshot()["state"] == "RUNNING":
                    competitor = submit()
                    break
            answer = job.result(timeout=LIMIT)
    after = t.history()
    check(competitor is not None, "inconclusive: missed RUNNING; no competing claim sent")
    expect_window(before, after, verification, rival, expiry)
    b = t.snapshot("B")
    check(b["state"] == "CLAIMED" and b["lease"] == competitor["lease"] and
          b["generation"] == competitor["generation"], "competing claim mismatch")
    if expiry:
        expect_expired(t.transport.denied_as, answer, t.snapshot(), grant, sha)
        finish_expiry(t, grant, sha, after)
    else:
        check(answer["ok"] and answer["outcome"] == "TIMEOUT" and
              t.snapshot()["state"] == "RETRY", "timeout not observed")


def orphan(t):
    t.init(task())
    grant, sha = t.staged()
    payload = canonical({"outcome": "PASS", "sha": sha})
    key = digest(payload)
    folder = t.state / "evidence"
    folder.mkdir(mode=0o700, exist_ok=True)
    with (folder / (key + ".json")).open("xb") as f:
        f.write(payload)
    t.invoke(t.command_for(grant, "review", REVIEWER, decision="approve", sha=sha,
                           evidence=key), False)
    t.invoke(t.msg("seal"), False)


def system_clock(t):
    t.init(task(), clock="system")
    t.invoke(dict(t.claim(), now_ms=1), False)
    t.invoke(dict(op="status", now_ms=1), False)
    t.invoke(t.claim())
    check(t.snapshot()["state"] == "CLAIMED", "system clock")


def held_writer(t):
    t.init(task())
    before, claim = t.history(), t.claim()
    with t.transport.writer_lock():
        t.transport.denied_as(t.invoke(claim, False), "BUSY")
    check(t.history() == before and t.snapshot()["state"] == "READY", "partial claim")
    grant = t.invoke(claim)
    expect_append(before, t.history(), [claim])
    row = t.snapshot()
    check(row["state"] == "CLAIMED" and row["owner"] == OWNER and
          row["generation"] == grant["generation"] == 1 and
          row["lease"] == grant["lease"] and row["lease"], "wrong claim after release")


def missing_candidate(t):
    """New object store, identical main; preserve the synthetic original, no deletion."""
    t.init(task(), task("B", REVIEWER, deps=["A"]))
    approval = t.reviewed()
    t.invoke(approval)
    check(t.status()["ready"] == ["B"] and t.git("cat-file", "-t", approval["sha"]) == "commit",
          "missing-candidate prerequisite")
    t.repo.rename(t.folder / "preserved")
    check(t.baseline() == t.base and t.git("rev-list", "--all") == t.base, "genesis changed")
    try:
        t.git("cat-file", "-e", approval["sha"])
    except subprocess.CalledProcessError:
        pass  # Candidate is intentionally absent; main is still readable.
    else:
        raise AssertionError("same-base control still contains candidate")
    status = t.invoke({"op": "status"}, None)
    claim = t.invoke(t.claim("B", REVIEWER), None)
    check(not status["ok"] and not claim["ok"], "missing source still trusted")


def missing_baseline(t, suffix, kind):
    """Omit only one loose object from a duplicate of the disposable fixture."""
    t.init(task(), task("B", REVIEWER, deps=["A"]))
    approval = t.reviewed()
    t.invoke(approval)
    check(t.status()["ready"] == ["B"], "missing-baseline prerequisite")
    oid = t.git("rev-parse", t.base + suffix)
    check(t.git("cat-file", "-t", oid) == kind, "incorrect baseline object")
    check(not any(p.is_symlink() for p in t.repo.rglob("*")), "unexpected fixture link")
    preserved = t.folder / "intact"
    t.repo.rename(preserved)
    absent = preserved / ".git" / "objects" / oid[:2] / oid[2:]
    before = bits(preserved)
    expected = dict(before)
    del expected[absent.relative_to(preserved)]  # Manifest only. Never change the original.

    def omit(directory, names):
        return [name for name in names if os.path.join(directory, name) == str(absent)]

    shutil.copytree(preserved, t.repo, ignore=omit)
    check(bits(preserved) == before and bits(t.repo) == expected, "not a single omission")
    main = t.repo / ".git" / "refs" / "heads" / "main"
    check(main.read_text().strip() == t.base and
          t.git("cat-file", "-t", approval["sha"]) == "commit", "reference or candidate lost")
    try:
        t.git("cat-file", "-e", oid)
    except subprocess.CalledProcessError:
        pass  # The sole missing object is the selected baseline component.
    else:
        raise AssertionError("omitted object resolved")
    status = t.invoke({"op": "status"}, None)
    grant = t.invoke(t.claim("B", REVIEWER), None)
    check(not status["ok"] and not grant["ok"], "incomplete baseline still trusted")


def scenario(fn, label="", *args):
    def run(folder, report, transport, env):
        t = Trial(folder, report, transport, env)
        fn(t, *args)
    run.__name__ = fn.__name__ + ("-" + label if label else "")
    return run


CASES = [scenario(dag), scenario(fence), scenario(checkpoint_scope), scenario(transfer)]
CASES += [scenario(race_claims, f"{key}-{i}", key) for i in (1, 2) for key in
          ("replay", "same-task", "same-owner", "exact-path", "parent-path", "sibling-path")]
CASES += [scenario(crash, key, key) for key in ("before-commit", "after-commit")]
CASES += [scenario(interruption, "runner", True), scenario(interruption, "worker", False),
          scenario(transient, "exhaust", True), scenario(transient, "ack", False)]
CASES += [scenario(denied, key, key) for key in ("total", "reviewer")]
CASES += [scenario(corruption, key, key) for key in ("missing", "altered", "changed-base", "chain")]
CASES += [scenario(late_review), scenario(running), scenario(orphan), scenario(system_clock)]
CASES += [scenario(held_writer), scenario(running, "expiry", True)]
CASES += [scenario(missing_candidate)]
CASES += [scenario(missing_baseline, label, suffix, kind) for label, suffix, kind in [
    ("commit", "", "commit"), ("tree", "^{tree}", "tree"),
    ("subtree", ":fixture", "tree"), ("blob", ":fixture/base.json", "blob"),
]]
