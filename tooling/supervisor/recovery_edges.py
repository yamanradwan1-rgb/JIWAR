"""Extra author regressions from the independent recovery review. No direct CLI."""
from hashlib import sha256

A, B, P = 'worker-1', 'worker-2', 'prime'
END = (1 << 53) - 1


class RecoveryEdges:
    def exhausted(self, interrupted):
        self.plan()
        receipts = []
        for attempt in range(1, 4):
            keys = self.stage()
            request = self.req('verify', A, **keys)
            if interrupted:
                self.assertEqual(self.invoke(request, fault='runner-exit'), (83, None))
            else:
                result = self.call(request)
                self.assertEqual(result['outcome'], 'PASS')
                receipts.append((request, result))
            self.call(self.req('reconcile', task='A', lease=keys['lease'], observed='isolated',
                               now_ms=attempt * 60_000))
            task = self.info()['tasks']['A']
            self.assertEqual(task['last_checkpoint'], self.sha)
            self.assertEqual(task['state'], 'READY' if attempt < 3 else 'BLOCKED')
            for key in ('lease', 'active_run', 'checkpoint', 'target', 'tested', 'evidence'):
                self.assertIsNone(task[key], key)
        self.assertEqual(task['blocked_reason'], 'ATTEMPTS')
        self.call(self.req('claim', A, task='A'), error='CONFLICT')
        count = self.info()['events']
        for q, result in receipts:
            self.assertEqual(self.call(q), result)
            key = result['evidence']
            raw = (self.state / 'evidence' / (key + '.json')).read_bytes()
            self.assertEqual(sha256(raw).hexdigest(), key)
        if interrupted:
            self.assertTrue(task['first_failure'])
        self.assertEqual(count, self.info()['events'])

    def test_exhausted_pass_is_history_only(self):
        self.exhausted(False)

    def test_exhausted_interrupt_is_history_only(self):
        self.exhausted(True)

    def test_exhausted_manual_claim(self):
        self.plan()
        self.call(self.req('claim', A, task='A', now_ms=END), error='CLOCK')
        self.assertEqual(self.info()['ready'], ['A'])

    def test_manual_last_renewal(self):
        self.plan()
        keys = self.claim(now_ms=END - 60_000)
        self.call(self.req('heartbeat', A, **keys, now_ms=END - 59_999), error='CLOCK')
        self.assertEqual(self.info()['tasks']['A']['expires_ms'], END)
        self.call(self.req('reconcile', **keys, observed='isolated', now_ms=END))
        end = self.info()
        self.assertIsNone(end['tasks']['A']['lease'])
        self.assertEqual(end['tasks']['A']['blocked_reason'], 'CLOCK_LIMIT')
        self.assertEqual(end['ready'], [])

    def test_manual_last_timeout(self):
        self.plan()
        keys = dict(self.claim(now_ms=END - 60_000), sha=self.sha)
        self.call(self.req('checkpoint', A, **keys))
        result = self.call(self.req('verify', A, **keys, now_ms=END - 1), fault='timeout')
        task = self.info()['tasks']['A']
        self.assertEqual(result['outcome'], 'TIMEOUT')
        self.assertEqual((task['state'], task['blocked_reason']), ('BLOCKED', 'CLOCK_LIMIT'))
        self.assertEqual(task['first_failure'], result['evidence'])
        self.assertIsNone(task['retry_after_ms'])

    def test_manual_timeout_unreachable_before_lease_end(self):
        self.plan()
        keys = dict(self.claim(now_ms=END - 60_700), sha=self.sha)
        self.call(self.req('checkpoint', A, **keys))
        result = self.call(self.req('verify', A, **keys, now_ms=END - 900), fault='timeout')
        self.assertEqual(result['state'], 'BLOCKED')
        self.assertIsNone(result['retry_after_ms'])
        self.assertEqual(self.info()['tasks']['A']['blocked_reason'], 'CLOCK_LIMIT')

    def test_manual_last_interrupted_confirmation(self):
        proof = self.confirmation_fixture()
        q = self.req('confirm', B, **proof, now_ms=END - 60_000)
        self.assertEqual(self.invoke(q, fault='confirm-exit'), (84, None))
        task = self.info()['tasks']['A']
        self.call(self.req('reconcile', task='A', lease=task['lease'], observed='isolated',
                           now_ms=END))
        end = self.info()
        self.assertEqual(end['mode'], 'QUARANTINED')
        self.assertEqual(end['tasks']['A']['blocked_reason'], 'CLOCK_LIMIT')
        self.assertTrue(end['tasks']['A']['confirm_interruption'])

    def test_manual_last_confirmation(self):
        proof = self.confirmation_fixture()
        self.call(self.req('confirm', B, **proof, now_ms=END), error='CLOCK')
        self.assertEqual(self.info()['tasks']['A']['confirm_attempt'], 0)
        result = self.call(self.req('confirm', B, **proof, now_ms=END - 60_000))
        self.assertEqual(result['mode'], 'ACTIVE')

    def test_manual_last_seal(self):
        self.approval()
        self.call(self.req('seal', now_ms=END - 59_999), error='CLOCK')
        self.assertEqual(self.info()['mode'], 'ACTIVE')
        self.assertFalse((self.state / 'backup').exists())

    def approved_pair(self, reviewer, path):
        self.plan(self.spec(paths=['fixture/a.json', 'fixture/shared']),
                  self.spec('B', P, reviewer, paths=['fixture/b.json', path]))
        other = self.candidate('fixture/b.json', dict(quantity=2, unit_fils=3, total_fils=6))
        proofs = []
        for key, actor, checker, sha in [('A', A, B, self.sha), ('B', P, reviewer, other)]:
            grant = self.call(self.req('claim', actor, task=key))
            keys = dict(task=key, lease=grant['lease'], sha=sha)
            self.call(self.req('checkpoint', actor, **keys))
            evidence = self.call(self.req('verify', actor, **keys))['evidence']
            self.call(self.req('review', checker, **keys, evidence=evidence, decision='approve'))
            proofs.append(dict(task=key, sha=sha, evidence=evidence))
        sealed = self.call(self.req('seal'))
        source, self.state = self.state, self.root / 'destination'
        transfer = dict(op='restore', source=str(source), expected_head=sealed['head'])
        self.epoch = self.call(transfer)['epoch']
        return proofs

    def confirmation_pair(self, reviewer, path, *, conflict):
        first, second = self.approved_pair(reviewer, path)
        stop = self.req('confirm', B, **first)
        self.assertEqual(self.invoke(stop, fault='confirm-exit'), (84, None))
        previous = self.info()
        if conflict:
            self.call(self.req('confirm', reviewer, **second), error='CONFLICT')
            self.call(self.req('confirm', reviewer, **second, now_ms=60_000), error='CONFLICT')
            self.assertEqual(self.info(), previous)
        else:
            self.assertEqual(self.call(self.req('confirm', reviewer, **second))['mode'], 'HOLD')
        t = previous['tasks']['A']
        self.call(self.req('reconcile', task='A', lease=t['lease'], observed='isolated',
                           now_ms=t['expires_ms']))
        if conflict:
            self.assertEqual(self.call(self.req('confirm', reviewer, **second))['mode'], 'HOLD')
        self.assertEqual(self.call(self.req('confirm', B, **first))['mode'], 'ACTIVE')

    def test_confirmation_same_reviewer(self):
        self.confirmation_pair(B, 'fixture/other', conflict=True)

    def test_confirmation_same_paths(self):
        self.confirmation_pair(A, 'fixture/shared', conflict=True)

    def test_confirmation_nested_paths(self):
        self.confirmation_pair(A, 'fixture/shared/nested', conflict=True)

    def test_confirmation_disjoint(self):
        self.confirmation_pair(A, 'fixture/other', conflict=False)
