"""Members who can sign off on project workflow stages."""
import hashlib
import hmac
import json
import secrets
import uuid
from pathlib import Path

from pydantic import BaseModel, Field

from .file_lock import FileLock, replace_with_retry
from . import db


class ReviewMemberName(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class ReviewMembers:
    def __init__(self, path: Path):
        self.path = path

    def _read(self) -> dict:
        if db.is_enabled():
            return db.load_review_members()
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}

    def list(self) -> list[dict]:
        return [
            {"id": member_id, "name": row["name"], "user_id": row.get("user_id")}
            for member_id, row in self._read().items()
        ]

    def create(self, name: str, user_id: str | None = None) -> dict:
        name = name.strip()
        if not name:
            raise ValueError("A member name is required")
        member_id = uuid.uuid4().hex
        token = f"{member_id}.{secrets.token_urlsafe(32)}"
        digest = hashlib.sha256(token.encode()).hexdigest()
        if db.is_enabled():
            db.create_review_member(member_id, name, digest, user_id)
            return {"id": member_id, "name": name, "token": token, "user_id": user_id}
        with FileLock(self.path.with_suffix(".lock")):
            rows = self._read()
            rows[member_id] = {"name": name, "digest": digest, "user_id": user_id}
            temporary = self.path.with_name(f"{self.path.name}.{member_id}.tmp")
            temporary.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
            replace_with_retry(temporary, self.path)
        return {"id": member_id, "name": name, "token": token, "user_id": user_id}

    def authenticate(self, token: str) -> dict | None:
        member_id, _, _ = token.partition(".")
        row = self._read().get(member_id)
        if row and hmac.compare_digest(row["digest"], hashlib.sha256(token.encode()).hexdigest()):
            return {"id": member_id, "name": row["name"], "user_id": row.get("user_id")}
        return None

    def for_user(self, user_id: str) -> dict | None:
        """The review identity linked to an account, if one exists."""
        if not user_id:
            return None
        for member_id, row in self._read().items():
            if row.get("user_id") == user_id:
                return {"id": member_id, "name": row["name"], "user_id": user_id}
        return None
