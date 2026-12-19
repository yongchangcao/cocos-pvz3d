#!/usr/bin/env python3
"""Debounced auto-commit/push for a Cocos Git repository.

Safety defaults:
- Dry-run unless --push is supplied.
- Only already tracked files are staged (git add -u); new files are never auto-added.
- Pushes only after a successful commit and never uses --force.
- Refuses to run during merge/rebase, on a detached HEAD, or without an upstream.

Hardening (2026-12-19, from dsh code review):
- Debounce uses a worktree fingerprint (status + git diff hash), so editing the
  same file repeatedly really resets the quiet period.
- commit and push are separate; a failed push is retried with backoff even when
  there are no new file changes.
- Single-instance lock: Windows uses use_last_error=True, stale locks are taken
  over atomically, and release verifies ownership.
- Every git subprocess has a timeout and a null stdin; interactive prompts are
  disabled.
- Branch detection uses rev-parse instead of `branch --show-current` (Git 2.22+).
"""

import argparse
import ctypes
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import time
from datetime import datetime


GIT_TIMEOUT = 120          # seconds, per git subprocess
PUSH_ATTEMPTS = 3          # total attempts within one push call
PUSH_BACKOFF = 5.0         # seconds, doubled after each failed attempt
PUSH_RETRY_INTERVAL = 60.0 # seconds, between retry rounds when idle


def git(repo, *args, **kwargs):
    """Run a git command with a timeout and no interactive stdin.

    Python 3.6 compatible: no text=True / capture_output / missing_ok.
    """
    check = kwargs.get("check", True)
    timeout = kwargs.get("timeout", GIT_TIMEOUT)
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GCM_INTERACTIVE"] = "never"
    try:
        result = subprocess.run(
            ["git"] + list(args), cwd=str(repo), env=env,
            universal_newlines=True, encoding="utf-8", errors="replace",
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        raise RuntimeError("git %s timed out after %gs" % (" ".join(args), timeout))
    except OSError as exc:
        raise RuntimeError("cannot start git: %s" % exc)
    if check and result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip() or "git command failed"
        raise RuntimeError("%s [git %s]" % (detail, " ".join(args)))
    return result


def worktree_snapshot(repo):
    """Return (porcelain text, fingerprint of real worktree content).

    Comparing only `git status` text misses repeated edits to the same file:
    " M path" stays identical while the content changes. Hashing the diff
    output makes the debounce observe real content changes.
    """
    status = git(repo, "status", "--porcelain", "--untracked-files=no", check=False)
    if status.returncode != 0:
        raise RuntimeError(status.stderr.strip() or "Cannot read git status")
    diff = git(repo, "diff", "--no-ext-diff", "--binary", check=False)
    staged = git(repo, "diff", "--no-ext-diff", "--binary", "--cached", check=False)
    if diff.returncode != 0 or staged.returncode != 0:
        raise RuntimeError("Cannot compute worktree diff for debounce fingerprint")
    payload = status.stdout + "\x00" + diff.stdout + "\x00" + staged.stdout
    fingerprint = hashlib.sha256(payload.encode("utf-8", "replace")).hexdigest()
    return status.stdout, fingerprint


def validate(repo):
    root = git(repo, "rev-parse", "--show-toplevel").stdout.strip()
    if Path(root).resolve() != repo.resolve():
        raise RuntimeError("Use the repository root: %s" % root)
    # rev-parse works on older Git; `branch --show-current` needs Git >= 2.22.
    branch = git(repo, "rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
    if not branch or branch == "HEAD":
        raise RuntimeError("Detached HEAD is not supported; check out a branch first")
    git_dir = Path(git(repo, "rev-parse", "--git-dir").stdout.strip())
    if not git_dir.is_absolute():
        git_dir = repo / git_dir
    for marker in ("MERGE_HEAD", "REBASE_HEAD", "CHERRY_PICK_HEAD", "rebase-merge", "rebase-apply"):
        if (git_dir / marker).exists():
            raise RuntimeError("Repository is busy (%s); finish that operation first" % marker)
    upstream = git(repo, "rev-parse", "--abbrev-ref", "@{upstream}", check=False)
    if upstream.returncode != 0:
        raise RuntimeError("Current branch has no upstream; push it once with: git push -u origin BRANCH")
    return branch, upstream.stdout.strip(), git_dir


def process_exists(pid):
    if os.name == "nt":
        # use_last_error=True is required for ctypes.get_last_error() to be
        # meaningful; without it an access-denied process looks "dead".
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.OpenProcess.argtypes = [ctypes.c_uint32, ctypes.c_int, ctypes.c_uint32]
        kernel32.OpenProcess.restype = ctypes.c_void_p
        kernel32.CloseHandle.argtypes = [ctypes.c_void_p]
        handle = kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if handle:
            kernel32.CloseHandle(ctypes.c_void_p(handle))
            return True
        return ctypes.get_last_error() == 5  # ERROR_ACCESS_DENIED -> alive
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def write_lock_file(path, pid):
    """Create the lock file with PID already in it (no empty-lock window)."""
    tmp = path.with_name(path.name + ".tmp." + str(os.getpid()))
    with open(str(tmp), "w", encoding="ascii") as handle:
        handle.write(str(pid))
    try:
        os.replace(str(tmp), str(path))
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def acquire_lock(lock):
    """Create a single-instance lock; take over a stale one atomically."""
    for _ in range(10):
        try:
            fd = os.open(str(lock), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.write(fd, str(os.getpid()).encode("ascii"))
            os.close(fd)
            return
        except OSError:
            pass  # lock exists -> inspect below
        try:
            raw = lock.read_text(encoding="ascii").strip()
            pid = int(raw)
        except (ValueError, OSError):
            raise RuntimeError("Invalid lock file: %s. Inspect it before removing manually." % lock)
        if process_exists(pid):
            raise RuntimeError("Another watcher is running (PID %s): %s" % (pid, lock))
        # Stale lock: only take over if its content has not changed meanwhile.
        try:
            if lock.read_text(encoding="ascii").strip() != raw:
                continue
            write_lock_file(lock, os.getpid())
        except (ValueError, OSError):
            continue
        print("[watch] Took over stale lock from stopped PID %s." % pid, flush=True)
        return
    raise RuntimeError("Cannot acquire lock %s after repeated attempts" % lock)


def release_lock(lock):
    """Delete the lock only if it still belongs to this process."""
    try:
        if lock.read_text(encoding="ascii").strip() == str(os.getpid()):
            lock.unlink()
    except (OSError, ValueError):
        pass


def ahead_count(repo):
    """How many local commits are not on the upstream yet."""
    result = git(repo, "rev-list", "--count", "@{upstream}..HEAD", check=False)
    if result.returncode != 0:
        return 0
    try:
        return int(result.stdout.strip() or "0")
    except ValueError:
        return 0


def push_with_retry(repo):
    """Push with bounded retries and exponential backoff."""
    last_error = None
    for attempt in range(1, PUSH_ATTEMPTS + 1):
        try:
            git(repo, "push")
            return
        except RuntimeError as exc:
            last_error = exc
            if attempt < PUSH_ATTEMPTS:
                delay = PUSH_BACKOFF * (2 ** (attempt - 1))
                print("[watch] Push failed (attempt %d/%d): %s; retry in %gs"
                      % (attempt, PUSH_ATTEMPTS, exc, delay), flush=True)
                time.sleep(delay)
    raise last_error


def commit_and_push(repo, push):
    """Stage tracked changes, commit, then push. Return True if a commit was made."""
    status, _ = worktree_snapshot(repo)
    if not status.strip():
        print("[watch] No tracked changes.", flush=True)
        return False
    print("[watch] Tracked changes:\n" + status, flush=True)
    if not push:
        print("[watch] DRY RUN: would stage tracked changes, commit, and push. Use --push to enable.", flush=True)
        return False
    git(repo, "add", "-u")
    staged = git(repo, "diff", "--cached", "--quiet", check=False)
    if staged.returncode == 1:
        message = "auto: Cocos changes " + datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        git(repo, "commit", "-m", message)
        print("[watch] Commit created.", flush=True)
    elif staged.returncode != 0:
        raise RuntimeError("Cannot inspect staged changes")
    return True


def do_push(repo):
    """Push once (with retries) and report; raise on failure."""
    print("[watch] Pushing...", flush=True)
    push_with_retry(repo)
    print("[watch] Push completed.", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Watch tracked Cocos files and auto commit/push after a quiet period")
    parser.add_argument("repo", nargs="?", default=".", help="Repository root (default: current directory)")
    parser.add_argument("--push", action="store_true", help="Actually commit and push; default is dry-run")
    parser.add_argument("--interval", type=float, default=3.0, help="Polling interval in seconds (default: 3)")
    parser.add_argument("--debounce", type=float, default=10.0, help="Quiet period before commit (default: 10)")
    parser.add_argument("--once", action="store_true", help="Process current tracked changes once and exit")
    parser.add_argument("--duration", type=float, default=0.0, metavar="MINUTES", help="Stop automatically after this many minutes (default: no limit)")
    args = parser.parse_args()
    if args.interval < 1 or args.debounce < 3:
        parser.error("--interval must be >= 1 and --debounce must be >= 3")
    if args.duration < 0:
        parser.error("--duration must be >= 0")
    repo = Path(args.repo).expanduser().resolve()
    branch, upstream, git_dir = validate(repo)
    lock = git_dir / "cocos_auto_push.lock"
    acquire_lock(lock)
    print("[watch] Repository: %s\n[watch] Branch: %s -> %s\n[watch] Mode: %s"
          % (repo, branch, upstream, 'PUSH' if args.push else 'DRY RUN'), flush=True)
    if args.duration:
        print("[watch] Auto-stop after: %g minute(s)" % args.duration, flush=True)
    started_at = time.monotonic()
    pending_push = False
    next_retry_at = 0.0
    last_fingerprint = None
    handled_fingerprint = None
    changed_at = None
    try:
        if args.once:
            if commit_and_push(repo, args.push) and args.push:
                do_push(repo)
            return
        while True:
            now = time.monotonic()
            if args.duration and now - started_at >= args.duration * 60:
                print("[watch] Duration reached; stopping automatically.", flush=True)
                break
            # Retry a pending push even when the worktree has no new changes.
            if pending_push and now >= next_retry_at:
                if ahead_count(repo) > 0:
                    try:
                        print("[watch] Retrying pending push...", flush=True)
                        do_push(repo)
                        pending_push = False
                    except RuntimeError as exc:
                        next_retry_at = time.monotonic() + PUSH_RETRY_INTERVAL
                        print("[watch] Pending push still failing: %s" % exc, flush=True)
                else:
                    pending_push = False  # another client pushed it already
            try:
                status, fingerprint = worktree_snapshot(repo)
            except RuntimeError as exc:
                print("[watch] WARN: %s; retrying next tick." % exc, flush=True)
                time.sleep(args.interval)
                continue
            if fingerprint != last_fingerprint:
                last_fingerprint = fingerprint
                changed_at = now
                handled_fingerprint = None  # new content: allow a fresh debounce cycle
                if status.strip():
                    print("[watch] Change detected; waiting for a quiet period...", flush=True)
            if (status.strip() and changed_at is not None
                    and now - changed_at >= args.debounce
                    and fingerprint != handled_fingerprint):
                try:
                    created = commit_and_push(repo, args.push)
                    if created and args.push:
                        try:
                            do_push(repo)
                            pending_push = False
                        except RuntimeError as exc:
                            pending_push = True
                            next_retry_at = time.monotonic() + PUSH_RETRY_INTERVAL
                            print("[watch] Push failed: %s; will retry." % exc, flush=True)
                except RuntimeError as exc:
                    print("[watch] ERROR: %s" % exc, flush=True)
                # Mark this fingerprint handled: dry-run / failed commit leaves
                # the worktree dirty, so without this it would print every tick.
                handled_fingerprint = fingerprint
                # Re-sample after commit so a clean worktree resets the timer.
                try:
                    status2, fingerprint2 = worktree_snapshot(repo)
                except RuntimeError:
                    status2, fingerprint2 = "", last_fingerprint
                last_fingerprint = fingerprint2
                changed_at = now if status2.strip() else None
            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\n[watch] Stopped.", flush=True)
    finally:
        release_lock(lock)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        sys.exit(130)
    except RuntimeError as exc:
        print("ERROR: %s" % exc, file=sys.stderr)
        sys.exit(1)
