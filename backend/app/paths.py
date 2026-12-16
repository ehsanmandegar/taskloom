"""Machine-local project paths.

The shared database must stay portable: project, stage and knowledge paths are
stored relative to one workspace root.  Each computer keeps that root locally,
either in ``~/.taskloom/workspace.json`` or in ``TASKLOOM_WORKSPACE_ROOT``.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

DEFAULT_WORKSPACE_ROOT = Path.home() / "taskloom-projects"
ENV_ROOT = "TASKLOOM_WORKSPACE_ROOT"
ENV_SETTINGS = "TASKLOOM_WORKSPACE_SETTINGS"


def settings_path() -> Path:
    configured = os.getenv(ENV_SETTINGS)
    return Path(configured).expanduser() if configured else Path.home() / ".taskloom" / "workspace.json"


def _file_root() -> str:
    path = settings_path()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError, ValueError):
        return ""
    value = data.get("workspace_root") if isinstance(data, dict) else ""
    return value.strip() if isinstance(value, str) else ""


def _root_source() -> str:
    if (os.getenv(ENV_ROOT) or "").strip():
        return "env"
    return "file" if _file_root() else "default"


def workspace_root() -> Path:
    configured = (os.getenv(ENV_ROOT) or "").strip()
    value = configured or _file_root()
    root = Path(value).expanduser() if value else DEFAULT_WORKSPACE_ROOT
    return root.resolve()


def workspace_root_info() -> dict[str, str]:
    return {
        "workspace_root": str(workspace_root()),
        "source": _root_source(),
        "settings_path": str(settings_path()),
    }


def save_workspace_root(value: str) -> Path:
    value = (value or "").strip()
    if not value:
        raise ValueError("Workspace root cannot be empty")
    root = Path(value).expanduser()
    if not root.is_absolute():
        raise ValueError("Workspace root must be an absolute path")
    root = root.resolve()
    root.mkdir(parents=True, exist_ok=True)
    path = settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps({"workspace_root": str(root)}, indent=2), encoding="utf-8")
    temporary.replace(path)
    return root


def resolve(value: str) -> str:
    """Make one stored path absolute using this machine's workspace root."""
    value = (value or "").strip()
    if not value:
        return ""
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = workspace_root() / path
    return str(path.resolve())


def portable(value: str) -> str:
    """Turn an absolute path inside the workspace root into a portable relative path."""
    value = (value or "").strip()
    if not value:
        return ""
    path = Path(value).expanduser()
    if not path.is_absolute():
        return path.as_posix()
    resolved = path.resolve()
    root = workspace_root()
    try:
        relative = resolved.relative_to(root)
        return relative.as_posix() if str(relative) != "." else "."
    except ValueError:
        pass
    # Windows paths are case-insensitive; relative_to() compares text.
    value_norm = os.path.normcase(str(resolved))
    root_norm = os.path.normcase(str(root))
    if value_norm == root_norm:
        return "."
    prefix = root_norm + os.sep
    if value_norm.startswith(prefix):
        relative = str(resolved)[len(str(root)) + 1:]
        return Path(relative).as_posix()
    return str(resolved)
