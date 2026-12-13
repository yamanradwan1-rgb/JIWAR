"""Single-use, offline build of the reviewed demo. No CI, merge or deploy grant."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
STAGES = (
    ("offline-install", ("ci", "--offline", "--ignore-scripts", "--no-audit", "--no-fund")),
    ("typecheck", ("run", "typecheck")),
    ("lint", ("run", "lint")),
    ("build", ("run", "build")),
    ("discovery", ("run", "test:e2e", "--", "--list")),
)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode("ascii") + b"\n"


def write(path, raw):
    with path.open("xb") as out:
        out.write(raw)
        out.flush()
        os.fsync(out.fileno())


def fingerprint():
    """Pin only the two runtime modules; the test module never runs in this process."""
    names = {p.name for p in HERE.iterdir()}
    if names - {"build.py", "inputs.py", "test_build.py"}:
        raise ValueError
    lines = []
    for name in ("build.py", "inputs.py"):
        path = HERE / name
        st = path.lstat()
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_size > 49_152:
            raise ValueError
        lines.append(hashlib.sha256(path.read_bytes()).hexdigest() + "  tooling/ci/" + name + "\n")
    return hashlib.sha256("".join(lines).encode("ascii")).hexdigest()


def load_inputs(expected):
    if (not sys.flags.isolated or not sys.dont_write_bytecode or not sys.platform.startswith("linux")
            or Path(__file__) != HERE / "build.py" or fingerprint() != expected):
        raise ValueError
    spec = importlib.util.spec_from_file_location("fixed_build_inputs", HERE / "inputs.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def tools(work, repo, policy):
    """The provisioned toolchain, reviewer and local host are trust assumptions."""
    git, node, npm = (Path(shutil.which(name) or "") for name in ("git", "node", "npm"))
    policy.require(all(path.is_absolute() and path.is_file() for path in (git, node, npm))
                   and node.parent == npm.parent and ":" not in str(node.parent), "TOOLS")
    env = {
        "HOME": str(work / "home"), "TMPDIR": str(work / "tmp"),
        "LANG": "C.UTF-8", "TZ": "UTC", "CI": "1", "NO_COLOR": "1",
        "PATH": str(node.parent) + ":/usr/bin:/bin",
        "npm_config_cache": str(work / "cache"), "npm_config_offline": "true",
        "npm_config_audit": "false", "npm_config_fund": "false",
        "npm_config_ignore_scripts": "true", "npm_config_update_notifier": "false",
        "npm_config_userconfig": "/dev/null", "npm_config_globalconfig": str(work / "empty.npmrc"),
    }
    write(work / "empty.npmrc", b"")
    for exe, version in ((node, b"v24.24.0\n"), (npm, b"11.21.3\n")):
        result = subprocess.run([exe, "--version"], cwd=work, env=env, capture_output=True,
                                stdin=subprocess.DEVNULL, timeout=20)
        policy.require(result.returncode == 0 and result.stdout == version and not result.stderr,
                       "TOOLCHAIN")
    git_env = dict(env, GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL="/dev/null",
                   GIT_CEILING_DIRECTORIES=str(repo.parent), GIT_TERMINAL_PROMPT="0",
                   GIT_ALLOW_PROTOCOL="", GIT_OPTIONAL_LOCKS="0")
    return git, git_env, npm, env


def command(npm, args, source, env, logs, step, timeout):
    """Pass fixed arguments directly to npm. Its reviewed scripts may use a shell."""
    with (logs / (step + ".out")).open("xb") as out, (logs / (step + ".err")).open("xb") as err:
        proc = subprocess.Popen([npm, *args], cwd=source, env=env, stdin=subprocess.DEVNULL,
                                stdout=out, stderr=err, start_new_session=True)
        try:
            return proc.wait(timeout=timeout)
        except BaseException:
            # This group is only the child we have just created in its own session.
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait()
            raise


def receipt(policy, checks, run, runner):
    policy.require(tuple(checks) == policy.CHECKS, "INCOMPLETE")
    return canonical({
        "artifact": policy.ARTIFACT, "checks": checks, "deploy": False,
        "e2e": "NOT_RUN", "files": 112, "inventory": policy.INVENTORY, "lock": policy.LOCK,
        "outcome": "BUILT_ONLY", "profile": "w03-demo-build-v1",
        "revision": policy.REVISION, "run": run, "runner": runner, "tests": 270,
        "tree": policy.TREE, "v": 1,
    })


def evaluate(policy, repo, cache, work, run, runner):
    logs, src = work / "logs", work / "source"
    for path in (logs, src, work / "home", work / "tmp", work / "cache"):
        path.mkdir()
    git, git_env, npm, env = tools(work, repo, policy)
    source = policy.export(repo, src, git, git_env)
    write(logs / "source.sha256", source)
    checks = ["source"]
    policy.require(policy.sha(policy.read_regular(src / "package-lock.json", 128_000))
                   == policy.LOCK, "LOCK")
    checks.append("lock")
    policy.copy_cache(cache, work / "cache")
    policy.source_check(src)

    for step, args in STAGES:
        started = time.monotonic()
        code = command(npm, args, src, env, logs, step, 300)
        write(logs / (step + ".exit"), (str(code) + "\n").encode("ascii"))
        out = policy.read_regular(logs / (step + ".out"), 1_048_576)
        err = policy.read_regular(logs / (step + ".err"), 1_048_576)
        write(logs / (step + ".json"), canonical({
            "step": step, "code": code, "stdout": policy.sha(out), "stderr": policy.sha(err),
            "ms": int((time.monotonic() - started) * 1000),
        }))
        policy.require(code == 0, "COMMAND")
        policy.source_check(src, installed=True, built=step in ("build", "discovery"))
        if step == "build":
            built = policy.artifact(src / "dist")
        checks.append(step)

    inventory = policy.inventory(out)
    policy.require(policy.artifact(src / "dist") == built, "CHANGED")
    checks.append("artifact")
    staged = work / "staged"
    staged.mkdir()
    # Copy regular bytes only. Never hand node_modules, source or logs to the artifact reader.
    for path in policy.walk(src / "dist"):
        target = staged / path.relative_to(src)
        target.parent.mkdir(parents=True, exist_ok=True)
        write(target, policy.read_regular(path, 4_562_825))
    policy.require(policy.artifact(staged / "dist") == built, "CHANGED")
    write(staged / "artifacts.sha256", built)
    write(staged / "inventory.txt", inventory)
    policy.require(policy.source_check(src, installed=True, built=True) == source
                   and fingerprint() == runner, "CHANGED")
    checks.append("source-recheck")
    data = receipt(policy, checks, run, runner)
    write(staged / "receipt.json", data)
    policy.require(not os.path.lexists(work / "result"), "OCCUPIED")
    staged.rename(work / "result")
    return data


def main(args):
    if len(args) != 6:
        return 2, "USAGE"
    root, cache_dir, private, revision, run, runner = args
    if not re.fullmatch("[0-9a-f]{32}", run) or not re.fullmatch("[0-9a-f]{64}", runner):
        return 2, "IDENTITY"
    try:
        policy = load_inputs(runner)
    except (OSError, ImportError, ValueError):
        return 2, "RUNNER"
    work = None
    try:
        policy.require(revision == policy.REVISION, "REVISION")
        repo, cache, base = map(Path, (root, cache_dir, private))
        policy.require(repo.is_absolute() and repo.resolve(strict=True) == repo
                       and repo.is_dir(), "REPOSITORY")
        policy.private_directory(cache)
        policy.private_directory(base)
        for item in (repo, HERE, cache):
            policy.require(not base.is_relative_to(item) and not item.is_relative_to(base),
                           "OVERLAP")
        policy.require(not cache.is_relative_to(repo) and not repo.is_relative_to(cache), "OVERLAP")
        # The caller designates a single private run store. No retries into an existing claim.
        target = base / run
        try:
            target.mkdir(mode=0o700)
        except FileExistsError:
            return 1, "OCCUPIED"
        work = target
        write(work / "claim.json", canonical({"run": run, "runner": runner, "revision": revision}))
        data = evaluate(policy, repo, cache, work, run, runner)
        return 0, policy.sha(data)
    except policy.Blocked as exc:
        reason = exc.args[0]
    except subprocess.TimeoutExpired:
        reason = "TIMEOUT"
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        reason = "IO"
    if work is not None:
        try:
            write(work / "stopped.json", canonical({"outcome": "STOPPED", "reason": reason}))
        except OSError:
            return 1, "EVIDENCE"
    return 1, reason


if __name__ == "__main__":
    os.umask(0o077)
    status, detail = main(sys.argv[1:])
    # Only stable refusal codes or the digest of a build-only receipt leave this process.
    print(detail, file=sys.stderr if status else sys.stdout)
    raise SystemExit(status)
