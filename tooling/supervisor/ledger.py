"""Transactional local task state and a hash-linked event/receipt journal."""
from contextlib import contextmanager
from pathlib import Path
import sqlite3

from common import (COMMAND, HASH, SCHEMA, create_dir, create_file, decode,
                    digest, matches, need, nonce, observe_time, outside_git, pack, plain_file,
                    policy, private_dir, sync_dir)
from source import git, main_head, validate_base, verify_history, verify_objects

APPLICATION_ID = 0x4A495731
EMPTY = '0' * 64
DDL = (
    'CREATE TABLE snapshot (id INTEGER PRIMARY KEY CHECK(id=1), body BLOB NOT NULL) STRICT',
    'CREATE TABLE events (seq INTEGER PRIMARY KEY, body BLOB NOT NULL, digest TEXT UNIQUE NOT NULL) STRICT',
)


def connect(root, write=False, new=False):
    private_dir(root)
    path = root / 'ledger.sqlite'
    if not new:
        plain_file(path)
    for name in ('ledger.sqlite-journal', 'ledger.sqlite-wal', 'ledger.sqlite-shm'):
        entry = root / name
        need(not entry.is_symlink(), 'INTEGRITY')
        if entry.exists():
            need(name == 'ledger.sqlite-journal', 'INTEGRITY')
            plain_file(entry)
    mode = 'rwc' if new else 'rw' if write else 'ro'
    db = sqlite3.connect(path.as_uri() + '?mode=' + mode, uri=True, timeout=2,
                         isolation_level=None)
    try:
        if hasattr(db, 'enable_load_extension'):
            db.enable_load_extension(False)
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA foreign_keys=ON')
        need(db.execute('PRAGMA trusted_schema').fetchone() == (0,), 'DURABILITY')
        need(db.execute('PRAGMA foreign_keys').fetchone() == (1,), 'DURABILITY')
        need(db.execute('PRAGMA locking_mode').fetchone() == ('normal',), 'DURABILITY')
        if new:
            db.execute('PRAGMA journal_mode=DELETE')
        if not write:
            db.execute('PRAGMA query_only=ON')
        else:
            db.execute('PRAGMA synchronous=EXTRA')
            need(db.execute('PRAGMA synchronous').fetchone() == (3,), 'DURABILITY')
        need(db.execute('PRAGMA journal_mode').fetchone() == ('delete',), 'DURABILITY')
        need(db.execute('PRAGMA busy_timeout').fetchone() == (2000,), 'DURABILITY')
        return db
    except BaseException:
        db.close()
        raise


def read_evidence(root, key):
    need(matches(HASH, key), 'INTEGRITY')
    folder = root / 'evidence'
    private_dir(folder)
    path = folder / (key + '.json')
    plain_file(path)
    need(path.stat().st_size <= 65_536, 'INTEGRITY')
    raw = path.read_bytes()
    need(digest(raw) == key, 'INTEGRITY')
    return decode(raw)


def store_evidence(root, state, item):
    raw = pack(item)
    key = digest(raw)
    folder = root / 'evidence'
    private_dir(folder)
    path = folder / (key + '.json')
    if path.exists():
        read_evidence(root, key)
    else:
        create_file(path, raw)
    if key not in state['artifacts']:
        state['artifacts'].append(key)
    return key


def validate_storage(root, data):
    private_dir(root / 'evidence')
    keys = set(data['artifacts'])
    need(len(keys) == len(data['artifacts']), 'INTEGRITY')
    snapshots = []
    for key in keys:
        item = read_evidence(root, key)
        if 'changes' in item:
            snapshots.append(item)
    verify_objects(data['repo'], snapshots)
    verify_history(data['repo'], data['baseline'], (s['sha'] for s in snapshots))
    for task in data['tasks'].values():
        for field in ('target', 'evidence', 'first_failure', 'confirmation'):
            need(task[field] is None or task[field] in keys, 'INTEGRITY')


class Ledger:
    def __init__(self, root, db):
        self.root, self.db = root, db
        self.head, self.events, self.receipts = EMPTY, [], {}
        self.data = {}

    def load(self, *, original=None):
        db = self.db
        need(db.execute('PRAGMA application_id').fetchone() == (APPLICATION_ID,), 'INTEGRITY')
        need(db.execute('PRAGMA user_version').fetchone() == (SCHEMA,), 'INTEGRITY')
        need(db.execute('PRAGMA quick_check').fetchall() == [('ok',)], 'INTEGRITY')
        known = db.execute("SELECT sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY rowid")
        need([row[0] for row in known] == list(DDL), 'INTEGRITY')
        rows = db.execute('SELECT body FROM snapshot WHERE id=1').fetchall()
        need(len(rows) == 1, 'INTEGRITY')
        self.data = data = decode(rows[0][0])
        need(data['home'] == str(original or self.root), 'RELOCATED')
        need(data['policy'] == policy() and data['command'] == COMMAND, 'POLICY')
        need(data['schema'] == SCHEMA, 'SCHEMA')
        for seq, raw, key in db.execute('SELECT seq, body, digest FROM events ORDER BY seq'):
            event = decode(raw)
            need(seq == event['seq'] == len(self.events) + 1
                 and event['prev'] == self.head and digest(raw) == key, 'INTEGRITY')
            self._remember(event, key)
        need(self.events and self.events[-1]['state_digest'] == digest(rows[0][0]), 'INTEGRITY')
        validate_storage(self.root, data)
        validate_base(data)

    def _remember(self, event, key):
        self.head = key
        self.events.append({**event, 'digest': key})
        if event['request'] is not None:
            index = (event['epoch'], event['request'])
            self.receipts[index] = (event['request_digest'], event['receipt'], key)

    def replay(self, request):
        need(request['epoch'] == self.data['epoch'], 'STALE_EPOCH')
        prior = self.receipts.get((request['epoch'], request['request']))
        if prior is None:
            return None
        fingerprint, receipt, key = prior
        need(fingerprint == digest(pack(request)), 'REQUEST_CONFLICT')
        need(receipt is not None, 'IN_FLIGHT')
        if request['op'] == 'seal':
            return {**receipt, 'head': key}
        return receipt

    def record(self, op, request, receipt):
        raw = pack(self.data)
        event = {
            'seq': len(self.events) + 1, 'epoch': self.data['epoch'], 'prev': self.head,
            'op': op, 'at_ms': self.data['now_ms'], 'task': request.get('task'),
            'actor': request.get('actor', 'prime'), 'request': request.get('request'),
            'request_digest': digest(pack(request)), 'receipt': receipt,
            'state_digest': digest(raw),
        }
        body = pack(event)
        key = digest(body)
        self.db.execute('INSERT INTO events VALUES(?,?,?)', (event['seq'], body, key))
        self.db.execute('INSERT INTO snapshot VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
                        (raw,))
        self._remember(event, key)
        return key

    def history(self):
        keys = ('seq', 'op', 'task', 'at_ms', 'digest', 'actor', 'epoch')
        return [{k: event[k] for k in keys} for event in self.events]


@contextmanager
def opened(root, *, write=False, original=None):
    db = connect(root, write)
    try:
        db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
        ledger = Ledger(root, db)
        ledger.load(original=original)
        yield ledger
        if write:
            db.commit()
        else:
            db.rollback()
    finally:
        db.close()


def initialize(root, repo, clock):
    need(clock in ('manual', 'system'), 'CLOCK')
    need(not Path(repo).is_relative_to(root) and not root.is_relative_to(Path(repo)), 'PATH')
    outside_git(root)
    base = main_head(repo)
    need(not git(repo, 'remote'), 'FIXTURE_ONLY')
    need(git(repo, 'rev-list', '--parents', '--max-count=1', base, '--').decode().split()
         == [base], 'FIXTURE_ONLY')
    verify_history(repo, base)
    create_dir(root)
    create_dir(root / 'evidence')
    db = connect(root, write=True, new=True)
    try:
        db.execute('BEGIN IMMEDIATE')
        db.execute(f'PRAGMA application_id={APPLICATION_ID}')
        db.execute(f'PRAGMA user_version={SCHEMA}')
        for sql in DDL:
            db.execute(sql)
        ledger = Ledger(root, db)
        ledger.data = {
            'schema': SCHEMA, 'epoch': nonce(), 'home': str(root), 'repo': repo,
            'policy': policy(), 'command': COMMAND, 'mode': 'ACTIVE', 'baseline': base,
            'tasks': {}, 'artifacts': [], 'clock': clock, 'now_ms': 0,
            'monotonic_ms': None, 'pending_confirmations': [],
        }
        observe_time(ledger.data, {}, persist=True)
        response = {'epoch': ledger.data['epoch']}
        ledger.record('init', {'op': 'init', 'repo': repo, 'clock': clock}, response)
        db.commit()
    finally:
        db.close()
    sync_dir(root)
    return response
