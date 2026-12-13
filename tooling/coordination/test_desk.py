"""Supervised register tests, synthetic local Git only. Pass a fresh private output path."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import threading
import unittest

DESK = Path(__file__).resolve().with_name("desk.py")
BRANCH = "checkpoint/lab"
ROLE = "docs/autonomy/memory/worker-1/operations.md"
P, A, B = "prime", "worker-1", "worker-2"


def fingerprint(path):
    return {str(p.relative_to(path)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in path.rglob("*") if p.is_file() and not p.is_symlink()}


class DeskTrial(unittest.TestCase):
    def setUp(self):
        self.root = RUN / self._testMethodName
        self.root.mkdir()
        self.state = self.root / "private"
        self.repo = self.root / "fixture"
        self.repo.mkdir()
        self.env = dict(PATH=os.environ["PATH"], HOME=str(self.root),
                        GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
                        GIT_AUTHOR_DATE="2000-01-01T00:00:00Z",
                        GIT_COMMITTER_DATE="2000-01-01T00:00:00Z")
        self.log = threading.Lock()
        self.git("init", "-q", "--template=", "-b", "main", "--object-format=sha1")
        self.base = self.commit({"readme": "synthetic"})
        self.git("switch", "-qc", BRANCH)
        self.git("branch", "checkpoint/other", self.base)
        self.head = self.call({"op": "init"})["head"]

    def git(self, *args):
        cmd = ["git", "-c", "user.name=Example",
               "-c", "user.email=" + "desk" + "@" + "example.invalid",
               "-c", "core.hooksPath=" + os.devnull, *args]
        return subprocess.check_output(cmd, cwd=self.repo, env=self.env, timeout=10).decode().strip()

    def commit(self, contents):
        for name, value in contents.items():
            file = self.repo / name
            file.parent.mkdir(exist_ok=True, parents=True)
            file.write_text(value)
        self.git("add", "--", *contents)
        self.git("commit", "-qm", "local exercise")
        return self.git("rev-parse", "HEAD")

    def invoke(self, req, state=None):
        command = [sys.executable, "-I", "-B", str(DESK), str(state or self.state), str(self.repo)]
        run = subprocess.run(command, input=json.dumps(req), text=True, capture_output=True,
                             env=self.env, cwd=self.root, timeout=20)
        with self.log, (self.root / "trace.jsonl").open("a") as f:
            print(json.dumps(dict(command=command, request=req, stdout=run.stdout,
                                  code=run.returncode, stderr=run.stderr)), file=f)
        self.assertEqual(run.stderr, "")
        self.assertIn(run.returncode, (0, 1))
        parsed = json.loads(run.stdout)
        self.assertIs(parsed["ok"], run.returncode == 0)
        return parsed

    def call(self, req, error=None, **opts):
        result = self.invoke(req, **opts)
        self.assertIs(result["ok"], error is None, (req, result))
        if error is not None:
            self.assertEqual(result["error"], error)
        elif "head" in result:
            self.head = result["head"]
        return result

    def order(self, **opts):
        return {**dict(op="reserve", expected=self.head, id="W03-A", branch=BRANCH,
                       owner=A, reviewer=B, role="operations", base=self.base,
                       requirement="NFR-09", paths=[ROLE, "tooling/checks"], inputs=[]), **opts}

    def step(self, op, grant, **opts):
        return {**dict(op=op, expected=self.head, id="W03-A", owner=A,
                       generation=grant["generation"], lease=grant["lease"]), **opts}

    def publish_fixture(self, task="W03-A"):
        sha = self.commit({ROLE: task + " tested", "tooling/checks/task": "result"})
        # Local-only tracking ref in a fresh synthetic repo. No actual push.
        self.git("update-ref", "refs/remotes/origin/" + BRANCH, sha)
        return {"local": sha, "canonical": sha}

    def test_scope_and_no_approval(self):
        grant = self.call(self.order())
        cp = self.publish_fixture()
        before = fingerprint(self.repo)
        self.call(self.step("handoff", grant, **cp, owner=B), "STALE")
        self.call(self.step("handoff", grant, **cp, approved=True), "INVALID")
        self.call(self.step("handoff", grant, **dict(cp, canonical=self.base)), "REMOTE")
        self.assertEqual(self.call(self.step("handoff", grant, **cp))["state"], "HANDED_OFF")
        self.call(self.step("handoff", grant, **cp), "STALE")
        state = self.call({"op": "status"})
        self.assertEqual(state["tasks"]["W03-A"]["canonical"], cp["canonical"])
        self.assertEqual(fingerprint(self.repo), before)
        self.call(self.order(), "CLOSED")

    def test_one_winner_and_no_overlap(self):
        same = self.order()
        gate = threading.Barrier(2)

        def sync():
            gate.wait(timeout=10)
            return self.invoke(same)

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: sync(), range(2)))
        self.assertEqual([r["ok"] for r in results].count(True), 1)
        self.assertEqual([r["error"] for r in results if not r["ok"]], ["CONFLICT"])
        self.assertEqual(self.call({"op": "status"})["events"], 2)
        other = "docs/autonomy/memory/worker-2/qa.md"
        self.call(self.order(id="W03-B", owner=B, reviewer=P, role="qa",
                             branch="checkpoint/other", paths=[other, "tooling"]), "OCCUPIED")
        self.call(self.order(id="W03-B", branch="checkpoint/other"), "OCCUPIED")
        self.call(self.order(id="W03-B", owner=B, reviewer=P, role="qa",
                             branch="checkpoint/other", paths=[other], inputs=["W03-A"]), "INPUT")
        self.call(self.order(id="W03-B", owner=B, reviewer=P, role="qa",
                             branch="checkpoint/other", paths=[other]))

    def test_restart_read_only_and_isolation(self):
        grant = self.call(self.order())
        before = fingerprint(self.root / "private")
        self.call({"op": "status", "expected": "1" * 64}, "CONFLICT")
        self.call({"op": "status"})
        self.assertEqual(before, fingerprint(self.state))
        self.call(self.step("fence", grant, observed="unknown"), "ISOLATION")
        self.call(self.step("fence", grant, observed="isolated"))
        newer = self.call(self.order())
        self.assertNotEqual(newer["lease"], grant["lease"])
        self.assertEqual(newer["generation"], 2)
        self.call(self.step("fence", grant, observed="isolated"), "STALE")
        self.assertEqual(self.call({"op": "status"})["events"], 4)

    def test_unverified_source_cannot_release(self):
        grant = self.call(self.order())
        sha = self.commit({"unreserved": "changed"})
        self.git("update-ref", "refs/remotes/origin/" + BRANCH, sha)
        self.call(self.step("handoff", grant, local=sha, canonical=sha), "SCOPE")
        self.assertEqual(self.call({"op": "status"})["tasks"]["W03-A"]["state"], "RESERVED")

    def test_role_evidence_and_stale_reference(self):
        grant = self.call(self.order())
        cp = self.publish_fixture("W03-OTHER")
        self.call(self.step("handoff", grant, **cp), "ROLE")
        self.commit({ROLE: "W03-A corrected"})
        self.call(self.step("handoff", grant, **cp), "LOCAL")

    def test_wrong_actor_paths_and_relocation(self):
        self.call(self.order(reviewer=A), "ACTOR")
        self.call(self.order(paths=[ROLE, "../outside"]), "PATH")
        self.call(self.order(branch="main"), "BRANCH")
        self.call(self.order(paths=["other"]), "ROLE")
        self.call({"op": "init"}, "PATH", state=self.repo / "private")
        self.call({"op": "init"}, "EXISTS")
        copy = self.root / "other"
        self.state.rename(copy)
        self.call({"op": "status"}, "RELOCATED", state=copy)

    def test_wrong_role_prefix(self):
        grant = self.call(self.order())
        cp = self.publish_fixture("W03-A-OTHER")
        self.call(self.step("handoff", grant, **cp), "ROLE")

    def test_role_file_must_not_be_link(self):
        grant = self.call(self.order())
        path = self.repo / ROLE
        path.parent.mkdir(parents=True)
        path.symlink_to("W03-A")
        self.git("add", "--", ROLE)
        self.git("commit", "-qm", "deliberately invalid note")
        sha = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/" + BRANCH, sha)
        self.call(self.step("handoff", grant, local=sha, canonical=sha), "ROLE")

    def test_baseline_change_stops_desk(self):
        grant = self.call(self.order())
        cp = self.publish_fixture()
        self.git("update-ref", "refs/heads/main", cp["local"], self.base)
        self.call(self.step("handoff", grant, **cp), "BASE")
        self.call({"op": "status"}, "BASE")

    def test_preserved_handoff_needs_role_object(self):
        grant = self.call(self.order())
        cp = self.publish_fixture()
        self.call(self.step("handoff", grant, **cp))
        key = self.git("rev-parse", "HEAD:" + ROLE)
        blob = self.repo / ".git" / "objects" / key[:2] / key[2:]
        self.assertTrue(blob.is_file() and blob.resolve().is_relative_to(self.root))
        blob.rename(self.root / "retained-note")
        self.call({"op": "status"}, "EVIDENCE")

    def test_subsequent_checkpoint_and_independent_parent(self):
        grant = self.call(self.order())
        first = self.publish_fixture()
        cp = self.call(self.step("checkpoint", grant, **first))
        self.assertEqual(cp["state"], "RESERVED")
        self.call(self.step("checkpoint", grant, **first), "PARENT")
        second = self.publish_fixture("W03-A final")
        commit = self.git("commit-tree", "HEAD^{tree}", "-p", first["local"], "-m", "other metadata")
        self.git("update-ref", "refs/remotes/origin/" + BRANCH, commit, second["local"])
        self.assertNotEqual(commit, second["local"])
        self.call(self.step("handoff", grant, local=second["local"], canonical=commit))
        self.call(self.order(id="W03-B", branch="checkpoint/other", inputs=["W03-A"]))

    def test_different_tree_and_skipped_checkpoint(self):
        grant = self.call(self.order())
        first = self.publish_fixture()
        different = self.git("commit-tree", self.base + "^{tree}", "-p", self.base, "-m", "other")
        self.git("update-ref", "refs/remotes/origin/" + BRANCH, different, first["local"])
        self.call(self.step("handoff", grant, local=first["local"], canonical=different), "TREE")
        second = self.publish_fixture("W03-A second")
        self.call(self.step("handoff", grant, **second), "PARENT")

    def test_age_is_not_progress_or_release(self):
        # A private child advances both Python clock reads. The actual CLI has no clock flag.
        grant = self.call(self.order())
        cp = self.publish_fixture()
        child = """
import sys,time
sys.path.insert(0,sys.argv[1])
offset=int(sys.argv[2])*10**9
wall,mono=time.time_ns,time.monotonic_ns
time.time_ns=lambda:wall()+offset
time.monotonic_ns=lambda:mono()+offset
import desk
sys.argv=sys.argv[2:]
raise SystemExit(desk.main())
"""
        def future(q):
            cmd = [sys.executable, "-I", "-B", "-c", child, str(DESK.parent), "3601",
                   str(self.state), str(self.repo)]
            proc = subprocess.run(cmd, cwd=self.root, env=self.env, timeout=20,
                                  input=json.dumps(q), text=True, capture_output=True)
            self.assertEqual(proc.stderr, "")
            return json.loads(proc.stdout)
        before = fingerprint(self.state)
        task = future({"op": "status"})["tasks"]["W03-A"]
        self.assertTrue(task["needs_evidence"] and task["expired"])
        self.assertEqual(task["state"], "RESERVED")
        self.assertEqual(future(self.step("handoff", grant, **cp))["error"], "EXPIRED")
        self.assertEqual(fingerprint(self.state), before)
        self.assertEqual(future(self.step("fence", grant, observed="isolated"))["state"], "FENCED")
        self.call({"op": "status"}, "CLOCK")

    def test_corruption_refuses_resume(self):
        self.call(self.order())
        db = sqlite3.connect(self.state / "ledger.sqlite")
        try:
            db.execute("UPDATE records SET digest = ? WHERE seq = 1", ("0" * 64,))
            db.commit()
        finally:
            db.close()
        self.call({"op": "status"}, "INTEGRITY")


if __name__ == "__main__":
    os.umask(0o077)
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    RUN = Path(sys.argv.pop())
    if (not RUN.is_absolute() or RUN.resolve() != RUN or not RUN.parent.is_dir()
            or any((p / ".git").is_file() or (p / ".git/HEAD").exists() for p in RUN.parents)):
        raise SystemExit("Fresh private directory outside any Git checkout required.")
    RUN.mkdir()
    unittest.main(verbosity=2)
