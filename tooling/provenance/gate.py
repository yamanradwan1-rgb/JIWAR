"""W03-G: verify a supervised local build, without executing any result file.

python3 -I -B tooling/provenance/gate.py /absolute/result /absolute/private-pin
The pin comes from a separate trusted operator. It cannot attest to its own
freshness, authenticate anyone or authorize publication. No network or writes.
"""
import json
from pathlib import Path
import re
import runpy
import sys


# Load only the other file in the operator-reviewed gate export. Isolated Python
# does not add the script directory, a caller directory or PYTHONPATH.
FILES = runpy.run_path(str(Path(__file__).resolve().with_name("artifacts.py")))
Refused = FILES["Refused"]
require = FILES["require"]
REVISION = "f3ab5182dfe1de64e681cf0b9f6ae8843041031f"
BUILD = {
    "artifact": FILES["ARTIFACT"],
    "checks": ["source", "lock", "offline-install", "typecheck", "lint", "build",
               "discovery", "artifact", "source-recheck"],
    "deploy": False,
    "e2e": "NOT_RUN",
    "files": 112,
    "inventory": FILES["INVENTORY"],
    "lock": "0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63",
    "outcome": "BUILT_ONLY",
    "profile": "w03-demo-build-v1",
    "revision": REVISION,
    "tests": 270,
    "tree": "831d523a7bedcbccfb5744bbf66c946ec3cb8d09",
    "v": 1,
}


def canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")


def read_pin(raw):
    try:
        data = json.loads(raw.decode("ascii"))
    except (ValueError, RecursionError):
        raise Refused("PIN") from None
    require(type(data) is dict, "PIN")
    generation = data.get("generation")
    require(type(generation) is int and 1 <= generation <= 2**53 - 1, "PIN")
    expected = dict(author="prime", reviewer="worker-1", current=REVISION,
                    decision="REVIEWED_BUILD_ONLY", v=1, generation=generation)
    for field, size in (("receipt", 64), ("run", 32), ("runner", 64)):
        value = data.get(field)
        require(type(value) is str and len(value) == size and re.fullmatch("[0-9a-f]+", value), "PIN")
        expected[field] = value
    # Exact serialization excludes duplicate and extra keys, noncanonical
    # encodings, unknown reviewers and the bool/int equality trap.
    require(raw == canonical(expected), "PIN")
    return expected


def verify_receipt(control, receipt):
    pin = read_pin(control)
    require(FILES["sha"](receipt) == pin["receipt"], "RECEIPT")
    # Never trust fields parsed from an author response. The operator pins
    # and the frozen profile determine the entire byte sequence independently.
    expected = canonical(dict(BUILD, run=pin["run"], runner=pin["runner"]))
    require(receipt == expected, "RECEIPT")
    return dict(artifact=BUILD["artifact"], deploy=False, generation=pin["generation"],
                outcome="LOCAL_TEST_ONLY", receipt=pin["receipt"], revision=REVISION, run=pin["run"], v=1)


def evaluate(args):
    require(len(args) == 2, "USAGE")
    first = FILES["snapshot"](*args, verify_receipt)
    second = FILES["snapshot"](*args, verify_receipt)
    require(first == second, "CHANGED")
    return second[0]


def main(args):
    try:
        response = evaluate(args)
        status = 0
    except Refused as denial:
        code = denial.args[0]
        response = {"error": code}
        status = 2 if code == "USAGE" else 1
    except Exception:
        # Never disclose diagnostics or turn an unknown exception into a grant.
        response = {"error": "UNAVAILABLE"}
        status = 1
    sys.stdout.buffer.write(canonical(response))
    return status


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
