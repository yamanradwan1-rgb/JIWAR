"""Single-operator, supervised handoffs. No executor, network, approval or Git writes."""
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "supervisor"))
from common import (ACTORS, HASH, MAX_INPUT, NAME, SHA, Refusal, absolute, create_dir,
                    decode, digest, fields, matches, need, nonce, observe_time,
                    outside_git, pack, policy, sync_dir)
from ledger import connect
from source import conflict, git, under

BRANCH = re.compile(r"(?:checkpoint|experiment|feature|fix)/[a-z0-9][a-z0-9-]{0,79}")
TASK = re.compile(r"W(?:[012][0-9]|30)-[A-Z0-9][A-Z0-9-]{0,47}")
SCOPE = re.compile(r"(?:NFR|FR|ENG)-[0-9]{2}")
PART = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}")
DDL = ("CREATE TABLE records (seq INTEGER PRIMARY KEY, body BLOB NOT NULL, "
       "digest TEXT UNIQUE NOT NULL) STRICT")
STALE = 20 * 60_000
DURATION = 60 * 60_000


def evaluator():
    return digest(Path(__file__).read_bytes() + policy().encode())


def load(db, root, repo):
    need(db.execute("PRAGMA quick_check").fetchall() == [("ok",)], "INTEGRITY")
    schema = db.execute("SELECT sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'")
    need(schema.fetchall() == [(DDL,)], "INTEGRITY")
    prev, data, seq = "0" * 64, None, 0
    for number, raw, key in db.execute("SELECT * FROM records ORDER BY seq"):
        entry = decode(raw)
        need(key == digest(raw) and number == seq + 1 == entry["seq"]
             and entry["prev"] == prev, "INTEGRITY")
        data, prev, seq = entry["data"], key, number
    need(data is not None, "INTEGRITY")
    need(data["home"] == str(root) and data["repo"] == str(repo), "RELOCATED")
    need(data["policy"] == evaluator(), "POLICY")
    need(ref(repo, "refs/heads/main") == data["main"], "BASE")
    validate_handoffs(repo, data["tasks"])
    return seq, prev, data


def validate_handoffs(repo, tasks):
    # Recheck actual role bytes, not only the stored textual branch names.
    try:
        for task in tasks.values():
            if "local" not in task:
                continue
            for sha in (task["local"], task["canonical"]):
                need(tree(repo, sha) == task["tree"], "EVIDENCE")
            need(role_digest(repo, task["canonical"], task["note"]) == task["role_digest"],
                 "EVIDENCE")
    except Refusal:
        raise Refusal("EVIDENCE") from None


def role_digest(repo, sha, note):
    kind = git(repo, "ls-tree", "-z", sha, "--", note)
    need(kind.startswith(b"100644 blob ") and kind.endswith(b"\t" + note.encode() + b"\0"),
         "ROLE")
    return digest(git(repo, "cat-file", "blob", sha + ":" + note))


def record(db, seq, prev, data, request):
    raw = pack(dict(seq=seq + 1, prev=prev, op=request["op"], id=request.get("id"),
                    request_digest=digest(pack(request)), data=data))
    key = digest(raw)
    db.execute("INSERT INTO records VALUES(?,?,?)", (seq + 1, raw, key))
    db.commit()
    return key


def ref(repo, name):
    value = git(repo, "rev-parse", "--verify", "--end-of-options", name + "^{commit}")
    sha = value.decode().strip()
    need(matches(SHA, sha), "SOURCE")
    return sha


def tree(repo, sha):
    need(matches(SHA, sha), "SOURCE")
    key = git(repo, "rev-parse", "--verify", sha + "^{tree}").decode().strip()
    need(matches(SHA, key), "SOURCE")
    return key


def single_parent(repo, sha):
    parts = git(repo, "rev-list", "--parents", "--max-count=1", sha, "--").decode().split()
    need(len(parts) == 2 and parts[0] == sha and matches(SHA, parts[1]), "PARENT")
    return parts[1]


def ancestry(repo, task, local, canonical):
    branch = task["branch"]
    need(ref(repo, "refs/heads/" + branch) == local, "LOCAL")
    need(ref(repo, "refs/remotes/origin/" + branch) == canonical, "REMOTE")
    before = task.get("local", task["base"])
    need(single_parent(repo, local) == before, "PARENT")
    prior = single_parent(repo, canonical)
    need(tree(repo, before) == tree(repo, prior), "PARENT")
    need("canonical" not in task or task["canonical"] == prior, "PARENT")
    root = tree(repo, local)
    need(root == tree(repo, canonical), "TREE")
    return before, root


def scoped(repo, task, before, local):
    args = ("diff-tree", "--no-renames", "--no-ext-diff", "--no-textconv", "-r",
            "--no-commit-id", "--name-only", "-z", before, local, "--")
    changed = git(repo, *args).decode().split("\0")
    need(changed[-1] == "" and len(changed) > 1, "SCOPE")
    for name in changed[:-1]:
        need(valid_path(name) and any(under(name, p) for p in task["paths"]), "SCOPE")
    note = task["note"]
    need(note in changed, "ROLE")
    diff = git(repo, "diff", "--no-textconv", "--no-ext-diff", "--no-renames",
               "--unified=0", before, local, "--", note).decode()
    added = [line[1:] for line in diff.splitlines() if line.startswith("+")
             and not line.startswith("+++")]
    tag = r"(?<![A-Za-z0-9-])" + re.escape(task["id"]) + r"(?![A-Za-z0-9-])"
    need(any(re.search(tag, line) for line in added), "ROLE")
    return role_digest(repo, local, note)


def valid_path(name):
    return (isinstance(name, str) and len(name) <= 240
            and all(matches(PART, part) for part in name.split("/")))


def reserve(tasks, repo, q, now):
    fields(q, ("op", "id", "expected", "owner", "reviewer", "branch", "base",
               "role", "paths", "inputs", "requirement"))
    old = tasks.get(q["id"])
    need(not old or old["state"] == "FENCED", "CLOSED")
    owner, role = q["owner"], q["role"]
    need(owner in ACTORS and q["reviewer"] in ACTORS and owner != q["reviewer"], "ACTOR")
    need(matches(NAME, role) and matches(SCOPE, q["requirement"]), "ROLE")
    need(matches(BRANCH, q["branch"]), "BRANCH")
    paths, inputs = q["paths"], q["inputs"]
    need(type(paths) is list and 1 <= len(paths) <= 64 and all(map(valid_path, paths))
         and len(set(paths)) == len(paths), "PATH")
    note = f"docs/autonomy/memory/{owner}/{role}.md"
    need(note in paths and all(p == note or not conflict([p], ["docs/autonomy/memory"])
                               for p in paths), "ROLE")
    need(type(inputs) is list and len(inputs) <= 64 and all(matches(TASK, k) and
         k in tasks and tasks[k]["state"] == "HANDED_OFF" for k in inputs)
         and len(set(inputs)) == len(inputs), "INPUT")
    for current in tasks.values():
        if current["state"] == "RESERVED":
            need(current["owner"] != owner and current["branch"] != q["branch"]
                 and not conflict(paths, current["paths"]), "OCCUPIED")
    need(ref(repo, "refs/heads/" + q["branch"]) == q["base"], "LOCAL")
    task = {k: v for k, v in q.items() if k not in ("op", "expected")}
    task.update(state="RESERVED", note=note, lease=nonce(), last_ms=now,
                generation=old["generation"] + 1 if old else 1, expires_ms=now + DURATION)
    tasks[q["id"]] = task
    return task


def update(tasks, repo, q, now):
    op = q["op"]
    need(op in ("fence", "checkpoint", "handoff"), "COMMAND")
    extra = ("observed",) if op == "fence" else ("local", "canonical")
    fields(q, ("op", "id", "expected", "owner", "lease", "generation", *extra))
    task = tasks.get(q["id"])
    need(task and task["state"] == "RESERVED" and type(q["generation"]) is int
         and all(task[k] == q[k] for k in ("owner", "lease", "generation")), "STALE")
    if op == "fence":
        need(q["observed"] == "isolated", "ISOLATION")
        task.update(state="FENCED", lease=None, expires_ms=None, last_ms=now)
        return task
    need(now < task["expires_ms"], "EXPIRED")
    local, canonical = q["local"], q["canonical"]
    before, root = ancestry(repo, task, local, canonical)
    proof = scoped(repo, task, before, local)
    task.update(local=local, canonical=canonical, tree=root, role_digest=proof, last_ms=now)
    if op == "handoff":
        task.update(state="HANDED_OFF", lease=None, expires_ms=None)
    else:
        task["expires_ms"] = now + DURATION
    return task


def view(tasks, now):
    result = {}
    for key, task in tasks.items():
        age = now - task["last_ms"]
        active = task["state"] == "RESERVED"
        result[key] = dict(task, age_ms=age, needs_evidence=active and age >= STALE,
                           expired=active and now >= task["expires_ms"])
    return result


def operate(root, repo, q):
    outside_git(root)
    need(not repo.is_relative_to(root) and not root.is_relative_to(repo), "PATH")
    need(type(q) is dict and type(q.get("op")) is str)
    new, read = q["op"] == "init", q["op"] == "status"
    if new:
        fields(q, ("op",))
        need((repo / ".git").is_dir() and not (repo / ".git").is_symlink(), "SOURCE")
        baseline = ref(repo, "refs/heads/main")
        create_dir(root)
    with closing(connect(root, write=not read, new=new)) as db:
        db.execute("BEGIN" if read else "BEGIN IMMEDIATE")
        if new:
            db.execute(DDL)
            data = dict(policy=evaluator(), repo=str(repo), home=str(root), tasks={}, main=baseline,
                        clock="system", now_ms=0, monotonic_ms=None)
            observe_time(data, {}, persist=True)
            head = record(db, 0, "0" * 64, data, q)
            sync_dir(root)
            return {"head": head}
        seq, prev, data = load(db, root, repo)
        now = observe_time(data, {}, persist=not read)
        if read:
            fields(q, ("op",), ("expected",))
            need(q.get("expected", prev) == prev, "CONFLICT")
            return dict(head=prev, events=seq, now_ms=now, tasks=view(data["tasks"], now))
        need(matches(HASH, q.get("expected")) and q["expected"] == prev, "CONFLICT")
        need(matches(TASK, q.get("id")), "TASK")
        current = data["tasks"].get(q["id"], {})
        deadline = current.get("expires_ms")
        action = reserve if q["op"] == "reserve" else update
        task = action(data["tasks"], repo, q, now)
        checked = observe_time(data, {}, persist=True)
        if q["op"] in ("handoff", "checkpoint"):
            need(checked < deadline, "EXPIRED")
            need(ref(repo, "refs/heads/" + task["branch"]) == task["local"], "LOCAL")
            need(ref(repo, "refs/remotes/origin/" + task["branch"]) == task["canonical"], "REMOTE")
        return {**task, "head": record(db, seq, prev, data, q)}


def main():
    os.umask(0o077)
    try:
        need(len(sys.argv) == 3, "USAGE")
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        need(len(raw) <= MAX_INPUT, "LIMIT")
        reply = operate(absolute(sys.argv[1]), absolute(sys.argv[2]), decode(raw))
        sys.stdout.buffer.write(pack({"ok": True, **reply}) + b"\n")
        return 0
    except Refusal as exc:
        code = str(exc)
    except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, RecursionError, OverflowError):
        code = "UNAVAILABLE"
    sys.stdout.buffer.write(pack({"ok": False, "error": code}) + b"\n")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
