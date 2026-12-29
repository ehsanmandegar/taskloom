"""Bounded stage snapshots and read-only comparisons for SDLC agent results."""
from __future__ import annotations

import base64
import difflib
import re
import stat
import subprocess
import zlib
from pathlib import Path

from .models import Change, SDLCProjectConfig, SDLCTask

MAX_BYTES = 256 * 1024
MAX_LINES = 5000
BEFORE_BUDGET = 64 * 1024 * 1024
STORAGE_BUDGET = 2 * 1024 * 1024


def allowed(name: str) -> bool:
    parts = name.lower().split("/")
    return (
        not any(c in name for c in ("\\", ":", "\0"))
        and not any(part in {"", ".", "..", ".git", ".ssh", ".aws", ".gnupg", ".npmrc", ".pypirc",
                             "id_rsa", "id_ed25519", "auth.json", "credentials", "credentials.json",
                             "secrets.json"} or part.startswith(".env") for part in parts)
        and not parts[-1].endswith((".key", ".pem", ".p12", ".pfx", ".jks", ".kdbx"))
    )


def checked_text(data: bytes) -> bytes | str:
    if len(data) > MAX_BYTES:
        return "large"
    if b"\0" in data:
        return "binary"
    try:
        if len(data.decode("utf-8").splitlines()) > MAX_LINES:
            return "large"
    except UnicodeDecodeError:
        return "binary"
    return data


def read_file(root: Path, name: str, budget: int = MAX_BYTES) -> bytes | str:
    if not allowed(name):
        return "protected"
    path = root / name
    try:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink > 1 or path.resolve() != path:
            return "protected"
        if info.st_size > MAX_BYTES:
            return "large"
        if info.st_size > budget:
            return "limit"
        with path.open("rb") as stream:
            return checked_text(stream.read(MAX_BYTES + 1))
    except (OSError, RuntimeError):
        return "unavailable"


def capture_before(root: Path, files: dict[str, tuple[int, int]]) -> dict[str, bytes | str]:
    remaining = BEFORE_BUDGET
    contents = {}
    for name, (_, size) in files.items():
        if size > MAX_BYTES:
            contents[name] = "large"
            continue
        if size > remaining:
            contents[name] = "limit"
            continue
        data = read_file(root, name, remaining)
        contents[name] = data
        if isinstance(data, bytes):
            remaining -= len(data)
    return contents


def attach_snapshots(root: Path, contents: dict[str, bytes | str], changes: list[Change]) -> None:
    remaining = STORAGE_BUDGET
    for change in changes:
        before = b"" if change.kind == "created" else contents[change.file]
        after = b"" if change.kind == "deleted" else read_file(root, change.file)
        if isinstance(before, str) or isinstance(after, str):
            change.diff_snapshot = before if isinstance(before, str) else after
            continue
        # Both texts were checked for NUL. Keep the two sides together across task saves.
        packed = base64.b64encode(zlib.compress(before + b"\0" + after)).decode("ascii")
        if len(packed) > remaining:
            change.diff_snapshot = "limit"
        else:
            change.diff_snapshot = "v1:" + packed
            remaining -= len(packed)


def _git(root: Path, *args: str) -> bytes:
    return subprocess.run(["git", "--no-lazy-fetch", *args], cwd=root, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, check=True, timeout=5).stdout


def _blob(root: Path, sha: str, name: str) -> bytes | str:
    if not re.fullmatch(r"[a-fA-F0-9]{40}|[a-fA-F0-9]{64}", sha):
        return "unavailable"
    spec = f"{sha}:{name}"
    if int(_git(root, "cat-file", "-s", spec)) > MAX_BYTES:
        return "large"
    return checked_text(_git(root, "cat-file", "blob", spec))


def legacy_pair(task: SDLCTask, project: SDLCProjectConfig, stage: str, change: Change):
    """Older results have only filenames. Use the task's Git range, never an unrelated checkout."""
    stage_path = project.stage_path(stage)
    if not stage_path:
        return None
    workdir = Path(stage_path).expanduser().resolve()
    from .sdlc_git import repo_key
    for root in (workdir, *workdir.parents):
        repo = task.repos.get(repo_key(task, root, stage))
        if not repo:
            continue
        name = (workdir.relative_to(root) / change.file).as_posix()
        if not allowed(name):
            return None
        before = b"" if change.kind == "created" else _blob(root, repo.base_commit_sha, name)
        if change.kind == "deleted":
            after = b""
        elif repo.commit_sha:
            after = _blob(root, repo.commit_sha, name)
        else:
            tree = Path(repo.worktree_path or root).resolve()
            if _git(tree, "branch", "--show-current").decode().strip() != repo.branch:
                return None
            after = read_file(tree, name)
        return before, after
    return None


def comparison(task: SDLCTask, stage: str, change: Change, project: SDLCProjectConfig | None) -> dict:
    snapshot = change.diff_snapshot
    if not allowed(change.file):
        return {"reason": "protected"}
    try:
        if snapshot.startswith("v1:"):
            decoder = zlib.decompressobj()
            raw = decoder.decompress(base64.b64decode(snapshot[3:]), 2 * MAX_BYTES + 2)
            if not decoder.eof:
                return {"reason": "unavailable"}
            before, after = raw.split(b"\0", 1)
        elif snapshot:
            return {"reason": snapshot if snapshot in {"protected", "binary", "large", "limit"} else "unavailable"}
        elif project and (pair := legacy_pair(task, project, stage, change)):
            before, after = pair
        else:
            return {"reason": "unavailable"}
        if isinstance(before, str) or isinstance(after, str):
            return {"reason": before if isinstance(before, str) else after}

        def lines(data):
            return data.decode("utf-8").replace("\r\n", "\n").splitlines(keepends=True)

        left, right = lines(before), lines(after)
        return {
            "file": change.file, "kind": change.kind, "source": "stage" if snapshot else "git",
            "before": left, "after": right,
            "blocks": difflib.SequenceMatcher(None, left, right).get_opcodes(),
        }
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, zlib.error):
        return {"reason": "unavailable"}
