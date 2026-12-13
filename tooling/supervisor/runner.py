"""Finite verifier. Keep the SQLite writer out of the child execution window."""
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import time

from actions import active, exact_input, release, validate_pass
from common import (COMMAND, LEASE, MAX_ATTEMPTS, MAX_TICK, deadline, digest, need, nonce,
                    observe_time, policy)
from ledger import opened, store_evidence
from source import conflict, validate_base


def smoke(root, raw, delayed):
    cmd = [sys.executable, '-I', '-B', str(Path(__file__).resolve().with_name('smoke.py'))]
    if delayed:
        cmd.append('--delay')
    bound_ms = 750 if delayed else 30_000
    start = time.monotonic_ns()
    with tempfile.TemporaryDirectory(prefix='run-', dir=root) as cwd:
        try:
            child = subprocess.run(cmd, cwd=cwd, env={'LC_ALL': 'C.UTF-8'},
                                   input=raw, capture_output=True, timeout=bound_ms / 1000)
            code, stdout, stderr = child.returncode, child.stdout, child.stderr
            outcome = {(0, b'PASS\n', b''): 'PASS',
                       (1, b'FAIL\n', b''): 'FAIL'}.get((code, stdout, stderr), 'ERROR')
            if delayed:
                outcome = 'ERROR'
        except subprocess.TimeoutExpired as failure:
            code, outcome = None, 'TIMEOUT'
            stdout, stderr = failure.stdout or b'', failure.stderr or b''
        except OSError:
            code, stdout, stderr, outcome = None, b'', b'', 'ERROR'
    return {
        'outcome': outcome, 'command': COMMAND, 'limit_ms': bound_ms, 'exit': code,
        'elapsed_ns': time.monotonic_ns() - start, 'stdout_digest': digest(stdout),
        'stderr_digest': digest(stderr), 'python': sys.version.split()[0],
        'sqlite': sqlite3.sqlite_version, 'fault': 'timeout' if delayed else None,
    }


def reserve(ledger, request):
    data = ledger.data
    now = observe_time(data, request, persist=True)
    confirming = request['op'] == 'confirm'
    if confirming:
        need(data['mode'] == 'HOLD' and request['task'] in data['pending_confirmations'], 'HOLD')
        task = data['tasks'][request['task']]
        need(task['state'] == 'DONE' and task['reviewer'] == request['actor'], 'ACTOR')
        need(task['active_run'] is None, 'IN_FLIGHT')
        for key in data['pending_confirmations']:
            other = data['tasks'][key]
            if other['active_run'] is not None:
                need(task['reviewer'] != other['reviewer']
                     and not conflict(task['paths'], other['paths']), 'CONFLICT')
        validate_pass(ledger, task, request)
        need(task['confirm_attempt'] < MAX_ATTEMPTS, 'ATTEMPTS')
        task.update(confirm_attempt=task['confirm_attempt'] + 1, lease=nonce(),
                    expires_ms=deadline(now + LEASE), next='reconcile if confirmation is interrupted')
    else:
        need(data['mode'] == 'ACTIVE', 'FROZEN')
        task = active(ledger, request)
        need(task['state'] in ('CHECKPOINTED', 'RETRY'), 'STATE')
        need(task['checkpoint'] == request['sha'], 'MISMATCH')
        need(task['attempt'] < MAX_ATTEMPTS, 'ATTEMPTS')
        need(task['retry_after_ms'] is None or now >= task['retry_after_ms'], 'BACKOFF')
        task.update(state='RUNNING', attempt=task['attempt'] + 1, retry_after_ms=None,
                    progress_ms=now, next='reconcile if the fixed check is interrupted')
    source, raw = exact_input(ledger, task)
    now = observe_time(data, {}, persist=True)
    if not confirming:
        active(ledger, request)
    run = nonce()
    task['active_run'] = run
    trial = {
        'epoch': data['epoch'], 'task': task['id'], 'owner': task['owner'],
        'reviewer': task['reviewer'], 'generation': task['generation'], 'run': run,
        'attempt': task['attempt'], 'sha': source['sha'], 'tree': source['tree'],
        'input_digest': source['input_digest'], 'target': task['target'],
        'policy': data['policy'], 'acceptance_version': task['acceptance_version'],
        'phase': request['op'], 'started_ms': now, 'confirm_attempt': task['confirm_attempt'],
    }
    ledger.record(request['op'] + ':start', request, None)
    return trial, raw


def finish(ledger, request, trial):
    data = ledger.data
    # A concurrent heartbeat can advance the controlled clock. Never move it back.
    now = observe_time(data, {}, persist=True)
    need(data['epoch'] == trial['epoch'] and data['policy'] == policy(), 'STALE_EPOCH')
    task = data['tasks'][trial['task']]
    need(task['active_run'] == trial['run'] and task['generation'] == trial['generation']
         and task['target'] == trial['target'] and task['attempt'] == trial['attempt'], 'STALE_RUN')
    confirming = request['op'] == 'confirm'
    if confirming:
        need(data['mode'] == 'HOLD' and task['id'] in data['pending_confirmations'], 'HOLD')
        validate_pass(ledger, task, request)
    else:
        need(data['mode'] == 'ACTIVE' and task['state'] == 'RUNNING', 'STATE')
        active(ledger, request)
    exact_input(ledger, task)
    validate_base(data)
    now = observe_time(data, {}, persist=True)
    if confirming:
        need(task['confirm_attempt'] == trial['confirm_attempt'] and now < task['expires_ms'],
             'EXPIRED')
    else:
        active(ledger, request)
    key = store_evidence(ledger.root, data, {**trial, 'finished_ms': now})
    task.update(active_run=None, progress_ms=now)
    outcome = trial['outcome']
    if confirming:
        task.update(confirmation=key, lease=None, expires_ms=None, next='retain the verified source')
        if outcome == 'PASS':
            data['pending_confirmations'].remove(task['id'])
            if not data['pending_confirmations']:
                data['mode'] = 'ACTIVE'
        else:
            data['mode'] = 'QUARANTINED'
        return {'mode': data['mode'], 'outcome': outcome, 'evidence': key}
    task.update(tested=trial['sha'], evidence=key)
    if outcome == 'PASS':
        task.update(state='REVIEW', next='independent review of exact source and evidence')
    else:
        task['first_failure'] = task['first_failure'] or key
        if outcome == 'TIMEOUT' and task['attempt'] < MAX_ATTEMPTS:
            delay = (500 << (task['attempt'] - 1)) + secrets.randbelow(250)
            # If this lease will end first, a fresh lease must still fit after expiry.
            if now + delay < task['expires_ms'] or task['expires_ms'] + LEASE <= MAX_TICK:
                task.update(state='RETRY', retry_after_ms=now + delay, next='recheck after backoff')
            else:
                release(task, 'BLOCKED', 'retain timeout at the clock boundary', 'CLOCK_LIMIT')
        else:
            release(task, 'BLOCKED', 'inspect first failure; no automatic rerun', outcome)
    return {'state': task['state'], 'outcome': outcome, 'evidence': key,
            'attempt': task['attempt'], 'retry_after_ms': task['retry_after_ms']}


def execute(root, request, fault):
    with opened(root, write=True) as ledger:
        allowed = ('runner-exit', 'timeout') if request['op'] == 'verify' else ('confirm-exit',)
        need(not fault or (ledger.data['clock'] == 'manual' and fault in allowed), 'FAULT')
        replay = ledger.replay(request)
        if replay is not None:
            return replay
        trial, raw = reserve(ledger, request)
    if fault == 'confirm-exit':
        os._exit(84)
    if fault == 'runner-exit':
        os._exit(83)  # Synthetic interrupted verifier. No live agent is involved.
    trial.update(smoke(root, raw, fault == 'timeout'))
    with opened(root, write=True) as ledger:
        response = finish(ledger, request, trial)
        ledger.record(request['op'], request, response)
    return response
