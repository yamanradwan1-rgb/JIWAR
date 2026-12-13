"""Reviewed demo input profile. Never execute or export an arbitrary revision."""

import hashlib
import io
import os
from pathlib import Path
import stat
import subprocess

REVISION = "f3ab5182dfe1de64e681cf0b9f6ae8843041031f"
TREE = "831d523a7bedcbccfb5744bbf66c946ec3cb8d09"
OBJECT_LIST = "18d9815d1423657dea873f82acfd1ef7c737dc4605a0707fff6281a4384d5593"
SOURCE = "8853498419d6cfa65e3b540b848246fe32830dad6aa18ac7ef3af862e92bab1b"
LOCK = "0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63"
INSTALLED = "edc040f1dbd7e1f62740ef2abd27f347182f5fdf7953410a622ac90f113437df"
INVENTORY = "bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d"
ARTIFACT = "94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59"
CHECKS = ("source", "lock", "offline-install", "typecheck", "lint", "build",
          "discovery", "artifact", "source-recheck")


class Blocked(Exception):
    """A fixed reason code, never an exception string or caller-provided value."""


def require(ok, reason):
    if not ok:
        raise Blocked(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def private_directory(path):
    st = path.lstat()
    require(path.is_absolute() and path.resolve(strict=True) == path
            and stat.S_ISDIR(st.st_mode) and st.st_uid == os.getuid()
            and stat.S_IMODE(st.st_mode) == 0o700, "DIRECTORY")


def identity(st):
    # A successful read may update atime. Check identity and content timestamps instead.
    return (st.st_dev, st.st_ino, st.st_mode, st.st_uid, st.st_gid, st.st_nlink,
            st.st_size, st.st_mtime_ns, st.st_ctime_ns)


def read_regular(path, limit):
    st = path.lstat()
    require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1 and st.st_size <= limit,
            "FILE")
    with path.open("rb") as handle:
        raw = handle.read(limit + 1)
        require(identity(os.fstat(handle.fileno())) == identity(st) == identity(path.lstat())
                and len(raw) == st.st_size, "CHANGED")
    return raw


def walk(folder, excluded=(), allow_empty=False):
    """Enumerate regular entries only. Exclusions apply at the root, never below."""
    require(stat.S_ISDIR(folder.lstat().st_mode), "DIRECTORY")
    entries = sorted(folder.iterdir())
    require(entries or allow_empty, "EMPTY")
    for path in entries:
        mode = path.lstat().st_mode
        if path.name in excluded:
            require(stat.S_ISDIR(mode), "GENERATED")
        elif stat.S_ISDIR(mode):
            yield from walk(path, allow_empty=allow_empty)
        else:
            require(stat.S_ISREG(mode), "ENTRY")
            yield path


def manifest(folder, prefix, count, size, expected, excluded=()):
    lines, total = [], 0
    for path in walk(folder, excluded):
        name = prefix + path.relative_to(folder).as_posix()
        require(name.isascii() and name.isprintable() and "\\" not in name, "NAME")
        data = read_regular(path, size - total)
        total += len(data)
        lines.append((name, sha(data)))
        require(len(lines) <= count, "COUNT")
    result = "".join(value + "  " + name + "\n" for name, value in sorted(lines))
    raw = result.encode("ascii")
    require(len(lines) == count and total == size and sha(raw) == expected, "MANIFEST")
    return raw


def source_check(src, installed=False, built=False):
    excluded = (["node_modules"] if installed else []) + (["dist"] if built else [])
    raw = manifest(src, "./", 258, 8_114_118, SOURCE, excluded)
    if installed:
        packages = src / "node_modules"
        require(stat.S_ISDIR(packages.lstat().st_mode), "DEPENDENCIES")
        require(sha(read_regular(packages / ".package-lock.json", 128_000)) == INSTALLED,
                "DEPENDENCIES")
    return raw


def copy_cache(cache, dest):
    """Copy only previously supplied package content, not npm configuration or logs."""
    source = cache / "_cacache"
    private_directory(source)
    total = 0
    for i, path in enumerate(walk(source, allow_empty=True), 1):
        require(i <= 16_384, "CACHE")
        name = path.relative_to(source)
        require(name.parts[0] in ("index-v5", "content-v2"), "CACHE")
        data = read_regular(path, min(16_777_216, 134_217_728 - total))
        total += len(data)
        target = dest / "_cacache" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as out:
            out.write(data)
    require(total > 0, "CACHE")


def export(repo, src, git, environment):
    """Read exact blobs. No checkout filters, Git attributes, refs or working files."""
    def read(*args, data=b""):
        command = [git, "--no-lazy-fetch", "--no-replace-objects", "-c",
                   "core.fsmonitor=false", *args]
        result = subprocess.run(command, cwd=repo, env=environment, input=data,
                                capture_output=True, timeout=25)
        require(result.returncode == 0 and not result.stderr, "GIT")
        return result.stdout

    require(read("rev-parse", REVISION + "^{tree}") == (TREE + "\n").encode(), "TREE")
    index = read("ls-tree", "-rz", "--full-tree", REVISION)
    require(sha(index) == OBJECT_LIST, "INDEX")
    # The reviewed index has 258 regular 100644 entries and no links or gitlinks.
    entries = []
    for line in index.removesuffix(b"\0").split(b"\0"):
        attrs, name = line.split(b"\t", 1)
        mode, kind, oid = attrs.split()
        path = Path(name.decode("ascii"))
        require((mode, kind) == (b"100644", b"blob") and not path.is_absolute()
                and not {".git", ".."}.intersection(path.parts), "INDEX")
        entries.append((path, oid))
    require(len(entries) == 258, "INDEX")
    query = b"".join(oid + b"\n" for _, oid in entries)
    stream = io.BytesIO(read("cat-file", "--batch", data=query))
    for name, oid in entries:
        actual, kind, length = stream.readline(128).split()
        require(actual == oid and kind == b"blob" and length.isdigit(), "OBJECT")
        raw = stream.read(int(length))
        require(len(raw) == int(length) and stream.read(1) == b"\n", "OBJECT")
        target = src / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as out:
            out.write(raw)
    require(not stream.read(1), "OBJECT")
    return source_check(src)


def inventory(raw):
    marker = b"Listing tests:\n"
    require(raw.count(marker) == 1, "DISCOVERY")
    data = raw[raw.index(marker):]
    require(sha(data) == INVENTORY and len(data.splitlines()) == 272
            and data.endswith(b"Total: 270 tests in 16 files\n"), "DISCOVERY")
    return data


def artifact(dist):
    return manifest(dist, "dist/", 112, 4_562_825, ARTIFACT)
