"""Supervised W02-S acceptance entry. Only disposable local fixtures, never hotel data.

Python 3.12+ on Linux: python3 -I -B tooling/acceptance/storage_probes.py
  {--volume-only | /absolute/reviewed/supervisor/cli.py} /absolute/new/run
The first mode measures this filesystem only. Never supply an unreviewed CLI.
Use --guards-only without a destination for synthetic oracle checks (no subject).
"""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Event, Lock
from contextlib import closing, contextmanager, ExitStack
from hashlib import sha256
from pathlib import Path
from time import perf_counter_ns as clock
import datetime
import json
import math
import os
import resource
import runpy
import select
import shutil
import sqlite3
import subprocess
import sys

PY = [sys.executable, "-I", "-B"]
SELF = Path(__file__).resolve()
CASES = SELF.with_name("storage_cases.py")
ACTORS = ("prime", "worker-1", "worker-2")
ROUNDS = 40
LIMIT = 30
DB = "volume.sqlite"


def check(condition, reason):
    if not condition:
        raise AssertionError(reason)


def digest(data):
    return sha256(data).hexdigest()


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def elapsed(start):
    return (clock() - start) / 1e6


def distribution(values):
    ordered = sorted(values)
    return {"n": len(ordered), **{
        name: ordered[math.ceil(len(ordered) * percentile / 100) - 1]
        for name, percentile in (("p50", 50), ("p95", 95), ("max", 100))
    }}


def environment(root):
    # No inherited repository, credentials, hooks, user configuration or external remotes.
    return dict(PATH=os.path.dirname(shutil.which("git")) + os.pathsep + os.defpath,
                HOME=str(root), TMPDIR=str(root), LANG="C.UTF-8", LC_ALL="C.UTF-8",
                GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_TERMINAL_PROMPT="0",
                GIT_AUTHOR_DATE="2000-01-01T00:00:00Z", GIT_COMMITTER_DATE="2000-01-01T00:00:00Z")


@contextmanager
def child(args, cwd):
    proc = subprocess.Popen(args, cwd=cwd, env=environment(cwd), stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=0)
    try:
        yield proc
    finally:
        if proc.poll() is None:
            proc.kill()  # Only this disposable subprocess, never a worker or service.
        proc.communicate(timeout=LIMIT)


def connection(path, create=False):
    db = sqlite3.connect(path.as_uri() + ("?mode=rwc" if create else "?mode=rw"),
                         uri=True, timeout=2.0, autocommit=True)
    try:
        if create:
            db.execute("PRAGMA journal_mode=DELETE")
        db.execute("PRAGMA synchronous=EXTRA")
        db.execute("PRAGMA foreign_keys=ON")
        for key, expected in [("synchronous", 3), ("journal_mode", "delete"),
                              ("busy_timeout", 2000), ("foreign_keys", 1), ("locking_mode", "normal")]:
            check(db.execute("PRAGMA " + key).fetchone() == (expected,), key)
        return db
    except BaseException:
        db.close()
        raise


def send(row):
    print(encode(row).decode(), flush=True)


def receive(proc):
    check(select.select([proc.stdout], [], [], LIMIT)[0], "writer deadline")
    line = proc.stdout.readline(2048)
    check(line.endswith(b"\n"), "writer missing or malformed output")
    return json.loads(line)


def writer(actor):
    """A real separate interpreter, synchronized with the controller over pipes."""
    check(actor in (*ACTORS, "busy", "before", "after"), "writer identity")
    with closing(connection(Path.cwd() / DB)) as db:
        check(db.execute("PRAGMA application_id").fetchone() == (230209,), "fixture DB only")
        if actor in ("before", "after"):
            db.execute("PRAGMA cache_size=4")
            db.execute("BEGIN IMMEDIATE")
            db.execute("UPDATE lump SET body=zeroblob(1048576)")
            db.execute("INSERT INTO witness VALUES ('committed')")
            if actor == "after":
                db.execute("COMMIT")
            os._exit(73 if actor == "before" else 74)  # No normal connection cleanup.
        if actor == "busy":
            start = clock()
            try:
                db.execute("BEGIN IMMEDIATE")
            except sqlite3.OperationalError as err:
                send([err.sqlite_errorname, elapsed(start)])
                return
            raise AssertionError("second writer acquired during reservation")
        send("ready")
        for turn in range(ROUNDS):
            check(sys.stdin.buffer.read(1) == b"!", "barrier lost")
            start = clock()
            try:
                db.execute("BEGIN IMMEDIATE")
                acquired = elapsed(start)
                db.execute("INSERT INTO marks VALUES (?, ?)", (turn, actor))
                db.execute("COMMIT")
                send(["ok", acquired, elapsed(start)])
            except sqlite3.OperationalError as err:
                if db.in_transaction:
                    db.execute("ROLLBACK")
                send([err.sqlite_errorname, None, elapsed(start)])


def launch(directory, actor):
    return child([*PY, str(SELF), "_fixture_writer", actor], directory)


def inspect_volume(path, expected, marks):
    with closing(connection(path)) as db:
        check(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "integrity")
        check(not db.execute("PRAGMA foreign_key_check").fetchall(), "foreign keys")
        rows = db.execute("SELECT * FROM marks ORDER BY turn,actor").fetchall()
        check(rows == marks, "lost or duplicate mark")
        check(db.execute("SELECT * FROM witness").fetchall() == expected, "atomic witness")
        body = db.execute("SELECT body FROM lump").fetchone()[0]
        check(body == (bytes(1048576) if expected else b"first"), "atomic body")
        return digest(encode([rows, expected, digest(body)]))


def contention(case, report):
    """Per-round simultaneous release; collect each raw sample before summarizing."""
    raw = []
    with ExitStack() as stack:
        peers = [stack.enter_context(launch(case, name)) for name in ACTORS]
        check(all(receive(p) == "ready" for p in peers), "not all writers ready")
        for _ in range(ROUNDS):
            for p in peers:
                p.stdin.write(b"!")
            raw.append([receive(p) for p in peers])
        check(all(p.wait(timeout=LIMIT) == 0 for p in peers), "writer failed")
    (case / "samples.json").write_bytes(encode(raw))
    all_rows = [row for group in raw for row in group]
    ok = [r for r in all_rows if r[0] == "ok"]
    report["busy_errors"] = sum(r[0] == "SQLITE_BUSY" for r in all_rows)
    check(len(ok) == len(ACTORS) * ROUNDS, "contended writer failure")
    report["acquisition_ms"] = distribution([r[1] for r in ok])
    report["transaction_ms"] = distribution([r[2] for r in ok])
    report["acquisition_by_actor_ms"] = {
        name: distribution([group[i][1] for group in raw]) for i, name in enumerate(ACTORS)
    }
    return sorted((turn, name) for turn in range(ROUNDS) for name in ACTORS)


def block_writer(case, db, report):
    db.execute("BEGIN IMMEDIATE")
    db.execute("INSERT INTO marks VALUES (-1, 'uncommitted')")
    try:
        with launch(case, "busy") as p:
            code, wait = receive(p)
            report["held_writer"] = {"code": code, "wait_ms": wait}
            check(p.wait(timeout=LIMIT) == 0 and code == "SQLITE_BUSY", "busy control")
            check(1800 <= wait <= 5000, "2 s timeout outside declared observation band")
    finally:
        db.execute("ROLLBACK")


def volume(case, report):
    path = case / DB
    journal = case / (DB + "-journal")
    with closing(connection(path, create=True)) as db:
        db.executescript("""
            PRAGMA application_id=230209;
            CREATE TABLE marks(turn INTEGER, actor TEXT, PRIMARY KEY(turn,actor));
            CREATE TABLE witness(label TEXT PRIMARY KEY);
            CREATE TABLE lump(body BLOB NOT NULL);
            INSERT INTO lump VALUES (x'6669727374');
        """)
        report["initial_bytes"] = path.stat().st_size
        block_writer(case, db, report)
    marks = contention(case, report)
    before = inspect_volume(path, [], marks)
    with launch(case, "before") as p:
        check(p.wait(timeout=LIMIT) == 73, "missing pre-commit crash")
    report["rollback_journal_bytes"] = journal.stat().st_size
    check(report["rollback_journal_bytes"] > 512, "no recovery journal")
    start = clock()
    check(inspect_volume(path, [], marks) == before and not journal.exists(), "rollback")
    report["rollback_check_ms"] = elapsed(start)
    with launch(case, "after") as p:
        check(p.wait(timeout=LIMIT) == 74, "missing post-commit crash")
    expected = [("committed",)]
    after = inspect_volume(path, expected, marks)
    check(before != after and not journal.exists(), "commit not durable across restart")
    target = case / "copy.sqlite"
    start = clock()
    with closing(connection(path)) as source, closing(connection(target, create=True)) as dest:
        source.backup(dest)
    check(inspect_volume(target, expected, marks) == after, "backup mismatch")
    report.update(backup_check_ms=elapsed(start), logical_digest=after,
                  final_bytes=path.stat().st_size, backup_bytes=target.stat().st_size)


def resources():
    data = []
    for name in (resource.RUSAGE_SELF, resource.RUSAGE_CHILDREN):
        r = resource.getrusage(name)
        data.append({"cpu_s": r.ru_utime + r.ru_stime, "maxrss_kib": r.ru_maxrss})
    return data


def case_result(root, fn, *args):
    case = root / fn.__name__
    case.mkdir()
    result = {"case": fn.__name__, "passed": False}
    start = clock()
    try:
        if args:
            cli, env = args
            fn(case, result, Channel(case, result, cli, env), env)
        else:
            fn(case, result)
        result["passed"] = True
    except Exception as err:
        result["failure_type"] = type(err).__name__
        if type(err) is AssertionError:
            result["reason"] = str(err)
        # Private diagnostics retain first stack; never publish per-run directories.
        import traceback
        (case / "failure.txt").write_text(traceback.format_exc())
    result["ms"] = elapsed(start)
    (case / "result.json").write_bytes(encode(result))
    send({"case": fn.__name__, "passed": result["passed"]})
    return result


def unique(items):
    check(len(dict(items)) == len(items), "duplicate reply keys")
    return dict(items)


def outcome(code, body, expected):
    obj = json.loads(body, object_pairs_hook=unique)
    check(isinstance(obj, dict) and obj.get("ok") is (code == 0), "ambiguous reply")
    if code:
        check(isinstance(obj.get("error"), str) and obj["error"].strip(), "missing error")
        check("lease" not in obj and "receipt" not in obj, "refusal with receipt")
    if expected is not None:
        check(expected is obj["ok"], "unexpected CLI verdict")
    return obj


class Channel:
    """The subject is always a subprocess, never an imported Python module."""
    def __init__(self, folder, report, cli, env):
        self.folder, self.report, self.env = folder, report, env
        self.state = folder / "state"
        self.command = [*PY, str(cli)]
        self.lock = Lock()
        self.report.update(cli_calls=0, refused=0)

    @contextmanager
    def writer_lock(self):
        # Only on a fresh, synthetic CLI state; no access to its private schema.
        uri = (self.state / "ledger.sqlite").as_uri() + "?mode=rw"
        with closing(sqlite3.connect(uri, uri=True, timeout=2, autocommit=True)) as db:
            check(db.execute("PRAGMA journal_mode").fetchone() == ("delete",), "journal mode")
            db.execute("PRAGMA synchronous=EXTRA")
            check(db.execute("PRAGMA synchronous").fetchone() == (3,), "connection setting")
            db.execute("BEGIN IMMEDIATE")
            start = clock()
            try:
                yield
            finally:
                self.report["blocked_command_ms"] = elapsed(start)
                db.execute("ROLLBACK")

    def worker_exit(self, checkpoint):
        wrapper = [*PY, str(SELF), "_worker_stop", self.command[-1], str(self.state)]
        start = clock()
        proc = subprocess.run(wrapper, cwd=self.folder, env=self.env, capture_output=True,
                              input=encode(checkpoint), timeout=LIMIT + 5)
        self.report["wrapped_checkpoint_ms"] = elapsed(start)
        check(proc.returncode == 75 and (self.folder / "private-stage.sha256").is_file(), "child exit")

    def _log(self, req, code, raw, err, ms, fault):
        event = dict(request=digest(req), result=digest(raw), stderr=digest(err),
                     code=code, ms=ms, fault=fault)
        try:
            msg = json.loads(req)
            event.update(op=msg["op"], task=msg.get("task"))
        except (ValueError, KeyError, TypeError):
            event["op"] = "raw"
        if raw:
            try:
                reply = json.loads(raw)
                if isinstance(reply, dict):
                    event.update({k: reply[k] for k in ("error", "outcome", "attempt") if k in reply})
            except (ValueError, UnicodeError):
                pass  # The required parser rejects this reply after saving its hash.
        with self.lock, (self.folder / "calls.jsonl").open("ab") as f:
            self.report["cli_calls"] += 1
            self.report["refused"] += int(code != 0 and not fault)
            f.write(encode(event) + b"\n")

    @contextmanager
    def pending(self, request):
        """Open one competing CLI. Hold its stdin until the caller observes RUNNING."""
        ready, release, cancel = Event(), Event(), Event()
        with ThreadPoolExecutor(max_workers=1) as pool:
            job = pool.submit(self.invoke, request, standby=(ready, release, cancel))

            def submit():
                check(not release.is_set(), "duplicate input release")
                release.set()
                reply = job.result(timeout=LIMIT + 5)
                check(reply is not None, "inconclusive: competitor input expired")
                return reply

            try:
                check(ready.wait(timeout=LIMIT), "inconclusive: competitor did not open")
                yield submit
            finally:
                if not release.is_set():
                    cancel.set()
                    release.set()  # EOF, never a late claim after an inconclusive observation.
                job.result(timeout=LIMIT + 5)

    def invoke(self, request, expected=True, *, fault=None, target=None, gate=None, standby=None):
        args = [*self.command, str(target or self.state)]
        if fault:
            args.extend(["--fault", fault])
        req = request if isinstance(request, bytes) else encode(request)
        with subprocess.Popen(args, cwd=self.folder, env=self.env, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
            try:
                if gate:
                    gate.wait(timeout=LIMIT)
                if standby:
                    ready, release, cancel = standby
                    ready.set()
                    if not release.wait(timeout=LIMIT) or cancel.is_set():
                        proc.communicate(b"", timeout=LIMIT)
                        check(proc.returncode != 0, "empty request accepted")
                        return None
                start = clock()
                raw, err = proc.communicate(req + b"\n", timeout=LIMIT)
                ms = (clock() - start) / 1e6
            except BaseException:
                proc.kill()
                proc.communicate(timeout=LIMIT)
                raise
        self._log(req, proc.returncode, raw, err, ms, fault)
        if fault in {"before-commit", "after-commit", "runner-exit"}:
            check(proc.returncode != 0 and not raw.strip(), "unexpected crash receipt")
            return None
        reply = outcome(proc.returncode, raw, expected)
        if reply["ok"] and isinstance(request, dict) and request["op"] == "verify":
            evidence = reply["evidence"]
            check(len(evidence) == 64 and all(c in "0123456789abcdef" for c in evidence),
                  "evidence digest shape")
            artifact = (target or self.state) / "evidence" / (evidence + ".json")
            check(not artifact.is_symlink() and digest(artifact.read_bytes()) == evidence,
                  "evidence bytes or digest mismatch")
        return reply

    @staticmethod
    def denied_as(reply, expected):
        check(reply.get("ok") is False and reply.get("error") == expected and
              "lease" not in reply and "receipt" not in reply,
              "inconclusive: expected " + expected + " denial")

    @staticmethod
    def race_outcome(op, reply):
        # A lock timeout, actor error or other unrelated refusal is not a race win.
        expected = {"claim": "CONFLICT", "review": "STALE_LEASE", "restore": "EXISTS"}
        check(op in expected, "unclassified race")
        if reply.get("ok") is not True:
            Channel.denied_as(reply, expected[op])

    def race(self, requests, targets=None):
        gate = Barrier(len(requests))
        with ThreadPoolExecutor(max_workers=gate.parties) as pool:
            actions = [pool.submit(self.invoke, req, None, gate=gate, target=dst)
                       for req, dst in zip(requests, targets or [None] * gate.parties, strict=True)]
            replies = [action.result(timeout=LIMIT + 5) for action in actions]
        for request, reply in zip(requests, replies, strict=True):
            self.race_outcome(request["op"], reply)
        return replies


def stop_worker():
    """This test wrapper, not an agent, exits after receiving the staged snapshot."""
    check(Path(sys.argv[2]).name == "cli.py" and Path(sys.argv[3]) == Path.cwd() / "state",
          "disposable worker target")
    cmd = [*PY, sys.argv[2], sys.argv[3]]
    p = subprocess.run(cmd, input=sys.stdin.buffer.read(), capture_output=True, timeout=LIMIT)
    outcome(p.returncode, p.stdout, True)
    with Path("private-stage.sha256").open("x") as f:
        f.write(digest(p.stdout))
    os._exit(75)


def inputs(target):
    names = [SELF, CASES] if target else [SELF]
    if target:
        names.extend(sorted(target.parent.glob("*.py")))
    return {f.name: digest(f.read_bytes()) for f in names}


def window_examples(compare, good, bad):
    prefix = [dict(seq=1, op="init")]
    verify = dict(epoch="sample", task="A", actor="worker-1", op="verify")
    start = dict(verify, op="verify:start", at_ms=0, seq=2)
    rival = dict(epoch="sample", task="B", actor="worker-2", op="claim", now_ms=60_001)
    claim = dict(rival, at_ms=60_001, seq=3)
    finish = dict(verify, at_ms=60_001, seq=4)
    order = [*prefix, start, claim]
    good.append((compare, (prefix, order, verify, rival, True)))
    local = dict(rival, now_ms=0)
    timely, timed_out = dict(claim, now_ms=0, at_ms=0), dict(finish, at_ms=0)
    good.append((compare, (prefix, [*prefix, start, timely, timed_out], verify, local, False)))
    missed = [*prefix, start, dict(timed_out, seq=3), dict(timely, seq=4)]
    bad.append((compare, (prefix, missed, verify, local, False)))
    for wrong in (prefix, [*prefix, start], [*prefix, dict(claim, seq=2), dict(start, seq=3)],
                  [*order, finish], [*order, dict(claim, seq=4)], [*prefix, start, finish],
                  [*prefix, start, dict(claim, at_ms=0)], [dict(prefix[0], op="old"), start, claim]):
        bad.append((compare, (prefix, wrong, verify, rival, True)))


def expiry_examples(cases, good, bad):
    expired, reset = cases["expect_expired"], cases["expect_reset"]
    grant, fresh = dict(lease="old", generation=1), dict(lease="new", generation=2)
    reply = dict(ok=False, error="EXPIRED")
    row = dict(grant, state="RUNNING", expired=True, attempt=1, checkpoint="sha",
               tested=None, evidence=None)
    cleared = dict(row, state="READY", last_checkpoint="sha", checkpoint=None, lease=None,
                   target=None, active_run=None)
    held = dict(cleared, **fresh, state="CLAIMED", expired=False)
    args = (Channel.denied_as, reply, row, grant, "sha")
    good.extend([(expired, args), (reset, (cleared, grant, "sha")),
                 (reset, (held, grant, "sha", fresh))])
    for error in ("BUSY", "ACTOR", "STORAGE"):
        bad.append((expired, (Channel.denied_as, dict(reply, error=error), row, grant, "sha")))
    for key in ("receipt", "lease", "evidence", "outcome"):
        bad.append((expired, (Channel.denied_as, dict(reply, **{key: "x"}), row, grant, "sha")))
    for key in ("expired", "lease", "checkpoint", "tested", "evidence", "attempt", "generation"):
        bad.append((expired, (Channel.denied_as, reply, dict(row, **{key: "x"}), grant, "sha")))
    for key in ("last_checkpoint", "active_run", "lease", "tested", "target", "evidence"):
        bad.append((reset, (dict(cleared, **{key: "old"}), grant, "sha")))
    for grant2 in (grant, dict(fresh, generation=3), dict(fresh, lease="old")):
        bad.append((reset, (dict(held, **grant2), grant, "sha", grant2)))


def oracle_checks(cases):
    """Exercise helpers without modifying a ledger or inflating the real case count."""
    append, approval = cases["expect_append"], cases["expect_approval"]
    first = dict(seq=1, op="init", digest="1" * 64)
    event = dict(seq=2, op="review", actor="worker-2", task="A", epoch="sample")
    req = dict(event, sha="2" * 40, evidence="3" * 64)
    receipt = dict(ok=True, state="DONE", sha=req["sha"], evidence=req["evidence"])
    row = dict(state="DONE", decision="approve", checkpoint=req["sha"], tested=req["sha"],
               evidence=req["evidence"], reviewer="worker-2", owner="worker-1", generation=2,
               lease=None)
    prefix = [first]
    good = [(append, (prefix, [first, event], [req])), (approval, (req, receipt, row, 2))]
    bad = [(append, (prefix, view, [req])) for view in (
        prefix, [first, event, dict(event, seq=3)], [dict(first, digest="changed"), event],
        [first, dict(event, actor="worker-1")], [first, dict(event, task="B")],
        [first, dict(event, op="claim")], [first, dict(event, seq=3)],
        [first, dict(event, epoch="old")])]
    for field in ("tested", "checkpoint", "evidence", "generation", "decision", "lease", "reviewer"):
        bad.append((approval, (req, receipt, dict(row, **{field: "changed"}), 2)))
    for field in ("sha", "evidence", "state"):
        bad.append((approval, (req, dict(receipt, **{field: "changed"}), row, 2)))
    for op, error in (("claim", "CONFLICT"), ("review", "STALE_LEASE"), ("restore", "EXISTS")):
        good.append((Channel.race_outcome, (op, dict(ok=False, error=error))))
        for wrong in ("BUSY", "ACTOR", "STORAGE"):
            bad.append((Channel.race_outcome, (op, dict(ok=False, error=wrong))))
    for error in ("BUSY", "REQUEST_CONFLICT"):
        good.append((Channel.denied_as, (dict(ok=False, error=error), error)))
        bad.append((Channel.denied_as, (dict(ok=False, error="ACTOR"), error)))
    window_examples(cases["expect_window"], good, bad)
    expiry_examples(cases, good, bad)
    for fn, args in good:
        fn(*args)
    for fn, args in bad:
        try:
            fn(*args)
        except AssertionError:
            continue
        raise AssertionError("oracle accepted a negative control: " + fn.__name__)
    return {"positive": len(good), "rejected": len(bad)}


def main(target, directory):
    os.umask(0o077)
    check(sys.version_info >= (3, 12) and sys.platform.startswith("linux"), "Python 3.12+ on Linux")
    root = Path(directory)
    check(root.is_absolute() and root.parent.is_dir() and root == root.resolve(), "new absolute run")
    # A managed mount may have an empty .git sentinel, not a repository.
    check(not any(p.name == ".git" or (p / ".git").is_file() or (p / ".git/HEAD").exists() or
                  ((p / "HEAD").is_file() and (p / "objects").is_dir()) for p in root.parents),
          "keep evidence outside Git")
    cli = None if target == "--volume-only" else Path(target)
    if cli:
        check(CASES.is_file(), "paired W02 CLI cases required")
        check(cli.name == "cli.py" and cli.is_absolute() and cli.is_file() and
              cli == cli.resolve(), "absolute reviewed CLI required")
    root.mkdir(mode=0o700)
    start = clock()
    report = dict(utc=datetime.datetime.now(datetime.UTC).isoformat(), python=sys.version.split()[0],
                  sqlite=sqlite3.sqlite_version, mode="cli+volume" if cli else "volume-only",
                  inputs=inputs(cli), free_before=shutil.disk_usage(root).free)
    (root / "start.json").write_bytes(encode(report))
    results = [case_result(root, volume)]
    if cli:
        scenario = runpy.run_path(str(CASES))
        report["oracle_checks"] = oracle_checks(scenario)
        for fn in scenario["CASES"]:
            results.append(case_result(root, fn, cli, environment(root)))
    report.update(results=results, ms=elapsed(start), resources=resources(),
                  free_after=shutil.disk_usage(root).free,
                  run_bytes=sum(f.stat().st_size for f in root.rglob("*") if f.is_file()))
    report["passed"] = all(r["passed"] for r in results) and inputs(cli) == report["inputs"]
    (root / "report.json").write_bytes(encode(report))
    files = {str(f.relative_to(root)): digest(f.read_bytes())
             for f in sorted(root.rglob("*")) if f.is_file() and not f.is_symlink()}
    (root / "manifest.json").write_bytes(encode(files))
    send({"passed": report["passed"], "mode": report["mode"], "manifest": digest(encode(files))})
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    if sys.argv[1:] == ["--guards-only"]:
        send(oracle_checks(runpy.run_path(str(CASES))))
        raise SystemExit(0)
    if len(sys.argv) == 4 and sys.argv[1] == "_worker_stop":
        stop_worker()
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    if sys.argv[1] == "_fixture_writer":
        writer(sys.argv[2])
    else:
        raise SystemExit(main(*sys.argv[1:]))
