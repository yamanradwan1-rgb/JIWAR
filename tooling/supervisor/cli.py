"""One supervised protocol-1 request per process. See W02-contract.md."""
import os
from pathlib import Path
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

from actions import apply, status, validate
from common import (MAX_INPUT, Refusal, absolute, decode, fields, need, observe_time, pack)
from ledger import initialize, opened
from recovery import backup, restore
from runner import execute
from source import validate_base


def dispatch(root, request, fault):
    need(type(request) is dict)
    op = request.get('op')
    if fault:
        need((op == 'claim' and fault in ('before-commit', 'after-commit'))
             or (op == 'verify' and fault in ('runner-exit', 'timeout'))
             or (op == 'confirm' and fault == 'confirm-exit'), 'FAULT')
    if op == 'init':
        fields(request, ('op', 'repo', 'clock'))
        repo = absolute(request['repo'])
        return initialize(root, str(repo), request['clock'])
    if op == 'restore':
        return restore(root, request)
    if op in ('history', 'status'):
        with opened(root) as ledger:
            if op == 'status':
                return status(ledger, request)
            fields(request, ('op',))
            return {'events': ledger.history()}
    validate(request)
    if op in ('verify', 'confirm'):
        return execute(root, request, fault)
    with opened(root, write=True) as ledger:
        data = ledger.data
        need(not fault or data['clock'] == 'manual', 'FAULT')
        response = ledger.replay(request)
        if response is None:
            observe_time(data, request, persist=True)
            checked = op in ('review', 'checkpoint', 'progress', 'heartbeat')
            expires = data['tasks'].get(request.get('task'), {}).get('expires_ms') if checked else None
            response = apply(ledger, request)
            validate_base(data)
            if checked:
                need(observe_time(data, {}, persist=True) < expires, 'EXPIRED')
            head = ledger.record(op, request, response)
            if op == 'seal':
                response = {**response, 'head': head}
            if fault == 'before-commit':
                os._exit(81)
    if fault == 'after-commit':
        os._exit(82)
    if op == 'seal':
        backup(root, response['head'])
    return response


def main(argv):
    os.umask(0o077)
    try:
        need(len(argv) == 1 or (len(argv) == 3 and argv[1] == '--fault' and argv[2]), 'ARGUMENT')
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        need(len(raw) <= MAX_INPUT, 'INPUT_LIMIT')
        result = dispatch(absolute(argv[0]), decode(raw), argv[2] if len(argv) == 3 else None)
        sys.stdout.buffer.write(pack({'ok': True, **result}) + b'\n')
        return 0
    except Refusal as refused:
        code = str(refused)
    except sqlite3.Error as err:
        code = 'BUSY' if getattr(err, 'sqlite_errorcode', -1) in (5, 6) else 'STORAGE'
    except (OSError, ValueError, TypeError, KeyError, RecursionError, OverflowError):
        code = 'INVALID_OR_UNAVAILABLE'
    sys.stdout.buffer.write(pack({'ok': False, 'error': code}) + b'\n')
    return 1


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
