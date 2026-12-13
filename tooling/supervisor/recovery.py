"""One-way local recovery drill. The source is sealed, never reset in place."""
import os
from pathlib import Path
import tempfile

from actions import WORKING, exact_input
from common import (HASH, absolute, create_dir, create_file, fields, matches, need,
                    nonce, observe_time, outside_git, pack, private_dir, sync_dir)
from ledger import connect, opened, read_evidence, store_evidence


def copy_snapshot(source, destination):
    """Use the backup API, not a copy of a possibly hot database file."""
    db = connect(destination, write=True, new=True)
    try:
        source.db.backup(db)
        need(db.execute('PRAGMA integrity_check').fetchall() == [('ok',)], 'INTEGRITY')
    finally:
        db.close()
    path = destination / 'ledger.sqlite'
    with path.open('rb') as handle:
        os.fsync(handle.fileno())
    create_dir(destination / 'evidence')
    for key in source.data['artifacts']:
        body = read_evidence(source.root, key)
        saved = store_evidence(destination, {'artifacts': []}, body)
        need(saved == key, 'INTEGRITY')
    sync_dir(destination)


def verify_snapshot(snapshot, source, expected):
    need(snapshot.data['mode'] == 'SEALED' and snapshot.head == expected, 'DIVERGED')
    need(snapshot.data['home'] == str(source), 'RELOCATED')
    for task in snapshot.data['tasks'].values():
        if task['checkpoint'] is not None:
            exact_input(snapshot, task)


def backup(root, expected):
    directory = root / 'backup'
    with opened(root) as source:
        verify_snapshot(source, root, expected)
        if not directory.exists():
            staging = Path(tempfile.mkdtemp(prefix='backup-', dir=root))
            copy_snapshot(source, staging)
            with opened(staging, original=root) as candidate:
                verify_snapshot(candidate, root, expected)
            # A simultaneous exact replay may already have published this snapshot.
            try:
                staging.rename(directory)
            except OSError:
                if not directory.is_dir():
                    raise
            sync_dir(root)
        private_dir(directory)
        with opened(directory, original=root) as sealed:
            verify_snapshot(sealed, root, expected)


def restore(root, request):
    fields(request, ('op', 'source', 'expected_head'))
    expected = request['expected_head']
    need(matches(HASH, expected), 'DIVERGED')
    outside_git(root)
    source = absolute(request['source'])
    need(not root.is_relative_to(source) and not source.is_relative_to(root)
         and not root.exists() and root.parent.is_dir(), 'PATH')
    # Validate both the sealed high-water mark and the copy before fencing.
    with opened(source) as current, opened(source / 'backup', original=source) as saved:
        verify_snapshot(current, source, expected)
        verify_snapshot(saved, source, expected)
        repo = Path(saved.data['repo'])
        need(not root.is_relative_to(repo) and not repo.is_relative_to(root), 'PATH')
        # Exclusive capability consumption on this one local volume. If interrupted
        # after fencing, fail closed for manual recovery, never fork a second writer.
        create_file(source / 'transferred', pack({'target': str(root), 'head': expected}))
        staging = Path(tempfile.mkdtemp(prefix='restore-', dir=root.parent))
        copy_snapshot(saved, staging)
    with opened(staging, write=True, original=source) as ledger:
        verify_snapshot(ledger, source, expected)
        data = ledger.data
        now = observe_time(data, {}, persist=True)
        done = sorted(k for k, t in data['tasks'].items() if t['state'] == 'DONE')
        need(done, 'INTEGRITY')
        data.update(epoch=nonce(), home=str(root), mode='HOLD', pending_confirmations=done)
        for task in data['tasks'].values():
            if task['state'] in WORKING:
                # The new lease is already expired. Its only use is reconciliation.
                task.update(lease=nonce(), expires_ms=now, next='isolate and reconcile prior work')
            task.update(confirmation=None, confirm_attempt=0, confirm_interruption=None)
        reply = {'epoch': data['epoch'], 'mode': data['mode'], 'pending_confirmations': list(done)}
        ledger.record('restore', request, reply)
    with opened(staging, original=root) as tested:
        need(tested.data['mode'] == 'HOLD' and tested.data['epoch'] == reply['epoch'], 'INTEGRITY')
    need(not root.exists() and not root.is_symlink(), 'EXISTS')
    staging.rename(root)
    sync_dir(root.parent)
    return reply
