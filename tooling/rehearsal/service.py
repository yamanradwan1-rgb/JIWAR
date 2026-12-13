"""Synthetic W03 transaction exercise only. No network, real identities or payments.

A trusted harness binds a fixed principal to a browser context. Neither identity
nor a fault plan is accepted from the request body. One child handles one RPC.
"""

import hashlib
import json
import os
from pathlib import Path
import re
import select
import sqlite3
import stat
import sys

SCHEMA = """
CREATE TABLE principal (
  name TEXT PRIMARY KEY, property TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('guest','staff')),
  active INTEGER NOT NULL CHECK (active IN (0,1))
) STRICT;
CREATE TABLE request (
  id INTEGER PRIMARY KEY, guest TEXT NOT NULL REFERENCES principal,
  property TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 3),
  unit_fils INTEGER NOT NULL CHECK (unit_fils = 350),
  version INTEGER NOT NULL CHECK (version BETWEEN 1 AND 3),
  assigned TEXT REFERENCES principal,
  CHECK ((version = 1) = (assigned IS NULL))
) STRICT;
CREATE TABLE event (
  request_id INTEGER NOT NULL REFERENCES request,
  version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES principal,
  command TEXT NOT NULL, input_digest TEXT NOT NULL, receipt TEXT NOT NULL,
  PRIMARY KEY(request_id, version), UNIQUE(actor, command)
) STRICT;
"""
PRINCIPALS = [
    ("guest", "north", "guest", 1), ("neighbor", "north", "guest", 1),
    ("expired", "north", "guest", 0), ("staff-a", "north", "staff", 1),
    ("staff-b", "north", "staff", 1), ("other", "south", "staff", 1),
]
FIELDS = {"submit": {"key", "quantity"}, "read": {"id"}, "queue": set(),
          "claim": {"key", "id", "version"}, "finish": {"key", "id", "version"}}


class Denied(Exception):
    pass


def require(ok, reason="INPUT"):
    if not ok:
        raise Denied(reason)


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), sort_keys=True)


def unique(fields):
    result = dict(fields)
    require(len(result) == len(fields))
    return result


def initialize(path):
    # Do not truncate or reinitialize an existing database, even after a fault.
    with path.open("xb"):
        pass
    with sqlite3.connect(path) as db:
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO principal VALUES(?,?,?,?)", PRINCIPALS)
    return {"created": True}


def snapshot(row):
    return dict(id=row["id"], version=row["version"], assigned=row["assigned"],
                quantity=row["quantity"], unit_fils=row["unit_fils"],
                total_fils=row["quantity"] * row["unit_fils"])


def visible(db, key, property_id, guest, actor):
    row = db.execute("SELECT * FROM request WHERE id=? AND property=?", (key, property_id)).fetchone()
    require(row is not None and (not guest or row["guest"] == actor), "NOT_FOUND")
    return row


def operate(db, actor, body):
    who = db.execute("SELECT * FROM principal WHERE name=? AND active=1", (actor,)).fetchone()
    require(who is not None, "DENIED")
    guest, hotel = who["role"] == "guest", who["property"]
    require(type(body) is dict and type(body.get("op")) is str)
    op = body["op"]
    require(op in FIELDS and body.keys() == FIELDS[op] | {"op"})
    for key in ("id", "version", "quantity"):
        if key in body:
            require(type(body[key]) is int and 1 <= body[key] < 2**53)
    if op == "read":
        return snapshot(visible(db, body["id"], hotel, guest, actor))
    require(guest == (op == "submit"), "DENIED")
    if op == "queue":
        rows = db.execute("SELECT * FROM request WHERE property=? ORDER BY id", (hotel,))
        return {"items": [snapshot(row) for row in rows]}

    key = body["key"]
    require(type(key) is str and re.fullmatch("[a-z0-9-]{1,32}", key))
    digest = hashlib.sha256(encode(body).encode()).hexdigest()
    event = db.execute("SELECT * FROM event WHERE actor=? AND command=?", (actor, key)).fetchone()
    if event is not None:
        require(event["input_digest"] == digest, "CONFLICT")
        return json.loads(event["receipt"])

    if op == "submit":
        require(body["quantity"] <= 3)
        request_id = db.execute(
            "INSERT INTO request(guest,property,quantity,unit_fils,version) VALUES(?,?,?,350,1)",
            (actor, hotel, body["quantity"])).lastrowid
    else:
        request_id = body["id"]
        current = visible(db, request_id, hotel, False, actor)
        expected = 1 if op == "claim" else 2
        require(current["version"] == body["version"] == expected, "CONFLICT")
        if op == "finish":
            require(current["assigned"] == actor, "DENIED")
        update = db.execute(
            "UPDATE request SET version=version+1, assigned=? WHERE property=? AND id=? AND version=?",
            (actor, hotel, request_id, expected))
        require(update.rowcount == 1, "CONFLICT")
    response = snapshot(visible(db, request_id, hotel, guest, actor))
    db.execute("INSERT INTO event VALUES(?,?,?,?,?,?)",
               (request_id, response["version"], actor, key, digest, encode(response)))
    return response


def transact(path, actor, body, mode):
    require(mode in ("normal", "before-commit", "after-commit", "hold", "compete"))
    if mode != "normal":
        action = "claim" if mode in ("hold", "compete") else "submit"
        require(type(body) is dict and body.get("op") == action)
    node = path.lstat()
    require(stat.S_ISREG(node.st_mode) and node.st_nlink == 1 and node.st_uid == os.getuid()
            and not node.st_mode & 0o077, "STORE")
    db = sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, isolation_level=None,
                         timeout=0 if mode == "compete" else 8)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA synchronous=FULL")
        if mode == "compete":
            # A real busy result is required; scheduler order alone does not prove overlap.
            try:
                db.execute("BEGIN IMMEDIATE")
            except sqlite3.OperationalError as err:
                if err.sqlite_errorcode != sqlite3.SQLITE_BUSY:
                    raise
            else:
                raise RuntimeError("missing overlap")
            print("BUSY", flush=True)
            db.execute("PRAGMA busy_timeout=8000")
        db.execute("BEGIN IMMEDIATE")
        response = operate(db, actor, body)
        if mode == "hold":
            print("LOCKED", flush=True)
            if not select.select([sys.stdin], [], [], 8)[0] or sys.stdin.buffer.readline(16) != b"go\n":
                raise RuntimeError("barrier")
        if mode == "before-commit":
            os._exit(81)
        db.commit()
        if mode == "after-commit":
            os._exit(82)
        return response
    finally:
        db.close()


def main(args):
    try:
        require(len(args) == 3)
        root, actor, mode = args
        folder = Path(root)
        info = folder.lstat()
        require(folder.is_absolute() and folder.resolve(strict=True) == folder
                and stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid()
                and stat.S_IMODE(info.st_mode) == 0o700, "STORE")
        path = folder / "service.sqlite"
        if actor == "init" and mode == "normal":
            result = initialize(path)
        else:
            raw = sys.stdin.buffer.readline(2049)
            require(len(raw) <= 2048 and raw.endswith(b"\n"))
            result = transact(path, actor, json.loads(raw, object_pairs_hook=unique), mode)
        print(encode({"ok": True, "data": result}))
        return 0
    except Denied as denial:
        print(encode({"ok": False, "error": denial.args[0]}))
        return 1
    except (ValueError, sqlite3.Error, OSError, RuntimeError):
        print(encode({"ok": False, "error": "UNAVAILABLE"}))
        return 2


if __name__ == "__main__":
    os.umask(0o077)
    raise SystemExit(main(sys.argv[1:]))
