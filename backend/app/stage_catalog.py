"""Shared, persistent definitions of stages available to every project."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

from pydantic import BaseModel, Field, field_validator

from .file_lock import FileLock, replace_with_retry
from . import db


class StageDefinition(BaseModel):
    id: str = Field(min_length=1, max_length=50, pattern=r"^[a-z][a-z0-9_-]*$")
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=4000)
    report_only: bool = True

    @field_validator("id", "name", "description", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


BUILTIN_STAGES = [
    StageDefinition(id="analysis", name="تحلیل", report_only=True),
    StageDefinition(id="backend", name="بک‌اند", report_only=False),
    StageDefinition(id="n8n", name="n8n", report_only=False),
    StageDefinition(id="frontend", name="فرانت‌اند", report_only=False),
    StageDefinition(id="qa", name="کنترل کیفیت", report_only=True),
]
RESERVED_IDS = {"created", "analyzing", "human_review", "analysis_approved", "backend_running", "n8n_running",
                "frontend_running", "stage_running", "testing", "human_qa", "pending_approval", "revision",
                "blocked", "failed", "done", "project", "default", "backend_review", "frontend_review",
                "qa_review", "analyst_final_review", "po_approval"}


class StageConflictError(ValueError):
    pass


class StageCatalog:
    def __init__(self, path: Path):
        self.path = Path(path)

    def _custom(self) -> list[StageDefinition]:
        if db.is_enabled():
            return [StageDefinition.model_validate(row) for row in db.list_custom_stages()]
        try:
            return [StageDefinition.model_validate(row) for row in json.loads(self.path.read_text(encoding="utf-8"))]
        except FileNotFoundError:
            return []
        except (OSError, ValueError, TypeError) as exc:
            raise RuntimeError("خواندن فهرست مراحل مشترک ناموفق بود؛ فایل مراحل را بررسی کنید.") from exc

    def list(self) -> list[dict]:
        return [{**stage.model_dump(), "builtin": builtin}
                for builtin, rows in ((True, BUILTIN_STAGES), (False, self._custom())) for stage in rows]

    def create(self, stage: StageDefinition) -> dict:
        if db.is_enabled():
            current = self.list()
            if stage.id in RESERVED_IDS or any(
                row["id"] == stage.id or row["name"].casefold() == stage.name.casefold() for row in current
            ):
                raise StageConflictError("A stage with this id or name already exists, or the id is reserved.")
            db.create_stage(stage.model_dump())
            return {**stage.model_dump(), "builtin": False}
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with FileLock(self.path.with_suffix(".lock")):
            current = self.list()
            if stage.id in RESERVED_IDS or any(row["id"] == stage.id or row["name"].casefold() == stage.name.casefold() for row in current):
                raise StageConflictError("مرحله‌ای با این شناسه یا نام وجود دارد، یا شناسه رزرو شده است.")
            rows = [row for row in current if not row["builtin"]]
            rows.append(stage.model_dump())
            temporary = self.path.with_name(f"{self.path.name}.{uuid.uuid4().hex}.tmp")
            temporary.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
            replace_with_retry(temporary, self.path)
        return {**stage.model_dump(), "builtin": False}
