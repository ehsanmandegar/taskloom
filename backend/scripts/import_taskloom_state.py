"""Copy local Taskloom runs and SDLC tasks into the shared database.

Run with the application virtualenv:
    .venv/Scripts/python.exe backend/scripts/import_taskloom_state.py
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app import db  # noqa: E402


def sessions_path() -> Path:
    raw = os.getenv("TASKLOOM_SESSIONS_PATH")
    return Path(raw).expanduser() if raw else Path.home() / ".taskloom" / "sessions.json"


def import_runs() -> int:
    path = sessions_path()
    if not path.exists():
        return 0
    payloads = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payloads, dict):
        raise SystemExit(f"Unexpected sessions file: {path}")
    db.save_tasks(payloads)
    return len(payloads)


def import_sdlc_tasks() -> int:
    count = 0
    for task_file in sorted((ROOT / "data" / "tasks").glob("*/task.json")):
        try:
            payload = json.loads(task_file.read_text(encoding="utf-8"))
            task_id = payload["base_task"]["task_id"]
        except (OSError, ValueError, KeyError) as exc:
            print(f"skip {task_file}: {exc}", file=sys.stderr)
            continue
        db.save_sdlc_task(task_id, payload, None)
        count += 1
    return count


def main() -> int:
    os.environ.setdefault("TASKLOOM_STORAGE", "postgres")
    if not db.is_enabled():
        print("Set TASKLOOM_STORAGE=postgres (or add it to .env) before importing", file=sys.stderr)
        return 2
    db.ensure_schema()
    result = {"runs": import_runs(), "sdlc_tasks": import_sdlc_tasks()}
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
