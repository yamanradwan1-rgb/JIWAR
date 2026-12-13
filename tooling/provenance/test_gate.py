"""Independent black-box checks for a supervised, local build-only gate.

Run with a reviewed private baseline (dist, inventory.txt, artifacts.sha256)
and an absent private output directory. No Git, build, network or hosting.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import time

GATE = Path(__file__).resolve().with_name("gate.py")
CASES = "cac91ad0261c9a4d940c1c2a17296a1ae33812db0e13d8113bf6bf0d253532ba"
ARTIFACT = "94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59"
INVENTORY = "bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d"
REVISION = "f3ab5182dfe1de64e681cf0b9f6ae8843041031f"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")


def require(condition):
    if not condition:
        raise ValueError("invalid test input")


def source():
    return {name: digest((GATE.parent / name).read_bytes())
            for name in ("artifacts.py", "gate.py", "test_gate.py")}


def snapshot(root):
    """Witness bytes, names and modes without traversing fixture links or opening a pipe."""
    items = {}
    for path in [root, *root.rglob("*")]:
        node = path.lstat()
        if stat.S_ISREG(node.st_mode):
            marker = digest(path.read_bytes())
        elif stat.S_ISLNK(node.st_mode):
            marker = str(path.readlink())
        else:
            marker = None
        items[str(path.relative_to(root))] = (
            node.st_mode, node.st_ino, node.st_nlink, node.st_mtime_ns, node.st_ctime_ns, marker,
        )
    return items


def fixture(home, baseline):
    require({p.name for p in baseline.iterdir()} == {"artifacts.sha256", "inventory.txt", "dist"})
    for path in baseline.rglob("*"):
        mode = path.lstat().st_mode
        require(stat.S_ISREG(mode) or stat.S_ISDIR(mode))
    require(digest((baseline / "inventory.txt").read_bytes()) == INVENTORY)
    require(digest((baseline / "artifacts.sha256").read_bytes()) == ARTIFACT)
    root = shutil.copytree(baseline, home / "result", symlinks=True)
    root.chmod(0o700)
    for path in root.rglob("*"):
        require(not path.is_symlink())
        path.chmod(0o700 if path.is_dir() else 0o600)
    return root


def example():
    """Made-up run and evaluator. Never use these test values as a real review."""
    receipt = dict(
        artifact=ARTIFACT, checks="source lock offline-install typecheck lint build discovery artifact source-recheck".split(),
        deploy=False, e2e="NOT_RUN", files=112, inventory=INVENTORY,
        lock="0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63",
        outcome="BUILT_ONLY", profile="w03-demo-build-v1", revision=REVISION,
        run=digest(b"synthetic exercise")[:32], runner=digest(b"synthetic evaluator"),
        tests=270, tree="831d523a7bedcbccfb5744bbf66c946ec3cb8d09", v=1,
    )
    pin = dict(author="prime", current=REVISION, decision="REVIEWED_BUILD_ONLY", generation=1,
               receipt=digest(encode(receipt)), reviewer="worker-1", run=receipt["run"],
               runner=receipt["runner"], v=1)
    return receipt, pin


class Suite:
    def __init__(self, baseline, out):
        self.out = out
        self.home = out / "fixtures"
        self.home.mkdir()
        self.root = fixture(self.home, baseline)
        self.pin = self.home / "operator.json"
        self.file = self.root / "receipt.json"
        self.receipt, self.operator = example()
        self.file.write_bytes(encode(self.receipt))
        self.pin.write_bytes(encode(self.operator))
        self.records = []

    def check(self, name, error=None, *, args=None, generation=1, optimized=False, gate=GATE):
        require(all(r["case"] != name for r in self.records))
        if args is None:
            args = [self.root, self.pin]
        command = [sys.executable, "-I", "-B", *(["-O"] if optimized else []), str(gate), *args]
        before = snapshot(self.home)
        start = time.monotonic_ns()
        proc = subprocess.run(command, cwd=self.out, capture_output=True, timeout=8,
                              env={"PATH": os.defpath, "LANG": "C.UTF-8"}, stdin=subprocess.DEVNULL)
        elapsed = time.monotonic_ns() - start
        stable = snapshot(self.home) == before
        expected = (dict(error=error) if error else
                    dict(artifact=ARTIFACT, deploy=False, generation=generation, outcome="LOCAL_TEST_ONLY",
                         receipt=self.operator["receipt"], revision=REVISION, run=self.operator["run"], v=1))
        code = 2 if error == "USAGE" else int(error is not None)
        ok = stable and proc.returncode == code and proc.stdout == encode(expected) and not proc.stderr
        row = dict(case=name, expected=error or "LOCAL_TEST_ONLY", matched=ok, stable=stable,
                   elapsed_ns=elapsed, exit=proc.returncode, stdout=digest(proc.stdout), stderr=digest(proc.stderr))
        with (self.out / "checks.jsonl").open("ab") as sink:
            sink.write(encode(row))
        self.records.append(row)

    def document(self, name, error, *, receipt=None, pin=None, optimized=False):
        response = encode(self.receipt) if receipt is None else receipt
        operator = encode(dict(self.operator, receipt=digest(response))) if pin is None else pin
        self.file.write_bytes(response)
        self.pin.write_bytes(operator)
        try:
            self.check(name, error, optimized=optimized)
        finally:
            self.file.write_bytes(encode(self.receipt))
            self.pin.write_bytes(encode(self.operator))

    def schema(self):
        self.check("synthetic")
        self.check("optimized", optimized=True)
        self.check("missing-argument", "USAGE", args=[self.root])
        self.check("extra-argument", "USAGE", args=[self.root, self.pin, "unused"])
        self.check("relative-root", "PATH", args=["fixtures/result", self.pin])
        self.check("relative-pin", "PATH", args=[self.root, "fixtures/operator.json"])
        self.check("embedded-pin", "PATH", args=[self.root, self.file])
        self.check("path-dot", "PATH", args=[str(self.root) + "/.", self.pin])
        self.check("pin-parent", "PATH", args=[self.root, str(self.root) + "/../operator.json"])
        self.check("pin-absent", "PATH", args=[self.root, self.home / "absent"])
        self.check("result-absent", "PATH", args=[self.home / "absent", self.pin])
        maximum = 2**53 - 1
        self.pin.write_bytes(encode(dict(self.operator, generation=maximum)))
        self.check("last-safe-generation", generation=maximum)
        self.pin.write_bytes(encode(self.operator))
        for n, value in enumerate((False, True, 0, -1, 1.0, "1", None, maximum + 1)):
            self.document(f"generation-{n}", "PIN", pin=encode(dict(self.operator, generation=value)))
        for label, value in (("receipt", self.receipt), ("pin", self.operator)):
            self.formats(label, value)
        self.stale()

    def formats(self, label, value):
        raw = encode(value)
        variants = {
            "empty": b"", "truncated": raw[:-1], "crlf": raw[:-1] + b"\r\n",
            "spaces": b" " + raw, "repeated": raw + raw, "invalid": b"\xff\n",
            "duplicate": b'{"v":1,' + raw[1:], "false-extra": encode(dict(value, release=False)),
            "missing": encode({k: v for k, v in value.items() if k != "v"}),
            "version": encode(dict(value, v=True)), "escaped": raw.replace(b'"v"', b'"\\u0076"'),
            "nonfinite": raw.replace(b'"v":1', b'"v":NaN'),
            "reordered": json.dumps(value).encode() + b"\n",
            "nested": b"[" * 1700 + b"]" * 1700 + b"\n",
            "oversize": raw + b" " * 8000,
        }
        for name, bad in variants.items():
            self.document(f"{label}-{name}", label.upper(), **{label: bad})

    def stale(self):
        not_this = "d" * 64
        pin = self.operator
        for key, value in (
            ("current", "c" * 40), ("decision", "APPROVE"), ("reviewer", "prime"),
            ("author", "worker-1"), ("runner", not_this), ("run", "d" * 32), ("receipt", not_this),
        ):
            self.document("pin-" + key, "PIN" if key not in {"run", "runner", "receipt"} else "RECEIPT",
                          pin=encode(dict(pin, **{key: value})))
        for field in ("run", "runner"):
            for i, bad in enumerate((pin[field].upper(), pin[field] + "0", None, 0)):
                result = encode(dict(self.receipt, **{field: bad}))
                forged = encode(dict(pin, receipt=digest(result), **{field: bad}))
                self.document(f"paired-{field}-{i}", "PIN", receipt=result, pin=forged)
        fields = {
            "artifact": not_this, "deploy": 0, "e2e": "PASS", "files": 112.0,
            "inventory": not_this, "lock": not_this, "outcome": "FAILED", "profile": "release",
            "revision": "d" * 40, "run": "d" * 32, "runner": not_this, "tests": 269,
            "tree": "d" * 40, "checks": self.receipt["checks"][::-1],
        }
        for key, value in fields.items():
            self.document("wrong-" + key, "RECEIPT", receipt=encode(dict(self.receipt, **{key: value})))
        self.document("deploy-true", "RECEIPT", receipt=encode(dict(self.receipt, deploy=True)), optimized=True)
        checks = self.receipt["checks"]
        for i in range(len(checks)):
            result = dict(self.receipt, checks=checks[:i] + checks[i+1:])
            self.document(f"omitted-check-{i}", "RECEIPT", receipt=encode(result))

    def substitute(self, path, error, name, kind):
        """Change one entry on a private copy only; never follow the trial link."""
        original = self.home / "saved-entry"
        path.rename(original)
        try:
            if kind == "link":
                path.symlink_to(original)
            elif kind == "hard":
                path.hardlink_to(original)
            elif kind == "fifo":
                os.mkfifo(path, 0o600)
            elif kind == "alter":
                raw = original.read_bytes()
                path.write_bytes(bytes([raw[0] ^ 1]) + raw[1:])
            else:
                require(kind == "absent")
            self.check(name + "-" + kind, error)
        finally:
            if kind != "absent":
                path.unlink()
            original.rename(path)

    def disk(self):
        dist = self.root / "dist"
        index = dist / "index.html"
        witness = self.root / "artifacts.sha256"
        inventory = self.root / "inventory.txt"
        for path, error, name in ((self.pin, "PATH", "operator"), (self.file, "RECEIPT", "record"),
                                  (witness, "MANIFEST", "manifest"), (inventory, "INVENTORY", "listing"),
                                  (index, "ARTIFACT", "page")):
            for kind in ("link", "hard", "fifo", "alter", "absent"):
                expected = "PIN" if path == self.pin and kind == "alter" else error
                if kind == "absent" and path.parent == self.root:
                    expected = "LAYOUT"
                self.substitute(path, expected, name, kind)
        for path, error, name in ((self.root, "PATH", "root"), (dist, "ARTIFACT", "dist"),
                                  (dist / "images", "ARTIFACT", "nested")):
            self.substitute(path, error, name, "link")
        for path, mode, name, reason in (
            (self.root, 0o755, "public-root", "PATH"), (self.pin, 0o644, "public-pin", "PATH"),
            (self.file, 0o640, "shared-receipt", "RECEIPT"),
            (index, 0o700, "executable", "ARTIFACT"), (dist, 0o755, "public-dist", "ARTIFACT"),
        ):
            old = stat.S_IMODE(path.stat().st_mode)
            path.chmod(mode)
            try:
                self.check(name, reason)
            finally:
                path.chmod(old)
        for parent, code in ((self.root, "LAYOUT"), (dist / "assets", "ARTIFACT")):
            extra = parent / ".additional"
            extra.mkdir()
            self.check(parent.name + "-extra-directory", code)
            extra.rmdir()
            extra.write_bytes(b"unlisted")
            self.check(parent.name + "-extra-file", code)
            extra.unlink()
        self.check("restored-control")

    def companion(self):
        # Only copy the frozen sources. Never load code from a candidate result.
        safe = self.home / "reviewed.py"
        shutil.copyfile(GATE.with_name("artifacts.py"), safe)
        for kind in ("control", "absent", "link", "hard", "changed"):
            folder = self.home / kind
            folder.mkdir()
            gate = folder / "gate.py"
            shutil.copyfile(GATE, gate)
            helper = folder / "artifacts.py"
            if kind == "control":
                shutil.copyfile(safe, helper)
            elif kind == "link":
                helper.symlink_to(safe)
            elif kind == "hard":
                helper.hardlink_to(safe)
            elif kind == "changed":
                helper.write_bytes(safe.read_bytes() + b"\n")
            expected = None if kind == "control" else "UNAVAILABLE"
            self.check("reader-" + kind, expected, gate=gate, optimized=True)

    def binding(self):
        alias = self.out / "alias"
        alias.symlink_to(self.home)
        self.check("alias-ancestor-result", "PATH", args=[alias / "result", self.pin])
        self.check("alias-ancestor-pin", "PATH", args=[self.root, alias / "operator.json"])
        deep = self.root / "dist/images/showcase/dead-sea-coast.webp"
        self.substitute(deep, "ARTIFACT", "deep", "alter")
        original = deep.read_bytes()
        manifest = self.root / "artifacts.sha256"
        previous = manifest.read_bytes()
        changed = original[:-1] + bytes([original[-1] ^ 1])
        replacement = previous.replace(digest(original).encode(), digest(changed).encode())
        require(replacement != previous)
        try:
            deep.write_bytes(changed)
            manifest.write_bytes(replacement)
            self.check("rewritten-manifest", "MANIFEST")
            altered = dict(self.receipt, artifact=digest(replacement))
            self.document("rewritten-manifest-receipt", "RECEIPT", receipt=encode(altered))
        finally:
            deep.write_bytes(original)
            manifest.write_bytes(previous)
        moved = deep.with_name("unexpected.webp")
        require(not moved.exists())
        deep.rename(moved)
        try:
            self.check("wrong-name-same-count", "ARTIFACT")
        finally:
            moved.rename(deep)
        self.check("restored-graph")

    def readonly(self):
        paths = [self.pin, self.root, *self.root.rglob("*")]
        try:
            for item in paths:
                item.chmod(0o500 if item.is_dir() else 0o400)
            self.check("owner-read-only")
        finally:
            for item in paths:
                item.chmod(0o700 if item.is_dir() else 0o600)


def inventory(records):
    return digest(encode([[r["case"], r["expected"]] for r in records]))


def execute(baseline, out):
    require(baseline.is_absolute() and baseline.resolve(strict=True) == baseline)
    require(out.is_absolute() and out.resolve() == out and not out.is_relative_to(baseline))
    require(out.parent.is_dir() and not (stat.S_IMODE(out.parent.stat().st_mode) & 0o077))
    require(out.parent.stat().st_uid == os.geteuid())
    require(not out.is_relative_to(GATE.parent))
    out.mkdir(mode=0o700)
    start = time.monotonic_ns()
    inputs = source()
    suite = Suite(baseline, out)
    suite.schema()
    suite.disk()
    suite.binding()
    suite.companion()
    suite.readonly()
    failures = [row["case"] for row in suite.records if not row["matched"]]
    observed = inventory(suite.records)
    complete = len(suite.records) == 140 and observed == CASES
    summary = dict(cases=len(suite.records), inventory=observed, complete=complete,
                   failures=failures, first=next(iter(failures), None),
                   ledger=digest((out / "checks.jsonl").read_bytes()), source=inputs,
                   unchanged=inputs == source(), elapsed_ns=time.monotonic_ns() - start)
    (out / "summary.json").write_bytes(encode(summary))
    print(encode(summary).decode(), end="")
    return int(bool(failures) or not complete or not summary["unchanged"])


if __name__ == "__main__":
    os.umask(0o077)
    try:
        require(len(sys.argv) == 3 and sys.version_info[:2] == (3, 12))
        sys.exit(execute(*map(Path, sys.argv[1:])))
    except Exception:
        print("test harness incomplete", file=sys.stderr)
        sys.exit(2)
