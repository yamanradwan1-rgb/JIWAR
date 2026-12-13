"""Independent W02-R probes for one reviewed, local, disposable protocol-1 CLI.

python3 -I -B tooling/acceptance/recovery_probes.py /absolute/cli.py /new/private/run

Never pass a live state, project repository or production executable. Each case
creates a private synthetic Git history and new state. No implementation import,
SQLite query, agent control, network, or implicit rerun. Preserve the run privately.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import resource
import runpy
import shutil
import subprocess
import sys
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

PYTHON = [sys.executable, "-I", "-B"]
PRIME, W1, W2 = "prime", "worker-1", "worker-2"
DEADLINE = 30
SEED = "2001-02-03T04:05:06+00:00"
HELPER = Path(__file__).resolve().with_name("recovery_cases.py")
ASSERTIONS = HELPER.with_name("recovery_assertions.py")
Oracle = runpy.run_path(str(ASSERTIONS))["Oracle"]
EXITS = {"before-commit": 81, "after-commit": 82, "runner-exit": 83, "confirm-exit": 84}
GIT = shutil.which("git")
# The test worker acknowledges exactly one CLI call then disappears before
# reporting progress or running another command. It never targets another PID.
WORKER = """
import os, subprocess, sys
p = subprocess.run(sys.argv[1:], timeout=25)
if p.returncode == 0:
    os._exit(87)
sys.exit(86)
"""
TASK_FIELDS = set("""
state owner reviewer paths deps base generation lease expires_ms expired
heartbeat_ms progress_ms next checkpoint tested evidence first_failure attempt
retry_after_ms
""".split())
STATES = set("READY CLAIMED CHECKPOINTED RUNNING RETRY REVIEW BLOCKED DONE".split())


# A new process sees only these absolute locations. No task ID, actor, SHA,
# cursor, expected answer, program state or parent Python imports provided.
REBUILD = """
import hashlib, json, pathlib, subprocess, sys
cli, state, git, repo = sys.argv[1:]
def call(op):
    cmd = [sys.executable, '-I', '-B', cli, state]
    return json.loads(subprocess.check_output(cmd, input=json.dumps({'op':op}).encode(), timeout=10))
def resolve(ref):
    return subprocess.check_output([git, '-C', repo, 'rev-parse', ref], timeout=3).decode().strip()
status = call('status')
events = call('history')['events']
last = [e for e in events if e['op']=='review'][-1]
done = status['tasks'][last['task']]
failed = pathlib.Path(state, 'evidence', done['first_failure']+'.json').read_bytes()
todo = {k:v for k,v in status['tasks'].items() if v['state']!='DONE'}
print(json.dumps({'base':resolve('main'), 'tree':resolve(done['tested']+'^{tree}'),
  'last_review':last, 'reviewed':done, 'first_failure':hashlib.sha256(failed).hexdigest(),
  'pending':todo,'head':status['head']}))
"""


def require(condition, reason):
    if not condition:
        raise AssertionError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def object_pairs(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "repeated JSON response key")
    return obj


def not_finite(value):
    raise ValueError("invalid JSON number: " + value)


def parse(raw):
    obj = json.loads(raw.decode("utf-8"), object_pairs_hook=object_pairs, parse_constant=not_finite)
    require(type(obj) is dict, "not a JSON object")
    return obj


def encode(value):
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True) + "\n").encode()


def frozen(root):
    """Read-only metadata and content witness, without SQL or schema access."""
    result = {}
    for path in sorted(root.rglob("*")):
        require(not path.is_symlink(), "unexpected state link")
        result[str(path.relative_to(root))] = (
            path.stat().st_mtime_ns, None if path.is_dir() else digest(path.read_bytes())
        )
    return result


def safe_environment(cwd):
    return {
        "HOME": str(cwd), "TMPDIR": str(cwd),
        "PATH": os.pathsep.join([str(Path(GIT).parent), os.defpath]),
        "LANG": "C.UTF-8", "TZ": "UTC", "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": os.devnull, "GIT_TERMINAL_PROMPT": "0",
        "GIT_AUTHOR_DATE": SEED, "GIT_COMMITTER_DATE": SEED,
    }


def decode(result, *, denied=None, interrupted=None, worker=False):
    rc, raw, _ = result
    if interrupted is not None:
        require(rc == interrupted and raw == b"", "unexpected fault exit or output")
        return None
    try:
        body = parse(raw)
    except ValueError as exc:
        raise AssertionError("unreadable JSON reply") from exc
    if denied is not None:
        require(type(denied) is str and rc == 1 and body.get("ok") is False
                and body == {"ok": False, "error": denied}, "expected exact refusal: " + str(denied))
    else:
        require(rc == (87 if worker else 0) and body.get("ok") is True
                and "error" not in body, "missing or contradictory success")
    return body


class Trial:
    """One disposable world. Each protocol observation starts a new interpreter."""

    def __init__(self, cli, folder):
        self.cli, self.root = cli, folder
        self.root.mkdir(mode=0o700)
        self.repo, self.state = folder / "repo", folder / "state"
        self.repo.mkdir()
        self.env, self.lock = safe_environment(folder), threading.Lock()
        self.nonce = self.calls = self.branches = 0
        self.races, self.samples = [], []
        self.leases, self.jobs = {}, {}
        self.git("init", "--quiet", "--template=", "--object-format=sha1", "--initial-branch=main")
        self.base = self.commit({"fixture/base.json": self.fixture()})

    def record(self, **fields):
        with self.lock, (self.root / "trace.jsonl").open("ab") as out:
            out.write(encode({"ns": time.monotonic_ns(), **fields}))
            out.flush()
            os.fsync(out.fileno())

    def git(self, *args):
        return subprocess.check_output(
            [GIT, "-c", "user.name=Synthetic", "-c", "user.email=probe@fixture.invalid",
             "-c", "core.hooksPath=" + os.devnull, *args],
            cwd=self.repo, env=self.env, timeout=DEADLINE, stderr=subprocess.PIPE,
        ).decode().strip()

    @staticmethod
    def fixture(total=250):
        return {"quantity": 2, "unit_fils": 125, "total_fils": total}

    def commit(self, changes, message="Synthetic fixture"):
        for name, content in changes.items():
            target = self.repo / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(encode(content))
        self.git("add", "--", *changes)
        self.git("commit", "-qm", message)
        sha = self.git("rev-parse", "HEAD")
        self.record(commit=sha, tree=self.git("rev-parse", "HEAD^{tree}"),
                    parent=self.git("show", "-s", "--format=%P", sha),
                    files={k: digest(encode(v)) for k, v in changes.items()})
        return sha

    def candidate(self, key="A", total=250, extra=None):
        self.branches += 1
        self.git("switch", "-qc", f"probe-{self.branches}", self.base)
        sha = self.commit({self.jobs[key]["paths"][0]: self.fixture(total), **(extra or {})})
        require(self.git("rev-parse", "HEAD^") == self.base, "wrong fixture parent")
        return sha

    def _process(self, packet, *, state=None, fault=None, worker=False, barrier=None):
        raw = packet if isinstance(packet, bytes) else encode(packet)
        argv = [*PYTHON, str(self.cli), str(state or self.state)]
        if fault:
            argv += ["--fault", fault]
        if worker:
            argv = [*PYTHON, "-c", WORKER, *argv]
        with self.lock:
            self.calls += 1
            call = self.calls
        self.record(start=call, command=argv, stdin=raw.decode(), stdin_hash=digest(raw))
        launch = time.monotonic_ns()
        with subprocess.Popen(argv, cwd=self.root, env=self.env, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
            try:
                if barrier:
                    barrier.wait(timeout=DEADLINE)
                release = time.monotonic_ns()
                out, err = proc.communicate(input=raw, timeout=DEADLINE)
            except BaseException:
                proc.kill()
                proc.communicate()
                raise
        elapsed = (time.monotonic_ns() - release) / 1e6
        self.record(end=call, pid=proc.pid, launch_ns=launch, release_ns=release,
                    ms=elapsed, exit=proc.returncode, stdout_hash=digest(out),
                    stderr_hash=digest(err), stdout=out.decode(errors="replace"),
                    stderr=err.decode(errors="replace"))
        if barrier:
            self.races.append(elapsed)
        self.samples.append(elapsed)
        return proc.returncode, out, elapsed

    def ask(self, packet, *, denied=None, interrupted=False, worker=False, **kwargs):
        fault = kwargs.get("fault")
        response = self._process(packet, worker=worker, **kwargs)
        code = EXITS[fault] if interrupted else None
        body = decode(response, denied=denied, interrupted=code, worker=worker)
        if denied is None:
            self.oracle.observe(packet, body, fault)
        return body

    def race(self, first, second):
        gate = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            calls = [pool.submit(self._process, item, barrier=gate) for item in (first, second)]
            replies = [c.result() for c in calls]
        wins = [i for i, item in enumerate(replies) if item[0] == 0]
        require(len(wins) == (2 if first == second else 1), "unexpected race winner count")
        decoded = [decode(item, denied=None if i in wins else "CONFLICT")
                   for i, item in enumerate(replies)]
        for i in wins:
            self.oracle.observe((first, second)[i], decoded[i])
        return decoded

    def prepared(self):
        self.start(self.job())
        return self.staged()

    def resume(self, key="A"):
        previous = self.task(key)
        original = previous["lease"]
        self.ask(self.req("reconcile", key, observed="isolated", now_ms=previous["expires_ms"]))
        self.task(key, "READY", lease=None, checkpoint=None, last_checkpoint=previous["checkpoint"],
                  attempt=previous["attempt"], tested=None, evidence=None)
        _, claim = self.claim(key)
        require(claim["generation"] > previous["generation"] and claim["lease"] != original,
                "fence was reused")
        return previous["generation"], claim["generation"]

    def rebuild(self):
        cmd = [sys.executable, "-I", "-B", "-c", REBUILD, str(self.cli), str(self.state), "git", str(self.repo)]
        raw = subprocess.check_output(cmd, cwd=self.root, env=self.env, stdin=subprocess.DEVNULL, timeout=30)
        record = json.loads(raw)
        self.record(rebuild_command=cmd, exit=0, output_sha256=hashlib.sha256(raw).hexdigest(), result=record)
        return record

    def read(self, op, **params):
        old = frozen(self.state)
        response = self.ask({"op": op, **params})
        require(frozen(self.state) == old, "read modified state")
        return response

    def status(self, **params):
        body = self.read("status", **params)
        require(body["epoch"] == self.epoch and type(body["now_ms"]) is int, "epoch or clock")
        require(type(body["ready"]) is list and len(set(body["ready"])) == len(body["ready"]),
                "malformed eligibility list")
        require(set(body["tasks"]) == set(self.jobs), "missing or extra task")
        require(set(body["ready"]) <= self.jobs.keys(), "unknown eligible task")
        for key, item in body["tasks"].items():
            require(TASK_FIELDS <= item.keys() and item["state"] in STATES, "incomplete task")
            require(all(item[k] == self.jobs[key][k] for k in ("owner", "reviewer", "base", "deps", "paths")),
                    "task restrictions changed")
        return body

    def history(self, view=None):
        if view is None:
            view = self.status()
        entries = self.read("history")["events"]
        require(len(entries) == view["events"] and entries[-1]["digest"] == view["head"],
                "ledger and history disagree")
        return entries

    def job(self, key="A", *, owner=W1, reviewer=W2, deps=(), paths=None):
        return dict(id=key, owner=owner, reviewer=reviewer, base=self.base, deps=list(deps),
                    paths=paths or [f"fixture/{key.lower()}.json"])

    def start(self, *jobs, clock="manual"):
        self.oracle = Oracle(self.artifact, parse)
        self.epoch = self.ask(dict(op="init", repo=str(self.repo), clock=clock))["epoch"]
        require(self.epoch is not None and (self.state / "ledger.sqlite").is_file(), "missing ledger")
        if jobs:
            self.plan(*jobs)

    def plan(self, *jobs):
        self.ask(self.req("plan", None, tasks=list(jobs)))
        self.jobs.update({job["id"]: job for job in jobs})

    def req(self, op, key="A", *, actor=None, **fields):
        self.nonce += 1
        data = dict(op=op, epoch=self.epoch, request=f"r-{self.nonce}")
        if key is not None:
            data["task"] = key
            if op not in ("claim", "confirm"):
                data["lease"] = self.leases.get(key)
            if op != "reconcile":
                actor = actor or self.jobs[key]["reviewer" if op in ("review", "confirm") else "owner"]
        return {**data, "actor": actor or PRIME, **fields}

    def task(self, key="A", expected=None, **fields):
        item = self.status()["tasks"][key]
        if expected:
            require(item["state"] == expected, f"expected {key} {expected}, got {item['state']}")
        for field, value in fields.items():
            require(item[field] == value, f"{key} incorrect {field}")
        return item

    def snapshot(self):
        view = self.status()
        return view["tasks"], view["mode"], view["ready"], self.history(view)

    def refuse(self, packet, expected):
        before = self.snapshot()
        self.ask(packet, denied=expected)
        require(self.snapshot() == before, "refusal changed state")

    def replay(self, packet, expected):
        before = self.snapshot()
        actual = self.ask(packet)
        require(encode(actual) == encode(expected) and before == self.snapshot(), "unstable replay")

    def claim(self, key="A", *, now=None, worker=False):
        packet = self.req("claim", key, **({} if now is None else {"now_ms": now}))
        result = self.ask(packet, worker=worker)
        self.leases[key] = result["lease"]
        require(result["lease"] and type(result["generation"]) is int, "invalid lease receipt")
        self.task(key, "CLAIMED", lease=result["lease"], expired=False,
                  generation=result["generation"], expires_ms=result["expires_ms"])
        return packet, result

    def record_candidate(self, sha, key="A", *, worker=False):
        self.ask(self.req("checkpoint", key, sha=sha), worker=worker)
        self.task(key, "CHECKPOINTED", checkpoint=sha)
        return sha

    def staged(self, key="A", total=250):
        self.claim(key)
        return self.record_candidate(self.candidate(key, total), key)

    def artifact(self, evidence):
        require(re.fullmatch(r"[0-9a-f]{64}", evidence), "invalid evidence id")
        path = self.state / "evidence" / (evidence + ".json")
        require(path.is_file() and not path.is_symlink(), "missing evidence")
        raw = path.read_bytes()
        require(digest(raw) == evidence and parse(raw), "invalid evidence bytes")
        return path

    def verify(self, sha, key="A", *, outcome="PASS", attempt=1, now=None):
        fault = "timeout" if outcome == "TIMEOUT" else None
        packet = self.req("verify", key, sha=sha, **({} if now is None else {"now_ms": now}))
        receipt = self.ask(packet, fault=fault)
        require(receipt["outcome"] == outcome and receipt["attempt"] == attempt, "wrong result")
        self.artifact(receipt["evidence"])
        retry = outcome == "TIMEOUT" and attempt < 3
        state = "REVIEW" if outcome == "PASS" else "RETRY" if retry else "BLOCKED"
        self.task(key, state, evidence=receipt["evidence"], attempt=attempt,
                  retry_after_ms=receipt["retry_after_ms"], tested=sha)
        self.replay(packet, receipt)
        return receipt

    def review(self, sha, evidence, key="A", **fields):
        return self.req("review", key, sha=sha, evidence=evidence, decision="approve", **fields)

    def finish(self, sha, key="A", **verify_options):
        receipt = self.verify(sha, key, **verify_options)
        first = self.task(key)["first_failure"]
        ack = {"ack": first} if first else {}
        data = self.review(sha, receipt["evidence"], key, **ack)
        self.replay(data, self.ask(data))
        return self.task(key, "DONE", tested=sha, evidence=receipt["evidence"])


def timings(values):
    if not values:
        return {"n": 0}
    points = sorted(values)
    return {"n": len(points), "max_ms": max(points),
            "p50_ms": points[math.ceil(len(points) * 0.5) - 1],
            "p95_ms": points[math.ceil(len(points) * 0.95) - 1]}


def measures(root):
    return {"run_bytes": sum(p.stat().st_size for p in root.rglob("*") if p.is_file()),
            "free_bytes": shutil.disk_usage(root).free,
            "child_peak_rss_kib_linux": resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss}


def run_case(cli, folder, case):
    before = time.monotonic_ns()
    trial = None
    try:
        trial = Trial(cli, folder)
        details = case(trial)
        trial.oracle.close(trial)
        result = {"outcome": "PASS", "observed": details}
    except Exception as exc:
        (folder / "failure.txt").write_text(traceback.format_exc(), encoding="utf-8")
        result = {"outcome": "FAIL", "error": type(exc).__name__, "reason": str(exc)}
    result["elapsed_ms"] = (time.monotonic_ns() - before) / 1e6
    if trial:
        result.update(base=trial.base, calls=trial.calls, calls_ms=timings(trial.samples),
                      contenders_ms=timings(trial.races))
    trace = folder / "trace.jsonl"
    if trace.exists():
        result["trace_sha256"] = digest(trace.read_bytes())
    return result


def arguments():
    require(sys.version_info[:2] == (3, 12) and GIT, "requires Python 3.12 and Git")
    require(len(sys.argv) == 3, "provide absolute reviewed CLI and new private run directory")
    cli, root = map(Path, sys.argv[1:])
    require(cli.is_absolute() and cli.is_file() and not cli.is_symlink(), "invalid CLI path")
    require(root.is_absolute() and root.resolve() == root and root.parent.is_dir(),
            "supply a canonical absolute path with an existing parent")
    # An empty mount-point .git directory is not a worktree. Ask Git itself
    # and reject unknown discovery errors (e.g. an ownership mismatch).
    context = subprocess.run([GIT, "rev-parse", "--git-dir"], cwd=root.parent,
                             env=safe_environment(root.parent), capture_output=True, timeout=5)
    require(context.returncode == 128 and b"fatal: not a git repository" in context.stderr,
            "run outside a checkout")
    os.umask(0o077)
    root.mkdir(mode=0o700)  # Exclusive creation. Never erase, join or rerun an existing trial.
    return cli.resolve(strict=True), root


def fingerprints(cli):
    return {key: digest(path.read_bytes()) for key, path in (
        ("driver", Path(__file__)), ("oracles", HELPER), ("assertions", ASSERTIONS),
        ("cli_entry_only", cli))}


def main():
    cli, root = arguments()
    hashes = fingerprints(cli)
    # Only the adjacent reviewed cases and assertions are loaded. No package path changes.
    cases = runpy.run_path(str(HELPER))["CASES"]
    case_hash = digest(encode([key for key, _ in cases]))
    require(len(cases) == len(dict(cases)) == 31 and
            case_hash == "e5a28f2fef16240619cb54e0069a44c72ec5c0f235e1f4d417f2ab4bb0af6809",
            "case set differs from the reviewed protocol 1.1 manifest")
    report = {
        "acceptance_version": "acceptance-v1", "profile": "isolated-engineering",
        "actor_scope": [PRIME, W1, W2], "schema_revision": "W02 probes 1.1-R5",
        "requirement": "NFR-09", "reviewer": "worker-1 pending",
        "limitations": "No host or identity proof. Bind source revision externally; CLI digest is entry only.",
        "scope": "W02-R NFR-09 acceptance-v1; supervised local protocol 1.1 cases; P-06 responses",
        "started": datetime.now(timezone.utc).isoformat(), "seed": SEED,
        "interpreter": sys.version, "command": [*PYTHON, *sys.argv],
        "git": subprocess.check_output([GIT, "--version"], env=safe_environment(root),
                                       cwd=root, timeout=DEADLINE).decode().strip(),
        "source": hashes, "discovered": [key for key, _ in cases], "first_failure": None,
        "before": measures(root), "results": {}, "outcome": "INCOMPLETE",
    }
    for key, case in cases:
        result = run_case(cli, root / key, case)
        report["results"][key] = result
        if result["outcome"] != "PASS" and report["first_failure"] is None:
            report["first_failure"] = key
        print(key, result["outcome"], flush=True)
        with (root / "outcomes.jsonl").open("ab") as log:
            log.write(encode({key: result}))
            log.flush()
            os.fsync(log.fileno())
    report["inputs_unchanged"] = hashes == fingerprints(cli)
    good = report["inputs_unchanged"] and report["first_failure"] is None
    report["outcome"] = "PASS" if good else "FAIL"
    report["after"] = measures(root)
    report["finished"] = datetime.now(timezone.utc).isoformat()
    (root / "summary.json").write_bytes(encode(report))
    print("W02-R", report["outcome"], len(cases), "cases; first failure:", report["first_failure"])
    return 0 if good else 1


if __name__ == "__main__":
    sys.exit(main())
