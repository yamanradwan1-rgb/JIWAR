"""Author regression suite: python3 -I -B test_supervisor.py /private/new-run"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
import sqlite3
import subprocess
import sys
import threading
import time
import unittest

CLI = Path(__file__).resolve().with_name('cli.py')
PYTHON = [sys.executable, '-I', '-B', str(CLI)]
A, B, P = 'worker-1', 'worker-2', 'prime'
SAMPLE = {'quantity': 2, 'unit_fils': 125, 'total_fils': 250}


def hashes(root):
    return {str(p.relative_to(root)): sha256(p.read_bytes()).hexdigest()
            for p in root.rglob('*') if p.is_file()}


RecoveryEdges = runpy.run_path(str(CLI.with_name('recovery_edges.py')))['RecoveryEdges']


class Trial(RecoveryEdges, unittest.TestCase):
    def setUp(self):
        self.root = RUN / self._testMethodName
        self.root.mkdir()
        self.state = self.root / 'state'
        self.repo = self.root / 'repo'
        self.repo.mkdir()
        self.lock = threading.Lock()
        self.seq = 0
        self.git('init', '-q', '-b', 'main')
        (self.repo / 'start').write_text('artificial rehearsal\n')
        self.git('add', 'start')
        self.git('commit', '-qm', 'start')
        self.base = self.git('rev-parse', 'main')
        self.epoch = self.call(dict(op='init', repo=str(self.repo), clock='manual'))['epoch']
        self.sha = self.candidate('fixture/a.json', SAMPLE)

    def git(self, *args):
        env = {'PATH': os.environ['PATH'], 'HOME': str(self.root),
               'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': os.devnull,
               'GIT_AUTHOR_DATE': '2000-01-01T00:00:00Z',
               'GIT_COMMITTER_DATE': '2000-01-01T00:00:00Z'}
        return subprocess.check_output(
            ['git', '-C', str(self.repo), '-c', 'user.name=Fixture',
             '-c', 'user.email=' + 'fixture' + '@' + 'example.invalid',
             '-c', 'core.hooksPath=' + os.devnull, *args], env=env).decode().strip()

    def candidate(self, name, sample, extra=None):
        self.git('switch', '-q', '--detach', self.base)
        path = self.repo / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(json.dumps(sample))
        self.git('add', name)
        if extra:
            (self.repo / extra).write_text('unexpected')
            self.git('add', extra)
        self.git('commit', '-qm', 'candidate')
        return self.git('rev-parse', 'HEAD')

    def req(self, op, actor=P, **fields):
        self.seq += 1
        return dict(op=op, actor=actor, request=f'r{self.seq}', epoch=self.epoch, **fields)

    def invoke(self, request, *, state=None, fault=None):
        command = [*PYTHON, str(state or self.state)]
        if fault:
            command.extend(['--fault', fault])
        raw = request if type(request) is str else json.dumps(request)
        start = time.monotonic_ns()
        proc = subprocess.run(command, input=raw, text=True, capture_output=True,
                              cwd=self.root, timeout=40)
        record = dict(command=command, request=raw, exit=proc.returncode, output=proc.stdout,
                      stderr=proc.stderr, elapsed_ns=time.monotonic_ns() - start)
        with self.lock, (self.root / 'trace.jsonl').open('a') as out:
            out.write(json.dumps(record, sort_keys=True) + '\n')
        self.assertEqual(proc.stderr, '', record)
        return proc.returncode, json.loads(proc.stdout) if proc.stdout else None

    def call(self, request, *, error=None, **opts):
        rc, answer = self.invoke(request, **opts)
        if error:
            self.assertNotEqual(rc, 0, answer)
            self.assertIs(answer['ok'], False)
            self.assertEqual(answer['error'], error)
        else:
            self.assertEqual(rc, 0, (request, answer))
            self.assertIs(answer['ok'], True)
        return answer

    def info(self, **args):
        return self.call({'op': 'status', **args})

    def spec(self, name='A', owner=A, reviewer=B, deps=(), paths=None):
        return dict(id=name, owner=owner, reviewer=reviewer, deps=list(deps), base=self.base,
                    paths=paths or ['fixture/' + name.lower() + '.json'])

    def plan(self, *tasks):
        self.call(self.req('plan', tasks=list(tasks) or [self.spec()]))

    def claim(self, task='A', **opts):
        result = self.call(self.req('claim', A, task=task, **opts))
        return dict(task=task, lease=result['lease'])

    def stage(self, sha=None):
        claim = self.claim()
        keys = dict(**claim, sha=sha or self.sha)
        self.call(self.req('checkpoint', A, **keys))
        return keys

    def approval(self):
        self.plan()
        keys = self.stage()
        result = self.call(self.req('verify', A, **keys))
        self.assertEqual(result['outcome'], 'PASS')
        review = dict(**keys, evidence=result['evidence'], decision='approve')
        self.call(self.req('review', B, **review))
        return review

    def test_contract_and_read_only(self):
        initial = hashes(self.state)
        self.call('{"op":"history","op":"status"}', error='DUPLICATE_KEY')
        self.call({'op': 'status', 'unrequested': True}, error='INVALID')
        self.call({'op': 'status', 'now_ms': False}, error='CLOCK')
        self.call({'op': 'shell'}, error='COMMAND')
        self.assertEqual(self.info()['events'], 1)
        self.assertEqual(initial, hashes(self.state))
        for value in ('../a.json', 'fixture//a.json', 'fixture/./a.json',
                      'fixture/../a.json', '/fixture/a.json', 'fixture/a\\a.json'):
            self.call(self.req('plan', tasks=[self.spec(paths=[value])]), error='PATH')
        self.call(self.req('plan', tasks=[self.spec(reviewer=A)]), error='REVIEWER')
        self.call(self.req('plan', tasks=[self.spec('A', deps=['B']), self.spec('B', deps=['A'])]),
                  error='DEPENDENCY')
        self.assertEqual(self.info()['tasks'], {})

    def test_dependency_and_review(self):
        self.plan(self.spec(), self.spec('B', B, P, ['A']))
        self.call(self.req('claim', B, task='B'), error='CONFLICT')
        target = self.stage()
        # Altering the live file cannot change the committed arithmetic.
        (self.repo / 'fixture/a.json').write_text('{}')
        result = self.call(self.req('verify', A, **target))
        self.assertEqual(result['outcome'], 'PASS')
        approved = dict(**target, evidence=result['evidence'], decision='approve')
        self.call(self.req('review', A, **approved), error='ACTOR')
        self.call(self.req('review', B, **{**approved, 'evidence': '0' * 64}), error='MISMATCH')
        self.call(self.req('review', B, **{**approved, 'sha': self.base}), error='MISMATCH')
        once = self.req('review', B, **approved)
        self.assertEqual(self.call(once), self.call(once))
        self.assertEqual(self.info()['ready'], ['B'])
        self.call(self.req('review', B, **approved), error='STALE_LEASE')
        self.call(self.req('claim', B, task='B'))
        self.assertEqual(self.info()['tasks']['A']['state'], 'DONE')

    def test_collision_and_replay(self):
        self.plan(self.spec(paths=['fixture/a.json', 'fixture/shared']),
                  self.spec('B', B, P, paths=['fixture/shared/b.json']), self.spec('C'))
        first = self.req('claim', A, task='A')
        barrier = threading.Barrier(3)

        def compete(request):
            barrier.wait(timeout=10)
            return self.invoke(request)

        contenders = [first, self.req('claim', B, task='B'), self.req('claim', A, task='A')]
        with ThreadPoolExecutor(3) as threads:
            results = list(threads.map(compete, contenders))
        self.assertEqual([rc for rc, _ in results].count(0), 1, results)
        index = next(i for i, pair in enumerate(results) if pair[0] == 0)
        self.assertEqual(self.call(contenders[index]), results[index][1])
        self.call(dict(contenders[index], task='C'), error='REQUEST_CONFLICT')
        self.assertEqual(self.info()['events'], 3)
        self.assertEqual(sum(e['op'] == 'claim'
                             for e in self.call({'op': 'history'})['events']), 1)

    def test_candidate_scope_and_base(self):
        self.plan()
        keys = self.claim()
        rogue = self.candidate('fixture/a.json', SAMPLE, 'extra')
        self.call(self.req('checkpoint', A, sha=rogue, **keys), error='SCOPE')
        self.call(self.req('checkpoint', A, sha=self.base, **keys), error='PARENT')
        self.call(self.req('checkpoint', A, sha=self.sha, **keys))
        self.git('update-ref', 'refs/heads/main', self.sha, self.base)
        self.call(self.req('verify', A, sha=self.sha, **keys), error='BASE')
        self.call({'op': 'status'}, error='BASE')

    def missing_base(self, name, *, damaged=False):
        # Move one loose object in this test's own disposable repo, never live Git.
        self.approval()
        self.plan(self.spec('B', B, P, ['A']))
        self.assertEqual(self.info()['ready'], ['B'])
        obj = self.git('rev-parse', name)
        path = self.repo / '.git' / 'objects' / obj[:2] / obj[2:]
        self.assertTrue(path.is_file() and not path.is_symlink()
                        and path.resolve().is_relative_to(self.root))
        saved = self.root / 'original-object'
        path.rename(saved)
        if damaged:
            path.write_bytes(b'damaged synthetic object')
        self.assertEqual(self.git('rev-parse', 'main'), self.base)
        before = hashes(self.state)
        self.call({'op': 'status'}, error='SOURCE')
        claim = self.req('claim', B, task='B')
        self.call(claim, error='SOURCE')
        self.assertEqual(hashes(self.state), before)
        if damaged:
            path.rename(self.root / 'damaged-object')
        saved.rename(path)
        self.assertEqual(self.info()['ready'], ['B'])
        self.assertEqual(self.call(claim)['generation'], 1)

    def test_missing_base_commit(self):
        self.missing_base('main')

    def test_missing_base_tree(self):
        self.missing_base('main^{tree}')

    def test_missing_unchanged_blob(self):
        self.missing_base('main:start')

    def test_damaged_unchanged_blob(self):
        self.missing_base('main:start', damaged=True)

    def test_expiration_and_late_result(self):
        self.plan(self.spec(), self.spec('B'))
        target = self.stage()
        lease = {k: target[k] for k in ('task', 'lease')}
        self.call(self.req('progress', A, **lease, next='check', now_ms=700))
        self.call(self.req('heartbeat', A, **lease, now_ms=1000))
        t = self.info()['tasks']['A']
        self.assertEqual((t['heartbeat_ms'], t['progress_ms'], t['expires_ms']), (1000, 700, 61000))
        self.call(self.req('heartbeat', A, **lease, now_ms=999), error='CLOCK')
        self.call(self.req('verify', A, **target, now_ms=61000), error='EXPIRED')
        self.call(self.req('claim', A, task='B', now_ms=61000), error='CONFLICT')
        self.call(self.req('reconcile', **lease, observed='unknown', now_ms=61000), error='ISOLATION')
        self.call(self.req('reconcile', **lease, observed='isolated', now_ms=61000))
        self.assertEqual(self.info()['tasks']['A']['last_checkpoint'], self.sha)
        self.assertNotEqual(self.claim()['lease'], lease['lease'])
        self.call(self.req('verify', A, **target), error='STALE_LEASE')
        self.assertEqual(self.info()['tasks']['A']['generation'], 2)

    def test_failed_check(self):
        bad = self.candidate('fixture/a.json', dict(SAMPLE, total_fils=249))
        self.plan()
        keys = self.stage(bad)
        recorded = self.call(self.req('verify', A, **keys))
        self.assertEqual((recorded['state'], recorded['outcome']), ('BLOCKED', 'FAIL'))
        self.assertEqual(self.info()['tasks']['A']['first_failure'], recorded['evidence'])
        self.call(self.req('verify', A, **keys), error='STALE_LEASE')

    def test_bounded_timeout(self):
        self.plan()
        keys = self.stage()
        due, first = 0, None
        for attempt in (1, 2, 3):
            q = self.req('verify', A, **keys, now_ms=due)
            result = self.call(q, fault='timeout')
            self.assertEqual(self.call(q), result)
            self.assertEqual((result['attempt'], result['outcome']), (attempt, 'TIMEOUT'))
            first = first or result['evidence']
            self.assertEqual(self.info()['tasks']['A']['first_failure'], first)
            if attempt < 3:
                self.assertEqual(result['state'], 'RETRY')
                due = result['retry_after_ms']
                self.call(self.req('verify', A, **keys, now_ms=due - 1), error='BACKOFF')
        self.assertEqual(result['state'], 'BLOCKED')
        self.assertIsNone(result['retry_after_ms'])

    def test_ack_first_failure(self):
        self.plan()
        keys = self.stage()
        fail = self.call(self.req('verify', A, **keys), fault='timeout')
        result = self.call(self.req('verify', A, **keys, now_ms=fail['retry_after_ms']))
        verdict = dict(**keys, evidence=result['evidence'], decision='approve')
        self.call(self.req('review', B, **verdict), error='ACK')
        self.call(self.req('review', B, **verdict, ack=fail['evidence']))
        self.assertEqual(self.info()['tasks']['A']['first_failure'], fail['evidence'])

    def test_interruptions(self):
        self.plan()
        q = self.req('claim', A, task='A')
        self.assertEqual(self.invoke(q, fault='before-commit'), (81, None))
        self.assertEqual(self.invoke(q, fault='after-commit'), (82, None))
        lease = self.call(q)['lease']
        self.assertEqual(self.info()['events'], 3)
        target = dict(task='A', lease=lease, sha=self.sha)
        self.call(self.req('checkpoint', A, **target))
        interrupted = self.req('verify', A, **target)
        self.assertEqual(self.invoke(interrupted, fault='runner-exit'), (83, None))
        self.assertEqual(self.info()['tasks']['A']['state'], 'RUNNING')
        self.call(interrupted, error='IN_FLIGHT')
        self.call(self.req('reconcile', task='A', lease=lease, observed='isolated', now_ms=60000))
        self.assertTrue(self.info()['tasks']['A']['first_failure'])
        self.assertEqual(self.info()['ready'], ['A'])

    def test_transfer(self):
        reviewed = self.approval()
        self.plan(self.spec('B', deps=['A']))
        old = self.claim('B')
        old_q = self.req('heartbeat', A, **old)
        sealed = self.call(self.req('seal'))
        source = self.state
        transfer = dict(op='restore', source=str(source), expected_head=sealed['head'])
        self.call(dict(transfer, expected_head='0' * 64), state=self.root / 'wrong', error='DIVERGED')
        self.state = self.root / 'new'
        r = self.call(transfer)
        self.assertNotEqual(self.epoch, r['epoch'])
        self.epoch = r['epoch']
        self.call(transfer, state=self.root / 'duplicate', error='EXISTS')
        self.call(old_q, error='STALE_EPOCH')
        self.call(self.req('claim', A, task='B'), error='FROZEN')
        confirm = dict(task='A', sha=self.sha, evidence=reviewed['evidence'])
        self.call(self.req('confirm', A, **confirm), error='ACTOR')
        self.call(self.req('confirm', B, **confirm))
        t = self.info()['tasks']['B']
        self.assertTrue(t['expired'])
        self.call(self.req('reconcile', **old, observed='isolated'), error='NOT_EXPIRED')
        self.call(self.req('reconcile', task='B', lease=t['lease'], observed='isolated'))
        self.assertNotEqual(self.claim('B')['lease'], old['lease'])

    def test_evidence_mismatch(self):
        reviewed = self.approval()
        path = self.state / 'evidence' / (reviewed['evidence'] + '.json')
        path.write_bytes(path.read_bytes() + b' ')
        self.call({'op': 'status'}, error='INTEGRITY')
        self.call(self.req('seal'), error='INTEGRITY')

    def test_ledger_tamper(self):
        self.approval()
        db = sqlite3.connect(self.state / 'ledger.sqlite')
        db.execute("UPDATE events SET digest=? WHERE seq=2", ('9' * 64,))
        db.commit()
        db.close()
        self.call({'op': 'status'}, error='INTEGRITY')

    def test_existing_directory_and_symlink(self):
        req = dict(op='init', repo=str(self.repo), clock='manual')
        self.call(req, state=self.state, error='EXISTS')
        self.call(req, state=self.repo / 'unsafe', error='PATH')
        alias = self.root / 'alias'
        alias.symlink_to(self.state)
        self.call({'op': 'status'}, state=alias, error='PATH')
        self.assertEqual(self.info()['events'], 1)

    def test_hard_lease_cap(self):
        self.plan()
        lease = self.claim()
        for at in (50000, 100000, 150000, 200000, 250000, 299999):
            received = self.call(self.req('heartbeat', A, **lease, now_ms=at))
            self.assertEqual(received['expires_ms'], min(300000, at + 60000))
        self.call(self.req('heartbeat', A, **lease, now_ms=300000), error='EXPIRED')

    def test_negative_review(self):
        self.plan()
        keys = self.stage()
        verified = self.call(self.req('verify', A, **keys))
        review = dict(**keys, evidence=verified['evidence'], decision='reject')
        self.call(self.req('review', B, **review))
        self.assertEqual(self.info()['tasks']['A']['blocked_reason'], 'REJECTED')
        self.call(self.req('seal'), error='STATE')

    def test_backup_corruption(self):
        proof = self.approval()
        sealed = self.call(self.req('seal'))
        path = self.state / 'backup' / 'evidence' / (proof['evidence'] + '.json')
        path.write_bytes(b'{}')
        transfer = dict(op='restore', source=str(self.state), expected_head=sealed['head'])
        self.call(transfer, state=self.root / 'new', error='INTEGRITY')
        self.assertFalse((self.root / 'new').exists())
        self.assertFalse((self.state / 'transferred').exists())
        self.assertEqual(self.info()['mode'], 'SEALED')

    def test_bool_and_duplicate_key_are_not_integers(self):
        bad = self.candidate('fixture/a.json', dict(quantity=True, unit_fils=250, total_fils=250))
        self.plan()
        target = self.stage(bad)
        self.assertEqual(self.call(self.req('verify', A, **target))['outcome'], 'FAIL')
        self.call('{"op":"status","now_ms":0,"now_ms":1}', error='DUPLICATE_KEY')

    def test_missing_approved_git_object(self):
        self.approval()
        self.plan(self.spec('B', deps=['A']))
        self.assertEqual(self.info()['ready'], ['B'])
        original = self.root / 'saved-repo'
        self.repo.rename(original)
        self.repo.mkdir()
        self.git('init', '-q', '-b', 'main')
        (self.repo / 'start').write_text('artificial rehearsal\n')
        self.git('add', 'start')
        self.git('commit', '-qm', 'start')
        self.assertEqual(self.git('rev-parse', 'main'), self.base)
        self.assertEqual(self.git('rev-list', '--all'), self.base)
        self.call({'op': 'status'}, error='MISSING_CHECKPOINT')
        self.call(self.req('claim', A, task='B'), error='MISSING_CHECKPOINT')
        self.repo.rename(self.root / 'base-only')
        original.rename(self.repo)
        self.assertEqual(self.info()['ready'], ['B'])
        self.claim('B')

    def confirmation_fixture(self):
        proof = self.approval()
        sealed = self.call(self.req('seal'))
        source, self.state = self.state, self.root / 'recovered'
        transfer = dict(op='restore', source=str(source), expected_head=sealed['head'])
        self.epoch = self.call(transfer)['epoch']
        return dict(task='A', sha=self.sha, evidence=proof['evidence'])

    def interrupt_confirmation(self, proof, attempt):
        confirm = self.req('confirm', B, **proof)
        self.assertEqual(self.invoke(confirm, fault='confirm-exit'), (84, None))
        self.call(confirm, error='IN_FLIGHT')
        task = self.info()['tasks']['A']
        self.assertEqual((task['confirm_attempt'], task['state']), (attempt, 'DONE'))
        self.assertEqual(task['evidence'], proof['evidence'])
        fence = dict(task='A', lease=task['lease'], observed='isolated')
        self.call(self.req('reconcile', **fence, now_ms=task['expires_ms'] - 1),
                  error='NOT_EXPIRED')
        self.call(self.req('reconcile', **fence, now_ms=task['expires_ms']))
        self.assertTrue(self.info()['tasks']['A']['confirm_interruption'])

    def test_interrupted_confirm_and_resume(self):
        proof = self.confirmation_fixture()
        self.interrupt_confirmation(proof, 1)
        self.assertEqual(self.info()['mode'], 'HOLD')
        self.call(self.req('confirm', A, **proof), error='ACTOR')
        result = self.call(self.req('confirm', B, **proof))
        self.assertEqual((result['outcome'], result['mode']), ('PASS', 'ACTIVE'))
        self.assertEqual(self.info()['tasks']['A']['confirm_attempt'], 2)

    def test_confirm_exhaustion(self):
        proof = self.confirmation_fixture()
        for n in (1, 2, 3):
            self.interrupt_confirmation(proof, n)
        snapshot = self.info()
        self.assertEqual(snapshot['mode'], 'QUARANTINED')
        self.assertEqual(snapshot['tasks']['A']['blocked_reason'], 'CONFIRM_ATTEMPTS')
        self.call(self.req('confirm', B, **proof), error='HOLD')
        self.call(self.req('plan', tasks=[self.spec('B')]), error='FROZEN')

    def test_global_attempt_budget(self):
        self.plan()
        for index in (1, 2, 3):
            keys = self.stage()
            if index < 3:
                self.assertEqual(self.invoke(self.req('verify', A, **keys),
                                             fault='runner-exit'), (83, None))
                self.call(self.req('reconcile', task='A', lease=keys['lease'],
                                   observed='isolated', now_ms=60000 * index))
            else:
                result = self.call(self.req('verify', A, **keys), fault='timeout')
                self.assertEqual((result['attempt'], result['state']), (3, 'BLOCKED'))
            task = self.info()['tasks']['A']
            self.assertEqual((task['attempt'], task['last_checkpoint']), (index, self.sha))
            self.assertTrue(task['first_failure'])

    def test_system_clock_does_not_accept_faults(self):
        self.state = self.root / 'system'
        self.epoch = self.call(dict(op='init', repo=str(self.repo), clock='system'))['epoch']
        self.plan()
        self.call(self.req('claim', A, task='A', now_ms=50), error='CLOCK')
        self.call(self.req('claim', A, task='A'), fault='before-commit', error='FAULT')
        self.assertEqual(self.info()['ready'], ['A'])


if __name__ == '__main__':
    os.umask(0o077)
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    RUN = Path(sys.argv.pop())
    if (not RUN.is_absolute() or RUN != RUN.resolve() or not RUN.parent.is_dir()
            or any((p / '.git').is_file() or (p / '.git/HEAD').exists() for p in RUN.parents)):
        raise SystemExit('Provide a fresh absolute private output path outside Git.')
    RUN.mkdir()
    unittest.main(verbosity=2)
