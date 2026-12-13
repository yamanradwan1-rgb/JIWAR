"""Single-transaction commands. No arbitrary actions, scripts, Git writes or network."""
from common import (ACTORS, COMMAND, LEASE, MAX_ATTEMPTS, MAX_LEASE, MAX_TICK, NAME, SHA,
                    deadline, fields, matches, need, nonce, observe_time)
from ledger import read_evidence, store_evidence
from source import conflict, path_ok, read_candidate, verify_history

OPERATIONS = {
    'plan': ('tasks',), 'claim': ('task',), 'heartbeat': ('task', 'lease'),
    'progress': ('task', 'lease', 'next'), 'checkpoint': ('task', 'lease', 'sha'),
    'verify': ('task', 'lease', 'sha'), 'reconcile': ('task', 'lease', 'observed'),
    'review': ('task', 'lease', 'sha', 'evidence', 'decision'),
    'confirm': ('task', 'sha', 'evidence'), 'seal': (),
}
WORKING = ('CLAIMED', 'CHECKPOINTED', 'RUNNING', 'RETRY', 'REVIEW')


def validate(request):
    op = request.get('op')
    need(isinstance(op, str) and op in OPERATIONS, 'COMMAND')
    required = ('op', 'actor', 'request', 'epoch', *OPERATIONS[op])
    fields(request, required, ('now_ms', 'ack') if op == 'review' else ('now_ms',))
    need(request['actor'] in ACTORS and matches(NAME, request['request']), 'IDENTITY')
    need(matches(NAME, request['epoch']), 'STALE_EPOCH')
    if 'task' in request:
        need(matches(NAME, request['task']), 'TASK')
    if 'lease' in request:
        need(matches(NAME, request['lease']), 'LEASE')
    if 'sha' in request:
        need(matches(SHA, request['sha']), 'SOURCE')


def make_task(item, base):
    fields(item, ('id', 'owner', 'reviewer', 'deps', 'paths', 'base'))
    need(matches(NAME, item['id']) and item['base'] == base, 'BASE')
    need(item['owner'] in ACTORS and item['reviewer'] in ACTORS
         and item['owner'] != item['reviewer'], 'REVIEWER')
    paths, deps = item['paths'], item['deps']
    need(isinstance(paths, list) and 1 <= len(paths) <= 32 and path_ok(paths[0])
         and paths[0].endswith('.json') and all(p == 'fixture' or path_ok(p) for p in paths)
         and len(paths) == len(set(paths)), 'PATH')
    need(isinstance(deps, list) and all(matches(NAME, d) for d in deps)
         and len(deps) == len(set(deps)), 'DEPENDENCY')
    return {
        **item, 'state': 'READY', 'generation': 0, 'attempt': 0, 'lease': None,
        'expires_ms': None, 'heartbeat_ms': None, 'progress_ms': None, 'claimed_ms': None,
        'checkpoint': None, 'target': None, 'tested': None, 'evidence': None,
        'first_failure': None, 'confirmation': None, 'retry_after_ms': None,
        'next': 'claim when eligible', 'blocked_reason': None, 'last_checkpoint': None,
        'wave': 'W02', 'requirements': ['NFR-09'], 'acceptance_version': 'acceptance-v1',
        'runner': COMMAND, 'active_run': None, 'decision': None,
        'confirm_attempt': 0, 'confirm_interruption': None,
    }


def plan(data, request):
    need(request['actor'] == 'prime', 'ACTOR')
    specs, tasks = request['tasks'], data['tasks']
    need(type(specs) is list and specs and len(specs) + len(tasks) <= 128, 'PLAN')
    for item in specs:
        task = make_task(item, data['baseline'])
        need(task['id'] not in tasks, 'DUPLICATE_TASK')
        tasks[task['id']] = task
    # Kahn's algorithm also rejects unknown or self dependencies.
    edges = {name: set(t['deps']) for name, t in tasks.items()}
    while edges:
        leaves = {name for name, deps in edges.items() if not deps}
        need(leaves, 'DEPENDENCY')
        edges = {n: deps - leaves for n, deps in edges.items() if n not in leaves}
    return {'planned': [s['id'] for s in specs]}


def eligible(data, t):
    tasks = data['tasks']
    return (data['mode'] == 'ACTIVE' and t['state'] == 'READY'
            and all(tasks[d]['state'] == 'DONE' for d in t['deps'])
            and not any(other['state'] in WORKING
                        and (other['owner'] == t['owner'] or conflict(t['paths'], other['paths']))
                        for other in tasks.values()))


def expired(t, now):
    return t['lease'] is not None and now >= t['expires_ms']


def status(ledger, request):
    fields(request, ('op',), ('now_ms',))
    data = ledger.data
    now = observe_time(data, request)
    return {
        'epoch': data['epoch'], 'head': ledger.head, 'mode': data['mode'], 'now_ms': now,
        'schema': data['schema'], 'command': data['command'], 'policy': data['policy'],
        'events': len(ledger.events), 'pending_confirmations': data['pending_confirmations'],
        'ready': sorted(k for k, t in data['tasks'].items()
                        if now + LEASE <= MAX_TICK and eligible(data, t)),
        'tasks': {k: {**t, 'expired': expired(t, now)} for k, t in data['tasks'].items()},
    }


def active(ledger, request, *, review=False):
    t = ledger.data['tasks'].get(request['task'])
    need(t and t['state'] in WORKING and request['lease'] == t['lease'], 'STALE_LEASE')
    need(not expired(t, ledger.data['now_ms']), 'EXPIRED')
    need(request['actor'] == t['reviewer' if review else 'owner'], 'ACTOR')
    return t


def release(t, state, next_action, reason=None):
    t.update(state=state, next=next_action, blocked_reason=reason,
             lease=None, expires_ms=None, active_run=None, retry_after_ms=None)


def reconcile_confirmation(ledger, request):
    """Release only an observed and expired recovery check, never the original approval."""
    data = ledger.data
    t = data['tasks'].get(request['task'])
    need(t and t['id'] in data['pending_confirmations'] and t['active_run'], 'HOLD')
    need(request['actor'] == 'prime' and request['observed'] == 'isolated', 'ISOLATION')
    need(t['lease'] == request['lease'] and expired(t, data['now_ms']), 'NOT_EXPIRED')
    key = store_evidence(ledger.root, data, {
        'outcome': 'CONFIRM_INTERRUPTED', 'task': t['id'], 'epoch': data['epoch'],
        'run': t['active_run'], 'attempt': t['confirm_attempt'], 'sha': t['tested'],
        'at_ms': data['now_ms'], 'observed': request['observed'],
    })
    t.update(active_run=None, lease=None, expires_ms=None, next='review the interrupted confirmation')
    t['confirm_interruption'] = t['confirm_interruption'] or key
    exhausted = t['confirm_attempt'] >= MAX_ATTEMPTS
    if exhausted or data['now_ms'] + LEASE > MAX_TICK:
        data['mode'] = 'QUARANTINED'
        t['blocked_reason'] = 'CONFIRM_ATTEMPTS' if exhausted else 'CLOCK_LIMIT'
        t['next'] = 'retain original evidence for manual reconciliation'
    return {'mode': data['mode'], 'interruption': key}


def reconcile(ledger, request, t):
    data = ledger.data
    need(request['actor'] == 'prime' and request['observed'] == 'isolated', 'ISOLATION')
    need(request['lease'] == t['lease'] and expired(t, data['now_ms']), 'NOT_EXPIRED')
    if t['state'] == 'RUNNING':
        key = store_evidence(ledger.root, data, {
            'outcome': 'INTERRUPTED', 'task': t['id'], 'attempt': t['attempt'],
            'generation': t['generation'], 'run': t['active_run'], 'sha': t['checkpoint'],
            'at_ms': data['now_ms'], 'observed': request['observed'], 'epoch': data['epoch'],
        })
        t['first_failure'] = t['first_failure'] or key
    if t['attempt'] >= MAX_ATTEMPTS:
        release(t, 'BLOCKED', 'inspect exhausted attempt budget', 'ATTEMPTS')
    elif data['now_ms'] + LEASE > MAX_TICK:
        release(t, 'BLOCKED', 'retain the final lease history', 'CLOCK_LIMIT')
    else:
        # A timed-out command cannot evade its backoff by expiring the lease.
        after = t['retry_after_ms']
        release(t, 'READY', 'obtain a new lease and checkpoint again')
        t['retry_after_ms'] = after
    # A terminal block also ends the generation. Keep history, not live pointers.
    t.update(checkpoint=None, target=None, tested=None, evidence=None)
    return {'state': t['state'], 'generation': t['generation']}


def checkpoint(ledger, request, t):
    need(t['state'] == 'CLAIMED', 'STATE')
    source, _ = read_candidate(ledger.data, t, request['sha'])
    verify_history(ledger.data['repo'], t['base'], (source['sha'],))
    key = store_evidence(ledger.root, ledger.data, source)
    t.update(state='CHECKPOINTED', checkpoint=source['sha'], last_checkpoint=source['sha'],
             target=key, next='verify the committed fixture', progress_ms=ledger.data['now_ms'])
    return {'state': t['state'], 'sha': source['sha'], 'target': key, 'tree': source['tree']}


def exact_input(ledger, task):
    source, fixture = read_candidate(ledger.data, task, task['checkpoint'])
    need(source == read_evidence(ledger.root, task['target']), 'SOURCE')
    return source, fixture


def validate_pass(ledger, t, request):
    need(request['sha'] == t['checkpoint'] == t['tested']
         and request['evidence'] == t['evidence'] and t['evidence'], 'MISMATCH')
    item = read_evidence(ledger.root, t['evidence'])
    expected = {
        'task': t['id'], 'generation': t['generation'], 'attempt': t['attempt'],
        'sha': t['checkpoint'], 'target': t['target'], 'policy': ledger.data['policy'],
        'outcome': 'PASS', 'command': COMMAND, 'owner': t['owner'], 'reviewer': t['reviewer'],
    }
    need(all(item.get(k) == v for k, v in expected.items()), 'MISMATCH')


def review(ledger, request, t):
    need(t['state'] == 'REVIEW', 'STATE')
    validate_pass(ledger, t, request)
    need(request['decision'] in ('approve', 'reject'), 'DECISION')
    need(request.get('ack') == t['first_failure'], 'ACK')
    exact_input(ledger, t)
    t.update(progress_ms=ledger.data['now_ms'], decision=request['decision'])
    if t['decision'] == 'approve':
        release(t, 'DONE', 'retain the approved source and evidence')
    else:
        release(t, 'BLOCKED', 'return to author with a separate correction', 'REJECTED')
    return {'state': t['state'], 'sha': t['tested'], 'evidence': t['evidence']}


def apply(ledger, request):
    data, op = ledger.data, request['op']
    now = data['now_ms']
    if data['mode'] == 'HOLD' and op == 'reconcile':
        return reconcile_confirmation(ledger, request)
    need(data['mode'] == 'ACTIVE', 'FROZEN')
    if op == 'plan':
        return plan(data, request)
    if op == 'seal':
        need(request['actor'] == 'prime', 'ACTOR')
        tasks = data['tasks'].values()
        need(any(t['state'] == 'DONE' for t in tasks)
             and not any(t['state'] == 'RUNNING' for t in tasks), 'STATE')
        deadline(now + LEASE)  # A transfer must allow at least one confirmation.
        data['mode'] = 'SEALED'
        return {'mode': 'SEALED'}
    t = data['tasks'].get(request['task'])
    need(t is not None, 'TASK')
    if op == 'claim':
        need(t['owner'] == request['actor'], 'ACTOR')
        need(eligible(data, t), 'CONFLICT')
        t.update(state='CLAIMED', lease=nonce(), expires_ms=deadline(now + LEASE), claimed_ms=now,
                 heartbeat_ms=now, progress_ms=now, generation=t['generation'] + 1,
                 next='checkpoint a direct child of the planned base')
        return {key: t[key] for key in ('lease', 'generation', 'expires_ms')}
    if op == 'reconcile':
        return reconcile(ledger, request, t)
    t = active(ledger, request, review=(op == 'review'))
    if op == 'heartbeat':
        until = deadline(min(now + LEASE, t['claimed_ms'] + MAX_LEASE))
        t.update(heartbeat_ms=now, expires_ms=until)
        return {'expires_ms': t['expires_ms'], 'heartbeat_ms': now}
    if op == 'progress':
        value = request['next']
        need(isinstance(value, str) and value.isprintable() and 0 < len(value.strip()) <= 160
             and len(value) <= 160, 'PROGRESS')
        t.update(next=value, progress_ms=now)
        return {'progress_ms': now}
    if op == 'checkpoint':
        return checkpoint(ledger, request, t)
    need(op == 'review', 'COMMAND')
    return review(ledger, request, t)
