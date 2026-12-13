"""Read a local synthetic Git history. Never check out or run candidate code."""
import os
from pathlib import Path
import re
import subprocess

from common import MAX_INPUT, SHA, Refusal, absolute, digest, matches, need

PART = re.compile(r'[a-z0-9][a-z0-9_.-]{0,63}')


def path_ok(path):
    return (type(path) is str and len(path) <= 200 and path.startswith('fixture/')
            and all(matches(PART, part) for part in path.split('/')))


def under(path, prefix):
    return path == prefix or path.startswith(prefix + '/')


def conflict(paths, others):
    return any(under(a, b) or under(b, a) for a in paths for b in others)


def git(repo, *args, query=None):
    # No checkout, configured filters, lazy object downloads or inherited Git environment.
    env = {
        'PATH': os.environ['PATH'], 'LC_ALL': 'C', 'GIT_ALLOW_PROTOCOL': '',
        'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': os.devnull,
        'GIT_NO_LAZY_FETCH': '1', 'GIT_TERMINAL_PROMPT': '0', 'GIT_OPTIONAL_LOCKS': '0',
        'GIT_NO_REPLACE_OBJECTS': '1', 'GIT_ATTR_NOSYSTEM': '1',
    }
    cmd = ['git', '--no-pager', '-c', 'core.hooksPath=' + os.devnull,
           '-c', 'core.fsmonitor=false', '-C', str(repo), *args]
    try:
        result = subprocess.run(cmd, env=env, input=query or b'',
                                capture_output=True, timeout=4, check=True)
    except (OSError, subprocess.SubprocessError):
        raise Refusal('SOURCE') from None
    need(len(result.stdout) <= MAX_INPUT, 'SOURCE_LIMIT')
    return result.stdout


def main_head(repo):
    path = absolute(repo)
    meta = path / '.git'
    need(meta.is_dir() and not meta.is_symlink(), 'SOURCE')
    result = git(path, 'rev-parse', '--verify', 'refs/heads/main').decode().strip()
    need(matches(SHA, result), 'SOURCE')
    return result


def validate_base(data):
    need(main_head(data['repo']) == data['baseline'], 'BASE')


def verify_history(repo, baseline, candidates=()):
    """Check the full tiny, offline fixture, including unchanged ancestors."""
    heads = sorted({baseline, *candidates})
    need(bool(heads) and all(matches(SHA, sha) for sha in heads), 'SOURCE')
    # Comparing a textual ref alone does not prove its object, tree or blobs exist.
    # Never use --lost-found or repair objects in place.
    git(repo, 'fsck', '--strict', '--full', '--no-reflogs', '--no-dangling',
        '--no-progress', '--no-lost-found', *heads)


def verify_objects(repo, snapshots):
    """A stored pointer is not proof Git can still resolve the work it names."""
    objects = {}
    for snapshot in snapshots:
        sha, tree = snapshot['sha'], snapshot['tree']
        need(matches(SHA, sha) and matches(SHA, tree), 'INTEGRITY')
        objects[sha] = sha + ' commit'
        objects[sha + '^{tree}'] = tree + ' tree'
        for path, blob in snapshot['changes'].items():
            need(path_ok(path) and matches(SHA, blob), 'INTEGRITY')
            objects[sha + ':' + path] = blob + ' blob'
    entries = list(objects)
    for offset in range(0, len(entries), 128):
        batch = entries[offset:offset + 128]
        query = ''.join(key + '\n' for key in batch).encode('ascii')
        results = git(repo, 'cat-file', '--batch-check=%(objectname) %(objecttype)', query=query)
        need(results.decode('ascii').splitlines() == [objects[key] for key in batch],
             'MISSING_CHECKPOINT')


def read_candidate(data, task, sha):
    """Exact single-parent comparison to the plan's pinned base."""
    need(matches(SHA, sha), 'SOURCE')
    repo, base = Path(data['repo']), task['base']
    need(base == data['baseline'], 'BASE')
    parents = git(repo, 'rev-list', '--parents', '--max-count=1', sha, '--').decode().split()
    need(parents == [sha, base], 'PARENT')
    tree = git(repo, 'rev-parse', '--verify', sha + '^{tree}').decode().strip()
    need(matches(SHA, tree), 'SOURCE')
    raw = git(repo, 'diff-tree', '-r', '--no-commit-id', '--no-renames',
              '--no-ext-diff', '--no-textconv', '--raw', '--no-abbrev', '-z', base, sha, '--')
    parts = raw.split(b'\0')
    need(len(parts) % 2 == 1 and parts[-1] == b'' and 3 <= len(parts) <= 65, 'SCOPE')
    paths, primary = task['paths'], task['paths'][0]
    changes = {}
    for i in range(0, len(parts) - 1, 2):
        header = parts[i].decode('ascii').split()
        need(len(header) == 5 and header[0] in (':000000', ':100644')
             and header[1] == '100644' and header[4] in ('A', 'M'), 'SCOPE')
        name = parts[i + 1].decode('ascii')
        need(path_ok(name) and any(under(name, p) for p in paths), 'SCOPE')
        changes[name] = header[3]
    need(primary in changes, 'SCOPE')
    blob = changes[primary]
    need(matches(SHA, blob) and int(git(repo, 'cat-file', '-s', blob)) <= 4096, 'FIXTURE_LIMIT')
    fixture = git(repo, 'cat-file', 'blob', blob)
    return {'sha': sha, 'tree': tree, 'base': base, 'file': primary,
            'changes': changes, 'input_digest': digest(fixture)}, fixture
