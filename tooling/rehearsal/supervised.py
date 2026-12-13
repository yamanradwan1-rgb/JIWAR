"""Bind a verified synthetic receipt to the existing finite supervisor check.

Only the arithmetic projection enters a fresh disposable Git fixture. This
does not grant product or branch approval and does not test a payment flow.
"""

from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import stat
import sqlite3
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check import need, pack, private, verify

SUPERVISOR = HERE.parent / "supervisor"
MANIFEST = "fd853cf4b4a8143daaa9d7912703820eaee93cb1264ff6a556fb6958f7398bd6"


def digest(raw):
    return sha256(raw).hexdigest()


def frozen():
    entries = []
    for item in sorted(SUPERVISOR.iterdir()):
        node = item.lstat()
        need(stat.S_ISREG(node.st_mode) and node.st_nlink == 1 and item.suffix == ".py")
        entries.append(digest(item.read_bytes()) + "  tooling/supervisor/" + item.name + "\n")
    need(len(entries) == 10 and digest("".join(entries).encode()) == MANIFEST)


def audit(state, current, item, key):
    # One record identifies the checked target; the other is the test result.
    directory = state / "evidence"
    expected = {key + ".json", item["target"] + ".json"}
    need(len(expected) == 2 and {x.name for x in directory.iterdir()} == expected)
    target = private(directory / (item["target"] + ".json"), 4096)
    need(digest(target) == item["target"])
    fields = json.loads(target)
    need(all(fields[k] == item[k] for k in ("input_digest", "sha", "tree")))
    db = sqlite3.connect((state / "ledger.sqlite").as_uri() + "?mode=ro", uri=True)
    try:
        need(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)])
        rows = db.execute("SELECT seq, body, digest FROM events ORDER BY seq").fetchall()
        snapshot = db.execute("SELECT body FROM snapshot").fetchall()
    finally:
        db.close()
    ops = ["init", "plan", "claim", "checkpoint", "progress", "verify:start", "verify"]
    need(len(rows) == current["events"] == len(ops) and len(snapshot) == 1)
    head = "0" * 64
    for number, (seq, body, stamp) in enumerate(rows, 1):
        event = json.loads(body)
        need(seq == event["seq"] == number and digest(body) == stamp and head == event["prev"]
             and event["op"] == ops[number - 1])
        head = stamp
    need(event["receipt"]["evidence"] == key and current["head"] == head
         and event["state_digest"] == digest(snapshot[0][0]))


def exercise(result, folder, bad):
    folder.mkdir()
    repo, state = folder / "repo", folder / "state"
    repo.mkdir()
    env = {"PATH": os.environ["PATH"], "HOME": str(folder), "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_CONFIG_GLOBAL": os.devnull, "GIT_ALLOW_PROTOCOL": "",
           "GIT_AUTHOR_DATE": "2000-01-01T00:00:00Z", "GIT_COMMITTER_DATE": "2000-01-01T00:00:00Z"}

    def git(*args):
        command = ["git", "-c", "user.name=LocalFixture", "-c", "user.email=synthetic.invalid",
                   "-c", "core.hooksPath=" + os.devnull, *args]
        return subprocess.check_output(command, cwd=repo, env=env, stderr=subprocess.PIPE,
                                       timeout=12).decode().strip()

    git("init", "-q", "-b", "main")
    (repo / "start").write_text("private fixture\n")
    git("add", "start")
    git("commit", "-qm", "initial fixture")
    base = git("rev-parse", "HEAD")
    git("switch", "-q", "--detach", base)
    sample = dict(result["projection"])
    if bad:
        sample["total_fils"] -= 1
    (repo / "fixture").mkdir()
    raw = (pack(sample) + "\n").encode()
    (repo / "fixture/item.json").write_bytes(raw)
    git("add", "fixture/item.json")
    git("commit", "-qm", "synthetic projection")
    sha = git("rev-parse", "HEAD")
    need(not git("remote") and git("rev-parse", "main") == base)
    call_number = 0

    def invoke(packet, *, reader=SUPERVISOR, refusal=None):
        nonlocal call_number
        call_number += 1
        proc = subprocess.run([sys.executable, "-I", "-B", reader / "cli.py", state],
                              input=pack(packet).encode(), env=env, cwd=folder,
                              capture_output=True, timeout=45)
        with (folder / "calls.jsonl").open("a") as stream:
            stream.write(pack(dict(seq=call_number, packet=packet, altered=reader != SUPERVISOR,
                                   code=proc.returncode, raw=proc.stdout.decode(),
                                   stderr=digest(proc.stderr))) + "\n")
        answer = json.loads(proc.stdout)
        need(not proc.stderr and proc.returncode == int(refusal is not None))
        need(answer["ok"] is (refusal is None) and answer.get("error") == refusal)
        return answer

    epoch = invoke(dict(op="init", repo=str(repo), clock="manual"))["epoch"]

    def message(op, actor="worker-1", **fields):
        return dict(op=op, actor=actor, request="r" + str(call_number + 1), epoch=epoch, **fields)

    job = dict(id="item", owner="worker-1", reviewer="worker-2", deps=[],
               paths=["fixture/item.json"], base=base)
    invoke(message("plan", "prime", tasks=[job]))
    claim = invoke(message("claim", task="item"))
    grant = dict(task="item", lease=claim["lease"])
    target = dict(sha=sha, **grant)
    invoke(message("checkpoint", **target))
    resume = "recheck receipt " + result["trace"]
    invoke(message("progress", next=resume, **grant))
    status = invoke({"op": "status"})
    task = status["tasks"]["item"]
    need(task["next"] == resume and task["last_checkpoint"] == sha and task["attempt"] == 0)

    # Disable the test only in a separate disposable copy. The policy check must
    # refuse it before the test can run or consume an attempt in this fixture.
    disabled = folder / "disabled"
    shutil.copytree(SUPERVISOR, disabled)
    (disabled / "smoke.py").write_text('raise SystemExit("test disabled")\n')
    invoke(message("verify", **target), reader=disabled, refusal="POLICY")
    need(invoke({"op": "status"}) == status)

    packet = message("verify", **target)
    result_check = invoke(packet)
    current = invoke({"op": "status"})
    need(invoke(packet) == result_check and invoke({"op": "status"}) == current)
    expected = ("FAIL", "BLOCKED") if bad else ("PASS", "REVIEW")
    need((result_check["outcome"], result_check["state"]) == expected)
    key = result_check["evidence"]
    task = current["tasks"]["item"]
    need(task["state"] == expected[1] and task["attempt"] == 1 and task["tested"] == sha
         and task["first_failure"] == (key if bad else None) and task["decision"] is None)
    record = private(state / "evidence" / (key + ".json"), 4096)
    need(digest(record) == key)
    item = json.loads(record)
    need(item["input_digest"] == digest(raw) and item["sha"] == sha
         and item["policy"] == current["policy"] and item["command"] == "fixture-v1"
         and item["outcome"] == expected[0] and item["exit"] == int(bad))
    if bad:
        invoke(message("verify", **target), refusal="STALE_LEASE")
        need(invoke({"op": "status"}) == current)
    audit(state, current, item, key)
    need(git("rev-parse", "main") == base and not git("remote"))
    return {"calls": call_number, "state": task["state"], "outcome": item["outcome"],
            "evidence": key, "sha": sha, "disabled": "POLICY", "events": current["events"]}


def main(session, output):
    need(output.is_absolute() and output.resolve() == output and not output.is_relative_to(session))
    parent = output.parent.lstat()
    need(stat.S_ISDIR(parent.st_mode) and parent.st_uid == os.getuid()
         and stat.S_IMODE(parent.st_mode) == 0o700)
    frozen()
    checked = verify(session)
    output.mkdir()
    report = {"trace": checked["trace"], "database": checked["database"]}
    for name, bad in (("wrong", True), ("correct", False)):
        report[name] = exercise(checked, output / name, bad)
    frozen()
    need(verify(session) == checked)
    with (output / "review.json").open("x") as out:
        out.write(pack(report) + "\n")
    print(pack(report))


if __name__ == "__main__":
    os.umask(0o077)
    try:
        need(len(sys.argv) == 3)
        main(*map(Path, sys.argv[1:]))
    except (ValueError, KeyError, OSError, TypeError, sqlite3.Error, subprocess.SubprocessError):
        raise SystemExit("incomplete supervisor rehearsal")
