"""Local checks for the builder. All negative runs use fresh disposable stores."""

import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build
import inputs

REPO = PRIVATE = RESULT = RUNNER = None


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def identity():
    return secrets.token_hex(16)


class Checks(unittest.TestCase):
    def setUp(self):
        self.root = PRIVATE / self.id().split(".")[-1]
        self.root.mkdir()
        self.cache = self.root / "cache"
        self.cache.mkdir()
        self.base = self.root / "runs"
        self.base.mkdir()
        self.run = identity()
        self.args = [str(REPO), str(self.cache), str(self.base), inputs.REVISION, self.run, RUNNER]

    def cli(self, status, reason):
        result = subprocess.run(
            [sys.executable, "-I", "-B", "-O", HERE / "build.py", *self.args],
            stdin=subprocess.DEVNULL, capture_output=True, timeout=75)
        self.assertEqual(result.returncode, status)
        self.assertEqual(result.stdout, b"")
        self.assertEqual(result.stderr, (reason + "\n").encode("ascii"))
        self.assertFalse((self.base / self.run / "result").exists())

    def test_reject_stale_revision(self):
        self.args[3] = "0" * 40
        self.cli(1, "REVISION")
        self.assertEqual(list(self.base.iterdir()), [])

    def test_reject_missing_operator_digest(self):
        self.args.pop()
        self.cli(2, "USAGE")

    def test_reject_changed_runner(self):
        self.args[5] = "0" * 64
        self.cli(2, "RUNNER")
        self.assertEqual(list(self.base.iterdir()), [])

    def test_run_type(self):
        self.args[4] = "arbitrary"
        self.cli(2, "IDENTITY")

    def test_reject_unsafe_store(self):
        self.base.chmod(0o755)
        self.cli(1, "DIRECTORY")

    def test_reject_alias(self):
        alias = self.root / "alias"
        alias.symlink_to(self.base)
        self.args[2] = str(alias)
        self.cli(1, "DIRECTORY")

    def test_reject_overlap(self):
        self.args[2] = self.args[1]
        self.cli(1, "OVERLAP")

    def test_reject_occupied(self):
        prior = self.base / self.run
        prior.mkdir()
        (prior / "stopped.json").write_bytes(b"retained")
        self.cli(1, "OCCUPIED")
        self.assertEqual((prior / "stopped.json").read_bytes(), b"retained")

    def test_empty_cache_not_a_build(self):
        (self.cache / "_cacache").mkdir()
        self.cli(1, "CACHE")
        root = self.base / self.run
        self.assertEqual((root / "logs/source.sha256").read_bytes(), inputs.source_check(root / "source"))
        self.assertEqual(json.loads((root / "stopped.json").read_bytes())["reason"], "CACHE")

    def test_real_failed_install_and_replay(self):
        # A disconnected cache with no package entries must fail, never fetch or fabricate success.
        folder = self.cache / "_cacache" / "content-v2"
        folder.mkdir(parents=True)
        (folder / "no-packages-here").write_bytes(b"fixture")
        self.cli(1, "COMMAND")
        root = self.base / self.run
        row = json.loads((root / "logs/offline-install.json").read_bytes())
        self.assertNotEqual(row["code"], 0)
        self.assertIn(b"ENOTCACHED", (root / "logs/offline-install.err").read_bytes())
        self.assertFalse((root / "logs/typecheck.out").exists())
        first = (root / "stopped.json").read_bytes()
        self.cli(1, "OCCUPIED")
        self.assertEqual((root / "stopped.json").read_bytes(), first)

    def test_unchanged_read_may_move_access_time(self):
        path = self.root / "clock"
        path.write_bytes(b"same")
        os.utime(path, (0, 1))
        before = path.stat()
        self.assertEqual(inputs.read_regular(path, 4), b"same")
        self.assertEqual(inputs.identity(before), inputs.identity(path.stat()))
        path.write_bytes(b"new")
        self.assertNotEqual(inputs.identity(before), inputs.identity(path.stat()))

    def test_links_forbidden(self):
        first, second = self.root / "source", self.root / "copy"
        first.write_bytes(b"x")
        second.hardlink_to(first)
        with self.assertRaisesRegex(inputs.Blocked, "FILE"):
            inputs.read_regular(second, 1)
        linked = self.root / "linked"
        linked.symlink_to(first)
        with self.assertRaisesRegex(inputs.Blocked, "FILE"):
            inputs.read_regular(linked, 1)

    def test_no_unlisted_input(self):
        folder = self.root / "source"
        folder.mkdir()
        raw = inputs.export(REPO, folder, shutil.which("git"), {
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_ALLOW_PROTOCOL": "",
        })
        self.assertEqual(digest(raw), inputs.SOURCE)
        (folder / "unlisted").write_bytes(b"")
        with self.assertRaises(inputs.Blocked):
            inputs.source_check(folder)

    def test_changed_lock(self):
        folder = self.root / "source"
        folder.mkdir()
        inputs.export(REPO, folder, shutil.which("git"), {
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_ALLOW_PROTOCOL": "",
        })
        lock = folder / "package-lock.json"
        data = lock.read_bytes()
        lock.write_bytes(b"!" + data[1:])
        with self.assertRaisesRegex(inputs.Blocked, "MANIFEST"):
            inputs.source_check(folder)

    def test_timeout(self):
        with self.assertRaises(subprocess.TimeoutExpired):
            build.command(sys.executable, ["-I", "-B", "-c", "import signal; signal.pause()"],
                          self.root, {}, self.root, "timeout", 0.25)

    def test_ordered_checks_required(self):
        checks = list(inputs.CHECKS)
        for n in range(len(checks)):
            with self.assertRaisesRegex(inputs.Blocked, "INCOMPLETE"):
                build.receipt(inputs, checks[:n] + checks[n+1:], self.run, RUNNER)
        with self.assertRaisesRegex(inputs.Blocked, "INCOMPLETE"):
            build.receipt(inputs, checks[::-1], self.run, RUNNER)
        with self.assertRaisesRegex(inputs.Blocked, "INCOMPLETE"):
            build.receipt(inputs, checks + ["build"], self.run, RUNNER)

    def test_discovery_is_exact(self):
        raw = inputs.read_regular(RESULT / "inventory.txt", 32 * 1024)
        self.assertEqual(inputs.inventory(raw), raw)
        for changed in (raw[:-1], raw + raw, raw.replace(b"270 tests", b"269 tests")):
            with self.assertRaisesRegex(inputs.Blocked, "DISCOVERY"):
                inputs.inventory(changed)

    def copy_dist(self, destination):
        inputs.artifact(RESULT / "dist")
        shutil.copytree(RESULT / "dist", destination, symlinks=True)

    def test_reject_changed_output(self):
        copy = self.root / "dist"
        self.copy_dist(copy)
        self.assertEqual(inputs.artifact(copy),
                         inputs.read_regular(RESULT / "artifacts.sha256", 16 * 1024))
        data = (copy / "index.html").read_bytes()
        (copy / "index.html").write_bytes(b"!" + data[1:])
        with self.assertRaisesRegex(inputs.Blocked, "MANIFEST"):
            inputs.artifact(copy)

    def test_immutable_success_layout(self):
        self.check_layout(RESULT)

    def check_layout(self, result):
        self.assertEqual({p.name for p in result.iterdir()},
                         {"receipt.json", "inventory.txt", "artifacts.sha256", "dist"})
        raw = inputs.read_regular(result / "receipt.json", 2048)
        inventory = inputs.read_regular(result / "inventory.txt", 32 * 1024)
        manifest = inputs.read_regular(result / "artifacts.sha256", 16 * 1024)
        obj = json.loads(raw)
        self.assertIsInstance(obj["run"], str)
        self.assertIsNotNone(re.fullmatch("[0-9a-f]{32}", obj["run"]), "run")
        self.assertEqual(obj["runner"], RUNNER)
        self.assertEqual(obj["outcome"], "BUILT_ONLY")
        self.assertEqual(obj["e2e"], "NOT_RUN")
        self.assertIs(obj["deploy"], False)
        self.assertEqual(raw, build.receipt(inputs, list(inputs.CHECKS), obj["run"], RUNNER))
        self.assertEqual(obj["inventory"], digest(inventory))
        self.assertEqual(manifest, inputs.artifact(result / "dist"))
        self.assertEqual(obj["artifact"], digest(manifest))

    def layout_sample(self, sample):
        # Create disposable controls from bounded regular files, not a broad copy.
        sample.mkdir()
        for name, limit in (("receipt.json", 2048), ("inventory.txt", 32 * 1024),
                            ("artifacts.sha256", 16 * 1024)):
            (sample / name).write_bytes(inputs.read_regular(RESULT / name, limit))
        self.copy_dist(sample / "dist")

    def test_layout_rejects_run_terminator(self):
        sample = self.root / "result"
        self.layout_sample(sample)
        receipt = sample / "receipt.json"
        data = json.loads(inputs.read_regular(receipt, 2048))
        data["run"] += "\n"
        receipt.write_bytes(build.canonical(data))
        with self.assertRaisesRegex(AssertionError, "run"):
            self.check_layout(sample)

    def test_layout_requires_independent_descriptors(self):
        for kind in ("symlink", "hardlink"):
            for name in ("receipt.json", "inventory.txt", "artifacts.sha256"):
                with self.subTest(kind=kind, name=name):
                    sample = self.root / (kind + "-" + name)
                    self.layout_sample(sample)
                    saved = (sample / name).rename(self.root / (sample.name + ".original"))
                    if kind == "symlink":
                        (sample / name).symlink_to(saved)
                    else:
                        (sample / name).hardlink_to(saved)
                    with self.assertRaisesRegex(inputs.Blocked, "FILE"):
                        self.check_layout(sample)


if __name__ == "__main__":
    if len(sys.argv) != 5 or not sys.flags.isolated or not sys.dont_write_bytecode:
        raise SystemExit("usage: python3 -I -B test_build.py REPO PRIVATE_NEW RESULT EXPECTED_RUNNER")
    os.umask(0o077)
    REPO, PRIVATE, RESULT = map(Path, sys.argv[1:4])
    RUNNER = sys.argv[4]
    inputs.private_directory(PRIVATE.parent)
    inputs.private_directory(RESULT)
    if RUNNER != build.fingerprint():
        raise SystemExit("wrong evaluator")
    PRIVATE.mkdir()
    unittest.main(argv=["test_build"], verbosity=2)
