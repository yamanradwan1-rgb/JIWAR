"""Read only the predeclared Linux v1 build graph, never through a link.

This is for a private export already isolated by the supervising operator.
The two snapshots detect drift, not hostile concurrent changes by a shared UID.
"""
from contextlib import contextmanager
import hashlib
import os
import stat


ARTIFACT = "94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59"
INVENTORY = "bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d"
ROOT_ENTRIES = {"dist", "receipt.json", "artifacts.sha256", "inventory.txt"}


class Refused(Exception):
    """The only public detail is a fixed code, never a path or file content."""


def require(value, code):
    if not value:
        raise Refused(code)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def components(path):
    names = path.split("/")
    require(names[0] == "" and len(names) > 1 and all(n not in ("", ".", "..") for n in names[1:]), "PATH")
    return tuple(names[1:])


@contextmanager
def directory(parts, *, parent=None, code="PATH"):
    """Walk from the root or a pinned descriptor, including all ancestors."""
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY | os.O_CLOEXEC
    fd = None
    try:
        fd = os.open("/", flags) if parent is None else os.dup(parent)
        for part in parts:
            child = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    except OSError:
        raise Refused(code) from None
    finally:
        if fd is not None:
            os.close(fd)


def fingerprint(node):
    return (node.st_dev, node.st_ino, node.st_uid, node.st_mode, node.st_nlink,
            node.st_size, node.st_ctime_ns, node.st_mtime_ns)


def inspect_directory(fd, names, code):
    node = os.fstat(fd)
    require(node.st_uid == os.geteuid() and stat.S_IMODE(node.st_mode) in (0o500, 0o700), code)
    pending = set(names)
    with os.scandir(fd) as entries:
        for entry in entries:
            require(entry.name in pending, code)
            pending.remove(entry.name)
    require(not pending, code)
    return fingerprint(node)


def regular(node, code):
    require(stat.S_ISREG(node.st_mode) and node.st_nlink == 1, code)
    require(node.st_uid == os.geteuid() and stat.S_IMODE(node.st_mode) in (0o400, 0o600), code)
    return fingerprint(node)


def read_file(parent, name, maximum, code, witness, *, size_error=None):
    """Bound reads on both sides of open; never open a known special file."""
    fd = None
    try:
        info = os.stat(name, dir_fd=parent, follow_symlinks=False)
        expected = regular(info, code)
        require(0 < info.st_size <= maximum, size_error or code)
        flags = os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW | os.O_NONBLOCK
        fd = os.open(name, flags, dir_fd=parent)
        require(regular(os.fstat(fd), code) == expected, "CHANGED")
        with os.fdopen(fd, "rb", closefd=False) as stream:
            data = stream.read(maximum + 1)
        require(len(data) == info.st_size and fingerprint(os.fstat(fd)) == expected, "CHANGED")
        witness.append(expected)
        return data
    except OSError:
        raise Refused(code) from None
    finally:
        if fd is not None:
            os.close(fd)


def graph(raw):
    """Only the exact pinned manifest can supply names, types or expected bytes."""
    require(sha(raw) == ARTIFACT, "MANIFEST")
    entries = raw.decode("ascii").splitlines()
    require(len(entries) == 112, "MANIFEST")
    folders = {}
    for line in entries:
        value, filename = line.split("  ")
        parts = filename.split("/")
        require(parts[0] == "dist" and len(parts) > 1, "MANIFEST")
        require(all(part not in ("", ".", "..") for part in parts), "MANIFEST")
        folder = folders
        for part in parts[1:-1]:
            folder = folder.setdefault(part, {})
        require(parts[-1] not in folder, "MANIFEST")
        folder[parts[-1]] = value
    return folders


def verify_tree(parent, name, expected, witness):
    with directory((name,), parent=parent, code="ARTIFACT") as fd:
        initial = inspect_directory(fd, expected, "ARTIFACT")
        witness.append(initial)
        total = 0
        for filename, value in expected.items():
            if isinstance(value, dict):
                total += verify_tree(fd, filename, value, witness)
            else:
                data = read_file(fd, filename, 512 * 1024, "ARTIFACT", witness)
                require(sha(data) == value, "ARTIFACT")
                total += len(data)
        require(fingerprint(os.fstat(fd)) == initial, "CHANGED")
        return total


def snapshot(root, operator, verify_receipt):
    result = components(root)
    pin = components(operator)
    require(pin[:len(result)] != result, "PATH")
    witness = []
    with directory(pin[:-1]) as parent:
        control = read_file(parent, pin[-1], 1024, "PATH", witness, size_error="PIN")
    with directory(result) as fd:
        info = os.fstat(fd)
        require(info.st_uid == os.geteuid() and stat.S_IMODE(info.st_mode) in (0o500, 0o700), "PATH")
        initial = inspect_directory(fd, ROOT_ENTRIES, "LAYOUT")
        witness.append(initial)
        receipt = read_file(fd, "receipt.json", 2048, "RECEIPT", witness)
        limited_result = verify_receipt(control, receipt)
        inventory = read_file(fd, "inventory.txt", 32 * 1024, "INVENTORY", witness)
        require(sha(inventory) == INVENTORY, "INVENTORY")
        manifest = read_file(fd, "artifacts.sha256", 16 * 1024, "MANIFEST", witness)
        require(verify_tree(fd, "dist", graph(manifest), witness) == 4_562_825, "ARTIFACT")
        require(fingerprint(os.fstat(fd)) == initial, "CHANGED")
    return limited_result, witness
