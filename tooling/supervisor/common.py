"""Shared protocol primitives for private, disposable W02 drills."""
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import secrets
import time

ACTORS = ('prime', 'worker-1', 'worker-2')
SCHEMA = 1
COMMAND = 'fixture-v1'
LEASE = 60_000
MAX_LEASE = 300_000
MAX_TICK = (1 << 53) - 1
MAX_ATTEMPTS = 3
MAX_INPUT = 65_536
HASH = re.compile('[0-9a-f]{64}')
SHA = re.compile('[0-9a-f]{40}')
NAME = re.compile('[A-Za-z0-9_-]{1,64}')


class Refusal(Exception):
    """Only the public reason code may be printed by the CLI."""


def need(valid, code='INVALID'):
    if not valid:
        raise Refusal(code)


def matches(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def fields(record, required, optional=()):
    need(type(record) is dict)
    keys = set(required)
    need(keys <= record.keys() <= keys | set(optional))


def _pairs(items):
    result = dict(items)
    need(len(items) == len(result), 'DUPLICATE_KEY')
    return result


def _nonfinite(_):
    raise Refusal('INVALID')


def decode(raw):
    if type(raw) is bytes:
        raw = raw.decode('utf-8')
    return json.loads(raw, object_pairs_hook=_pairs, parse_constant=_nonfinite)


def pack(obj):
    return json.dumps(obj, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()


def digest(raw):
    return sha256(raw).hexdigest()


def nonce():
    return secrets.token_hex(16)


def absolute(text):
    need(type(text) is str and bool(text) and '\x00' not in text, 'PATH')
    path = Path(text)
    need(path.is_absolute() and path == path.resolve() and path != Path('/'), 'PATH')
    return path


def outside_git(path):
    """Private ledgers and backups must not enter any source worktree."""
    for parent in path.parents:
        need(parent.name != '.git' and not (parent / '.git').is_file()
             and not (parent / '.git' / 'HEAD').exists()
             and not ((parent / 'HEAD').is_file() and (parent / 'objects').is_dir()),
             'PATH')


def plain_file(path):
    need(not path.is_symlink() and path.is_file() and path.stat().st_nlink == 1, 'INTEGRITY')


def private_dir(path):
    need(path.is_dir() and not path.is_symlink(), 'INTEGRITY')
    stat = path.stat()
    need(stat.st_uid == os.geteuid() and not stat.st_mode & 0o077, 'PERMISSION')


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def create_dir(path):
    need(path.parent.is_dir() and not path.is_symlink(), 'PATH')
    try:
        path.mkdir(mode=0o700)
    except FileExistsError:
        raise Refusal('EXISTS') from None
    sync_dir(path.parent)


def create_file(path, raw):
    """Exclusive durable small write. A partial orphan is never trusted."""
    try:
        with path.open('xb') as out:
            out.write(raw)
            out.flush()
            os.fsync(out.fileno())
    except FileExistsError:
        raise Refusal('EXISTS') from None
    sync_dir(path.parent)


def policy():
    """A changed evaluator or harness requires an explicit new rehearsal."""
    root = Path(__file__).resolve().parent
    names = ('cli', 'common', 'source', 'smoke', 'ledger', 'runner', 'actions', 'recovery')
    return digest(pack({n: digest((root / (n + '.py')).read_bytes()) for n in names}))


def deadline(tick):
    # Never issue a lease that the strictly bounded manual clock cannot expire.
    need(type(tick) is int and 0 <= tick <= MAX_TICK, 'CLOCK')
    return tick


def observe_time(data, request, *, persist=False):
    if data['clock'] == 'manual':
        now = request.get('now_ms', data['now_ms'])
        deadline(now)
    else:
        need('now_ms' not in request, 'CLOCK')
        now, mono = time.time_ns() // 1_000_000, time.monotonic_ns() // 1_000_000
        if data['monotonic_ms'] is not None:
            elapsed = mono - data['monotonic_ms']
            need(elapsed >= 0 and abs(now - data['now_ms'] - elapsed) <= 5_000, 'CLOCK')
        if persist:
            data['monotonic_ms'] = mono
    need(now >= data['now_ms'], 'CLOCK')
    if persist:
        data['now_ms'] = now
    return now
