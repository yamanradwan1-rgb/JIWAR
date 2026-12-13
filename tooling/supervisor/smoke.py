"""The only child test in protocol 1. No code from the synthetic repo."""
from pathlib import Path
import sys
from threading import Event

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Refusal, decode, fields


def test(raw):
    try:
        sample = decode(raw)
        fields(sample, ('quantity', 'unit_fils', 'total_fils'))
    except (ValueError, Refusal, RecursionError):
        return False
    if not all(type(n) is int for n in sample.values()):
        return False
    q, unit, total = sample['quantity'], sample['unit_fils'], sample['total_fils']
    return 1 <= q <= 9 and 1 <= unit <= 9999 and q * unit == total


if __name__ == '__main__':
    if sys.argv[1:] == ['--delay']:
        # Isolated timeout probe only; the parent is required to reap us.
        Event().wait(2)
        raise SystemExit(3)
    passed = test(sys.stdin.buffer.read(4097))
    print('PASS' if passed else 'FAIL')
    raise SystemExit(0 if passed else 1)
