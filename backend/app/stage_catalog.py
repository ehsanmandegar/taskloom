"""Shared, persistent definitions of stages available to every project."""
from __future__ import annotations

import json
import os
import re
import uuid
from pathlib import Path

from pydantic import BaseModel, Field, field_validator

from .file_lock import FileLock, replace_with_retry
from . import db
from .stage_defaults import STAGE_DEFAULTS


class StageDefinition(BaseModel):
    id: str = Field(min_length=1, max_length=50, pattern=r"^[a-z][a-z0-9_-]*$")
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=4000)
    report_only: bool = True
    archived: bool = False

    @field_validator("id", "name", "description", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


BUILTIN_STAGES = [
    StageDefinition(id=key, name=name, description=description, report_only=report)
    for key, name, description, report in STAGE_DEFAULTS
]
RESERVED_IDS = {"created", "analyzing", "human_review", "analysis_approved", "backend_running", "n8n_running",
                "frontend_running", "stage_running", "testing", "human_qa", "pending_approval", "revision",
                "blocked", "failed", "done", "project", "default", "backend_review", "frontend_review",
                "qa_review", "analyst_final_review", "po_approval", "constructor", "prototype", "stage_completed",
                "knowledge", "con", "prn", "aux", "nul", *(f"{prefix}{n}" for prefix in ("com", "lpt") for n in range(1, 10))}


def mentioned_custom_roles(rows, text):
    return [row["id"] for row in rows if not row["builtin"] and
            any(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text, re.I)
                for term in (row["id"], row["name"]))]


class StageConflictError(ValueError):
    pass


class StageCatalog:
    def __init__(self, path: Path | None = None):
        self.path = Path(path or os.getenv("TASKLOOM_STAGES_PATH") or "data/stages.json")

    @classmethod
    def for_projects(cls, directory: Path):
        return cls() if Path(directory) == Path("data/projects") else cls(Path(directory).parent / "stages.json")

    def active(self):
        return [row for row in self.list() if not row["archived"]]

    def _custom(self) -> list[StageDefinition]:
        if db.is_enabled():
            # Previously shipped defaults remain available as optional roles.
            builtins = {stage.id for stage in BUILTIN_STAGES}
            return [StageDefinition.model_validate(row) for row in db.list_catalog_stages() if row["id"] not in builtins]
        try:
            return [StageDefinition.model_validate(row) for row in json.loads(self.path.read_text(encoding="utf-8"))]
        except FileNotFoundError:
            return []
        except (OSError, ValueError, TypeError) as exc:
            raise RuntimeError("خواندن فهرست مراحل مشترک ناموفق بود؛ فایل مراحل را بررسی کنید.") from exc

    @staticmethod
    def _builtins():
        return [{**stage.model_dump(), "builtin": True} for stage in BUILTIN_STAGES]

    def list(self) -> list[dict]:
        rows = {row["id"]: row for row in self._builtins()}
        for stage in self._custom():
            rows.setdefault(stage.id, {**stage.model_dump(), "builtin": False})
        return list(rows.values())

    def create(self, stage: StageDefinition) -> dict:
        return self._save(stage, creating=True)

    def update(self, stage: StageDefinition) -> dict:
        return self._save(stage, creating=False)

    def _save(self, stage: StageDefinition, *, creating: bool) -> dict:
        def validate(current):
            existing = next((row for row in current if row["id"] == stage.id), None)
            if not creating and existing is None:
                raise KeyError(stage.id)
            duplicate = any(row["id"] != stage.id and row["name"].casefold() == stage.name.casefold()
                            for row in current)
            if (duplicate or stage.id in {row.id for row in BUILTIN_STAGES}
                    or (creating and (existing is not None or stage.id in RESERVED_IDS))):
                raise StageConflictError("Duplicate or reserved stage identifier or name.")

        if db.is_enabled():
            db.save_custom_stage(stage.model_dump(), creating=creating,
                                 validate=lambda rows: validate([*self._builtins(), *rows]))
        else:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with FileLock(self.path.with_suffix(".lock")):
                current = self.list()
                validate(current)
                rows = {row["id"]: row for row in current if not row["builtin"]}
                rows[stage.id] = stage.model_dump()
                temporary = self.path.with_name(f"{self.path.name}.{uuid.uuid4().hex}.tmp")
                temporary.write_text(json.dumps(list(rows.values()), ensure_ascii=False, indent=2), encoding="utf-8")
                replace_with_retry(temporary, self.path)
        return {**stage.model_dump(), "builtin": False}
