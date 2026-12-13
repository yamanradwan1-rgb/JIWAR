"""Reconstruct expected effects from the test specification, not service.py."""

from hashlib import sha256
import json
import os
from pathlib import Path
import sqlite3
import stat
import sys


def need(ok):
    if not ok:
        raise ValueError("session mismatch")


def pack(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(raw):
    return sha256(raw).hexdigest()


def private(path, limit):
    node = path.lstat()
    need(path.is_absolute() and path.resolve(strict=True) == path
         and stat.S_ISREG(node.st_mode) and node.st_nlink == 1
         and node.st_mode & 0o077 == 0 and node.st_uid == os.getuid()
         and 0 < node.st_size <= limit)
    return path.read_bytes()


def frame(raw):
    # The browser writes compact UTF-8 JSON with exactly one LF. Round-tripping
    # also rejects duplicate fields that a plain json.loads would silently drop.
    value = json.loads(raw)
    need(json.dumps(value, separators=(",", ":"), allow_nan=False).encode() + b"\n" == raw)
    return value


def observations(first):
    need(first in ("staff-a", "staff-b"))
    second = "staff-b" if first == "staff-a" else "staff-a"
    submit = {"op": "submit", "quantity": 2, "key": "guest-order"}
    claim = {"op": "claim", "id": 1, "version": 1, "key": "claim-order"}
    finish = {"op": "finish", "id": 1, "version": 2, "key": "close-order"}
    queue, read = {"op": "queue"}, {"op": "read", "id": 1}
    initial = dict(id=1, quantity=2, unit_fils=350, total_fils=700, version=1, assigned=None)
    claimed = dict(initial, assigned=first, version=2)
    done = dict(claimed, version=3)
    empty = {"items": []}
    rows = [
        ("init", {}, {"created": True}), ("expired", submit, "DENIED"),
        (first, submit, "DENIED"), ("guest", queue, "DENIED"),
        ("guest", dict(submit, quantity=True), "INPUT"),
        ("guest", dict(submit, unit_fils=1), "INPUT"),
        ("guest", submit, 81), (first, queue, empty), ("guest", submit, 82),
        (first, queue, {"items": [initial]}), ("other", queue, empty),
        ("neighbor", read, "NOT_FOUND"), ("other", claim, "NOT_FOUND"),
        ("guest", submit, initial), ("guest", dict(submit, quantity=3), "CONFLICT"),
        ("guest", claim, "DENIED"), (first, claim, claimed), (second, claim, "CONFLICT"),
        (first, claim, claimed), (second, finish, "DENIED"), ("guest", read, claimed),
        (first, finish, done), (first, finish, done), ("guest", read, done),
        ("guest", submit, initial), (first, queue, {"items": [done]}),
        ("other", read, "NOT_FOUND"),
    ]
    return rows, [(submit, initial), (claim, claimed), (finish, done)]


def check_trace(events, wanted):
    need(len(events) == len(wanted))
    # The observed lock and conflict are ordered. The two process-exit notifications need not be.
    need([e["step"] for e in events] == list(range(1, 28)))
    if events[16]["mode"] == "compete":
        events = events[:16] + [events[17], events[16]] + events[18:]
    for index, (row, (actor, body, result)) in enumerate(zip(events, wanted, strict=True), 1):
        mode, marks = {7: ("before-commit", []), 9: ("after-commit", []),
                       17: ("hold", ["LOCKED"]), 18: ("compete", ["BUSY"])}.get(index, ("normal", []))
        if type(result) is int:
            code, reply = result, None
        elif type(result) is str:
            code, reply = 1, {"ok": False, "error": result}
        else:
            code, reply = 0, {"ok": True, "data": result}
        expected = dict(step=row["step"], actor=actor, mode=mode, body=body,
                        code=code, events=marks, answer=reply)
        need(type(row["step"]) is int and pack(row) == pack(expected))


def check_disk(path, first, commands):
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        schema = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").fetchall()
        need(digest(pack(schema).encode()) ==
             "c9624bb140030b0860eda8dd0c465de8ed70abb3f3abd918960dd722c7af8a72")
        need(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)])
        need(not db.execute("PRAGMA foreign_key_check").fetchall())
        need(db.execute("SELECT * FROM request").fetchall() == [(1, "guest", "north", 2, 350, 3, first)])
        need(db.execute("SELECT * FROM principal ORDER BY name").fetchall() == [
            ("expired", "north", "guest", 0), ("guest", "north", "guest", 1),
            ("neighbor", "north", "guest", 1), ("other", "south", "staff", 1),
            ("staff-a", "north", "staff", 1), ("staff-b", "north", "staff", 1),
        ])
        expected = []
        for version, (command, receipt) in enumerate(commands, 1):
            actor = "guest" if version == 1 else first
            expected.append((1, version, actor, command["key"], digest(pack(command).encode()), pack(receipt)))
        history = db.execute("SELECT * FROM event ORDER BY version").fetchall()
        need(history == expected)
        return json.loads(history[0][-1])
    finally:
        db.close()


def verify(root):
    db = root / "service.sqlite"
    base = root.lstat()
    need(root.is_absolute() and root.resolve(strict=True) == root and stat.S_ISDIR(base.st_mode)
         and base.st_uid == os.getuid() and stat.S_IMODE(base.st_mode) == 0o700)
    names = {"service.sqlite", "browser.json", "trace.jsonl"}
    need({entry.name for entry in root.iterdir()} == names)
    report = frame(private(root / "browser.json", 4096))
    stream = private(root / "trace.jsonl", 131_072)
    first = report["first"]
    rows, commands = observations(first)
    expected = dict(calls=27, contexts=8, blocked=0, first=first, browser="158.0.8127.0",
                    trace=digest(stream), scope="synthetic-only")
    need(pack(report) == pack(expected))
    check_trace(list(map(frame, stream.splitlines(keepends=True))), rows)
    original = private(db, 1_048_576)
    receipt = check_disk(db, first, commands)
    need(original == private(db, 1_048_576) and {entry.name for entry in root.iterdir()} == names)
    return dict(trace=digest(stream), database=digest(original), requests=1, events=3,
                projection={k: receipt[k] for k in ("quantity", "unit_fils", "total_fils")})


def controls(root, output):
    """Exercise mistakes against separate private copies, never the source."""
    reference = verify(root)
    need(output.is_absolute() and output.resolve() == output and not output.is_relative_to(root))
    parent = output.parent.lstat()
    need(stat.S_ISDIR(parent.st_mode) and parent.st_uid == os.getuid()
         and stat.S_IMODE(parent.st_mode) == 0o700)
    output.mkdir()
    original = private(root / "trace.jsonl", 131_072)
    lines = original.splitlines(keepends=True)
    report = frame(private(root / "browser.json", 4096))
    database = private(root / "service.sqlite", 1_048_576)
    results = {}

    def line(obj):
        return json.dumps(obj, separators=(",", ":")).encode() + b"\n"

    def case(name, *, trace=original, statement=None, valid=False, duplicate=False, extra=False):
        folder = output / name
        folder.mkdir()
        # Keep the trace hash correct, even for incorrect observations.
        (folder / "trace.jsonl").write_bytes(trace)
        raw = line(dict(report, trace=digest(trace)))
        if duplicate:
            raw = b'{"calls":1,' + raw[1:]
        (folder / "browser.json").write_bytes(raw)
        if extra:
            (folder / "unexpected").write_bytes(b"x")
        path = folder / "service.sqlite"
        path.write_bytes(database)
        if statement:
            db = sqlite3.connect(path)
            try:
                with db:
                    db.execute(statement)
            finally:
                db.close()
        try:
            verify(folder)
        except ValueError:
            accepted = False
        else:
            accepted = True
        need(accepted is valid)
        results[name] = "accepted" if accepted else "refused"

    case("reference", valid=True)
    swapped = lines.copy()
    swapped[16], swapped[17] = (line(dict(frame(lines[17]), step=17)),
                               line(dict(frame(lines[16]), step=18)))
    case("exit-order", trace=b"".join(swapped), valid=True)
    for index, row in enumerate(lines):
        changed = lines.copy()
        changed[index] = line(dict(frame(row), code=87))
        case("step-%02d" % (index + 1), trace=b"".join(changed))
    case("truncated", trace=original[:-1])
    case("duplicate-trace", trace=b'{"step":0,' + original[1:])
    case("duplicate-report", duplicate=True)
    case("extra-entry", extra=True)
    case("missing-event", statement="DELETE FROM event WHERE version=3")
    case("wrong-digest", statement="UPDATE event SET input_digest='x' WHERE version=1")
    case("wrong-receipt", statement="UPDATE event SET receipt='{}' WHERE version=2")
    case("wrong-principal", statement="UPDATE principal SET active=1 WHERE name='expired'")
    case("two-requests", statement="INSERT INTO request VALUES(2,'guest','north',2,350,1,NULL)")
    case("unexpected-table", statement="CREATE TABLE extra (id INTEGER)")
    need(verify(root) == reference)
    return results


if __name__ == "__main__":
    try:
        os.umask(0o077)
        if len(sys.argv) == 4 and sys.argv[1] == "--controls":
            print(pack(controls(Path(sys.argv[2]), Path(sys.argv[3]))))
        else:
            need(len(sys.argv) == 2)
            print(pack(verify(Path(sys.argv[1]))))
    except (ValueError, OSError, TypeError, KeyError, sqlite3.Error, IndexError, RecursionError):
        raise SystemExit("invalid session evidence")
