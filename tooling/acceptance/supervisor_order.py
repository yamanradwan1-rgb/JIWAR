"""Ordered W02 author check; complements, never replaces, the external CLI races.

python3 -I -B tooling/acceptance/supervisor_order.py /private/new-run
Each case creates a new synthetic repository. Only use with reviewed supervisor bytes.
"""
from pathlib import Path
import os
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'supervisor'))
import test_supervisor as fixture
from common import Refusal, absolute, outside_git
from ledger import opened
from runner import finish, reserve, smoke


class Order(unittest.TestCase):
    """Hold a genuine completed result outside the transaction until an exact tick."""

    def setUp(self):
        fixture.RUN = ROOT / self._testMethodName
        fixture.RUN.mkdir()
        self.t = fixture.Trial()
        self.t.setUp()
        self.t.plan(self.t.spec(), self.t.spec('B', fixture.B, fixture.P))
        self.target = self.t.stage()
        self.request = self.t.req('verify', fixture.A, **self.target)

    def history(self):
        return self.t.call(dict(op='history'))['events']

    def reissue(self, tick):
        t = self.t
        before = self.history()
        q = t.req('reconcile', task='A', lease=self.target['lease'], observed='isolated')
        once = t.call(q)
        self.assertEqual(t.call(q), once)
        ticket = t.call(t.req('claim', fixture.A, task='A'))
        self.assertEqual(ticket['generation'], 2)
        self.assertNotEqual(ticket['lease'], self.target['lease'])
        self.suffix(before, [('reconcile', 'A', tick), ('claim', 'A', tick)])
        state = t.info()['tasks']['A']
        self.assertEqual(state['state'], 'CLAIMED')
        self.assertTrue(state['first_failure'])
        self.assertEqual(state['last_checkpoint'], self.target['sha'])
        for field in ('active_run', 'checkpoint', 'target', 'tested', 'evidence'):
            self.assertIsNone(state[field], field)

    def suffix(self, prefix, expected):
        events = self.history()
        self.assertEqual(events[:len(prefix)], prefix)
        delta = events[len(prefix):]
        self.assertEqual([(e['op'], e['task'], e['at_ms']) for e in delta], expected)
        self.assertEqual([e['seq'] for e in delta], list(range(len(prefix)+1, len(events)+1)))

    def publish_result(self, trial):
        # Same admission transaction as runner.execute, without sleeping on the scheduler.
        with opened(self.t.state, write=True) as ledger:
            receipt = finish(ledger, self.request, trial)
            ledger.record('verify', self.request, receipt)
        return receipt

    def ordered(self, tick, delayed=False, *, stale=False):
        t = self.t
        before = self.history()
        with opened(t.state, write=True) as ledger:
            self.assertIsNone(ledger.replay(self.request))
            trial, raw = reserve(ledger, self.request)
        self.assertEqual(t.info()['tasks']['A']['state'], 'RUNNING')
        trial.update(smoke(t.state, raw, delayed))
        self.assertEqual(trial['outcome'], 'TIMEOUT' if delayed else 'PASS')
        self.assertEqual(trial['limit_ms'], 750 if delayed else 30_000)
        # Independent CLI call advances the durable manual clock. No writer is held.
        t.call(t.req('claim', fixture.B, task='B', now_ms=tick))
        self.suffix(before, [('verify:start', 'A', 0), ('claim', 'B', tick)])
        start = self.history()
        if tick < 60_000:
            receipt = self.publish_result(trial)
            self.assertEqual(receipt['state'], 'RETRY' if delayed else 'REVIEW')
            self.assertEqual(receipt['outcome'], trial['outcome'])
            self.assertEqual(t.call(self.request), dict(ok=True, **receipt))
            self.suffix(start, [('verify', 'A', tick)])
            self.assertEqual(t.info()['tasks']['A']['evidence'], receipt['evidence'])
            return

        held = t.info()['tasks']['A']
        self.assertEqual(held['state'], 'RUNNING')
        self.assertTrue(held['expired'])
        self.assertIsNone(held['evidence'])
        if stale:
            # The child has already exited; only the old result remains, held here.
            self.reissue(tick)
        snapshot = fixture.hashes(t.state)
        with self.assertRaises(Refusal) as denied:
            self.publish_result(trial)
        self.assertEqual(str(denied.exception), 'STALE_RUN' if stale else 'EXPIRED')
        t.call(self.request, error='IN_FLIGHT')
        self.assertEqual(fixture.hashes(t.state), snapshot)
        if not stale:
            self.assertEqual(t.info()['tasks']['A'], held)
            self.assertEqual(self.history(), start)
            self.reissue(tick)

    def test_pass_before(self):
        self.ordered(59_999)

    def test_pass_at(self):
        self.ordered(60_000)

    def test_pass_after(self):
        self.ordered(60_001)

    def test_timeout_before(self):
        self.ordered(59_999, True)

    def test_timeout_at(self):
        self.ordered(60_000, True)

    def test_timeout_after(self):
        self.ordered(60_001, True)

    def test_old_result_after_renewed_ownership(self):
        self.ordered(60_001, stale=True)


if __name__ == '__main__':
    os.umask(0o077)
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    ROOT = absolute(sys.argv.pop())
    outside_git(ROOT)
    ROOT.mkdir()
    unittest.main(verbosity=2)
