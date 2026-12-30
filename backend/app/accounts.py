"""Users, teams, roles and project/stage RBAC for Taskloom.

The first phase keeps three identities deliberately separate:

* a normal member sees the SDLC dashboard and can answer human reviews;
* a team admin also manages the team's members, roles and scopes;
* a system super admin creates teams and their owners through the API.

Passwords never leave this module. Sessions are opaque Bearer tokens whose
SHA-256 hash is stored, so a leaked database dump cannot be replayed directly.
The same API works with PostgreSQL (``TASKLOOM_STORAGE=postgres``) and with the
file storage the test suite uses.
"""
from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
from typing import Any, Literal
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from . import live, db
from .file_lock import FileLock, replace_with_retry
from .review_members import ReviewMembers
from .stage_catalog import StageCatalog


router = APIRouter(prefix="/api", tags=["accounts"])

USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$")
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,79}$")
MIN_PASSWORD_LENGTH = 8
PASSWORD_ITERATIONS = 390_000
DEFAULT_SESSION_HOURS = 12


PERMISSION_CATALOG: list[dict[str, str]] = [
    {"key": "sdlc.view", "label": "مشاهده پنل SDLC", "description": "دیدن پروژه‌ها و تسک‌های SDLC", "category": "sdlc"},
    {"key": "sdlc.create_tasks", "label": "ایجاد تسک SDLC", "description": "ساخت تسک جدید در پروژه", "category": "sdlc"},
    {"key": "sdlc.transition_tasks", "label": "تغییر مرحله تسک", "description": "انتقال تسک بین مراحل SDLC", "category": "sdlc"},
    {"key": "sdlc.manage_projects", "label": "مدیریت پروژه", "description": "ایجاد و ویرایش تنظیمات پروژه SDLC", "category": "sdlc"},
    {"key": "human_review.respond", "label": "پاسخ به بازبینی مرحله", "description": "تأیید یا درخواست اصلاح بازبینی مرحله", "category": "review"},
    {"key": "human_intervention.respond", "label": "پاسخ به درخواست انسانی", "description": "پاسخ به سؤال یا توقف عامل", "category": "review"},
    {"key": "team.members.manage", "label": "مدیریت اعضا", "description": "افزودن و ویرایش اعضای تیم", "category": "team"},
    {"key": "team.roles.manage", "label": "مدیریت نقش‌ها", "description": "تعریف نقش و دسترسی‌های تیم", "category": "team"},
    {"key": "team.projects.manage", "label": "مدیریت پروژه‌های تیم", "description": "اتصال پروژه به تیم", "category": "team"},
    {"key": "team.settings.manage", "label": "مدیریت تنظیمات تیم", "description": "ویرایش مشخصات تیم", "category": "team"},
    {"key": "release.manage", "label": "مدیریت انتشار", "description": "تأیید و انتشار نسخه", "category": "release"},
]
PERMISSION_KEYS = {row["key"] for row in PERMISSION_CATALOG}

SYSTEM_ROLE_PERMISSIONS: dict[str, list[str]] = {
    "team_admin": sorted(PERMISSION_KEYS),
    "analyst": ["sdlc.view", "sdlc.create_tasks"],
    "member": ["sdlc.view", "human_review.respond", "human_intervention.respond"],
    "reviewer": ["sdlc.view", "human_review.respond", "human_intervention.respond"],
    "project_manager": [
        "sdlc.view", "sdlc.create_tasks", "sdlc.transition_tasks", "sdlc.manage_projects",
        "human_review.respond", "human_intervention.respond",
    ],
}


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=500)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=500)
    new_password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=500)


class AdminUserRequest(BaseModel):
    username: str
    display_name: str = Field(default="", max_length=200)
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=500)
    is_super_admin: bool = False


class AdminUserPatch(BaseModel):
    username: str | None = None
    display_name: str | None = Field(default=None, max_length=200)
    is_active: bool | None = None


class AdminTeamRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    slug: str
    description: str = Field(default="", max_length=2000)
    owner_user_id: str | None = None
    owner_username: str | None = None
    owner_display_name: str = Field(default="", max_length=200)
    owner_password: str | None = None


class AdminOwnerRequest(BaseModel):
    user_id: str


class PasswordResetRequest(BaseModel):
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=500)


class TeamMemberRequest(BaseModel):
    username: str
    display_name: str = Field(default="", max_length=200)
    password: str | None = Field(default=None, min_length=MIN_PASSWORD_LENGTH, max_length=500)
    membership_role: Literal["team_admin", "member"] = "member"
    role_id: str | None = None
    grant_default_role: bool = True

    @field_validator("password", mode="before")
    @classmethod
    def _blank_password_is_none(cls, value: Any) -> Any:
        if value == "":
            return None
        return value


class TeamMemberPatch(BaseModel):
    membership_role: Literal["team_admin", "member"] | None = None
    is_active: bool | None = None


class TeamPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)


class RoleRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=2000)


class RolePermissionsRequest(BaseModel):
    permissions: list[str] = Field(default_factory=list, max_length=100)


class AssignmentRequest(BaseModel):
    user_id: str
    role_id: str
    project_id: str | None = Field(default=None, max_length=100)
    stage_id: str | None = Field(default=None, max_length=50)


class TeamProjectRequest(BaseModel):
    project_id: str = Field(min_length=1, max_length=100)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).isoformat()
    return str(value)


def _clean_row(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if row is None:
        return None
    cleaned = dict(row)
    for key, value in list(cleaned.items()):
        if isinstance(value, (datetime, uuid.UUID)):
            cleaned[key] = _iso(value) if isinstance(value, datetime) else str(value)
    return cleaned


def _clean_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [_clean_row(row) or {} for row in rows]


def _normalize_username(value: str) -> str:
    username = value.strip().lower()
    if not USERNAME_RE.fullmatch(username):
        raise ValueError("نام کاربری باید ۳ تا ۸۰ نویسهٔ لاتین باشد و با حرف یا رقم شروع شود.")
    return username


def _validate_password(value: str) -> str:
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"رمز عبور باید حداقل {MIN_PASSWORD_LENGTH} نویسه باشد.")
    return value


def _validate_slug(value: str) -> str:
    slug = value.strip().lower()
    if not SLUG_RE.fullmatch(slug):
        raise ValueError("شناسهٔ تیم باید فقط شامل حروف کوچک لاتین، رقم و خط تیره باشد.")
    return slug


def hash_password(password: str) -> str:
    password = _validate_password(password)
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS)
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations))
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _session_hours() -> int:
    try:
        return max(1, min(24 * 30, int(os.getenv("TASKLOOM_SESSION_HOURS", str(DEFAULT_SESSION_HOURS)))))
    except ValueError:
        return DEFAULT_SESSION_HOURS


def _auth_path() -> Path:
    configured = os.getenv("TASKLOOM_AUTH_PATH")
    return Path(configured).expanduser() if configured else Path("data/auth.json")


def _review_members_path() -> Path:
    configured = os.getenv("TASKLOOM_REVIEW_MEMBERS_PATH")
    return Path(configured).expanduser() if configured else Path("data/review-members.json")


def _projects_path() -> Path:
    configured = os.getenv("TASKLOOM_PROJECTS_PATH")
    return Path(configured).expanduser() if configured else Path("data/projects")


def _empty_state() -> dict[str, Any]:
    return {
        "users": {},
        "teams": {},
        "memberships": [],
        "team_projects": [],
        "roles": {},
        "role_permissions": {},
        "assignments": [],
        "sessions": {},
        "conversation_preferences": {},
        "audit": [],
    }


def _read_file_state() -> dict[str, Any]:
    path = _auth_path()
    if not path.exists():
        return _empty_state()
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(500, f"خواندن ذخیره‌گاه کاربران ناموفق بود: {exc}") from exc
    base = _empty_state()
    for key, fallback in base.items():
        if not isinstance(state.get(key), type(fallback)):
            state[key] = fallback
    return state


def _write_file_state(state: dict[str, Any]) -> None:
    path = _auth_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f"{path.name}.{uuid.uuid4().hex}.tmp")
    temporary.write_text(json.dumps(state, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    replace_with_retry(temporary, path)


def _file_read(reader):
    path = _auth_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with FileLock(path.with_suffix(".lock")):
        return reader(_read_file_state())


def _file_write(writer):
    path = _auth_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with FileLock(path.with_suffix(".lock")):
        state = _read_file_state()
        result = writer(state)
        _write_file_state(state)
        return result


def _db_rows(sql: str, params: tuple[Any, ...] = (), *, write: bool = False) -> list[dict[str, Any]]:
    return _clean_rows(db.query_all(sql, params, write=write))


def _db_row(sql: str, params: tuple[Any, ...] = (), *, write: bool = False) -> dict[str, Any] | None:
    return _clean_row(db.query_one(sql, params, write=write))


def _audit(actor_user_id: str | None, team_id: str | None, action: str,
           target_type: str = "", target_id: str = "", detail: dict[str, Any] | None = None) -> None:
    detail = detail or {}
    if db.is_enabled():
        db.execute(
            "INSERT INTO auth_audit_log (actor_user_id, team_id, action, target_type, target_id, detail) "
            "VALUES (%s, %s, %s, %s, %s, %s::jsonb)",
            (actor_user_id, team_id, action, target_type, target_id, json.dumps(detail, ensure_ascii=False)),
        )
        if action != "login":
            live.publish("access", team=team_id, owner=target_id if target_type == "user" else "")
        return
    def write(state):
        state["audit"].append({
            "actor_user_id": actor_user_id,
            "team_id": team_id,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "detail": detail,
            "created_at": _iso(_now()),
        })
        state["audit"] = state["audit"][-1000:]
    _file_write(write)
    if action != "login":
        live.publish("access", team=team_id, owner=target_id if target_type == "user" else "")


def _public_user(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    clean = _clean_row(row) or {}
    clean.pop("password_hash", None)
    return clean


def get_user(user_id: str | None) -> dict[str, Any] | None:
    if not user_id:
        return None
    if db.is_enabled():
        return _db_row("SELECT * FROM app_users WHERE id = %s", (user_id,))
    def read(state):
        row = state["users"].get(user_id)
        return deepcopy(row) if row else None
    return _file_read(read)


def get_user_by_username(username: str) -> dict[str, Any] | None:
    username = _normalize_username(username)
    if db.is_enabled():
        return _db_row("SELECT * FROM app_users WHERE username = %s", (username,))
    def read(state):
        for row in state["users"].values():
            if row.get("username") == username:
                return deepcopy(row)
        return None
    return _file_read(read)


def list_users() -> list[dict[str, Any]]:
    if db.is_enabled():
        return [_public_user(row) or {} for row in _db_rows("SELECT * FROM app_users ORDER BY username")]
    def read(state):
        return [_public_user(row) or {} for row in sorted(state["users"].values(), key=lambda item: item.get("username", ""))]
    return _file_read(read)


def _insert_user(username: str, display_name: str, password: str, *,
                 is_super_admin: bool = False, created_by: str | None = None,
                 must_change_password: bool = True) -> dict[str, Any]:
    username = _normalize_username(username)
    password_hash = hash_password(password)
    user_id = str(uuid.uuid4())
    now = _now()
    if get_user_by_username(username):
        raise HTTPException(409, "این نام کاربری قبلاً ثبت شده است.")
    if db.is_enabled():
        row = _db_row(
            "INSERT INTO app_users (id, username, display_name, password_hash, is_super_admin, "
            "must_change_password, created_by, created_at, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (user_id, username, display_name.strip(), password_hash, is_super_admin,
             must_change_password, created_by, now, now), write=True,
        )
        return row or {}
    def write(state):
        if any(row.get("username") == username for row in state["users"].values()):
            raise HTTPException(409, "این نام کاربری قبلاً ثبت شده است.")
        state["users"][user_id] = {
            "id": user_id,
            "username": username,
            "display_name": display_name.strip(),
            "password_hash": password_hash,
            "is_active": True,
            "is_super_admin": is_super_admin,
            "must_change_password": must_change_password,
            "created_by": created_by,
            "last_login_at": None,
            "created_at": _iso(now),
            "updated_at": _iso(now),
        }
        return deepcopy(state["users"][user_id])
    return _file_write(write)


def set_user_password(user_id: str, password: str, *, must_change_password: bool = False) -> None:
    password_hash = hash_password(password)
    now = _now()
    if db.is_enabled():
        db.execute(
            "UPDATE app_users SET password_hash = %s, must_change_password = %s, updated_at = %s WHERE id = %s",
            (password_hash, must_change_password, now, user_id),
        )
        return
    def write(state):
        row = state["users"].get(user_id)
        if not row:
            raise HTTPException(404, "کاربر پیدا نشد.")
        row["password_hash"] = password_hash
        row["must_change_password"] = must_change_password
        row["updated_at"] = _iso(now)
    _file_write(write)


def set_user_active(user_id: str, active: bool) -> None:
    now = _now()
    if db.is_enabled():
        db.execute("UPDATE app_users SET is_active = %s, updated_at = %s WHERE id = %s", (active, now, user_id))
        return
    def write(state):
        if user_id not in state["users"]:
            raise HTTPException(404, "کاربر پیدا نشد.")
        state["users"][user_id]["is_active"] = active
        state["users"][user_id]["updated_at"] = _iso(now)
    _file_write(write)


def _update_user(user_id: str, *, username: str | None = None, display_name: str | None = None,
                 is_active: bool | None = None) -> dict[str, Any]:
    cleaned_username = _normalize_username(username) if username is not None else None
    if cleaned_username is not None:
        existing = get_user_by_username(cleaned_username)
        if existing and existing.get("id") != user_id:
            raise HTTPException(409, "این نام کاربری قبلاً ثبت شده است.")
    cleaned_display_name = display_name.strip() if display_name is not None else None
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "UPDATE app_users SET username = COALESCE(%s, username), "
            "display_name = COALESCE(%s, display_name), is_active = COALESCE(%s, is_active), "
            "updated_at = %s WHERE id = %s RETURNING *",
            (cleaned_username, cleaned_display_name, is_active, now, user_id), write=True,
        )
        if not row:
            raise HTTPException(404, "کاربر پیدا نشد.")
        return row
    def write(state):
        row = state["users"].get(user_id)
        if not row:
            raise HTTPException(404, "کاربر پیدا نشد.")
        if cleaned_username is not None:
            for other_id, other in state["users"].items():
                if other_id != user_id and other.get("username") == cleaned_username:
                    raise HTTPException(409, "این نام کاربری قبلاً ثبت شده است.")
            row["username"] = cleaned_username
        if cleaned_display_name is not None:
            row["display_name"] = cleaned_display_name
        if is_active is not None:
            row["is_active"] = is_active
        row["updated_at"] = _iso(now)
        return deepcopy(row)
    return _file_write(write)


def _touch_login(user_id: str) -> None:
    now = _now()
    if db.is_enabled():
        db.execute("UPDATE app_users SET last_login_at = %s, updated_at = %s WHERE id = %s", (now, now, user_id))
        return
    def write(state):
        if user_id in state["users"]:
            state["users"][user_id]["last_login_at"] = _iso(now)
            state["users"][user_id]["updated_at"] = _iso(now)
    _file_write(write)


def list_team_memberships(user_id: str) -> list[dict[str, Any]]:
    if db.is_enabled():
        return _db_rows(
            "SELECT tm.team_id, tm.user_id, tm.membership_role, t.name AS team_name, t.slug, t.is_active "
            "FROM team_members tm JOIN teams t ON t.id = tm.team_id "
            "WHERE tm.user_id = %s AND t.is_active ORDER BY t.name",
            (user_id,),
        )
    def read(state):
        rows = []
        for membership in state["memberships"]:
            if membership.get("user_id") != user_id:
                continue
            team = state["teams"].get(membership.get("team_id")) or {}
            if not team.get("is_active", True):
                continue
            rows.append({**deepcopy(membership), "team_name": team.get("name", ""), "slug": team.get("slug", "")})
        return sorted(rows, key=lambda row: row.get("team_name", ""))
    return _file_read(read)


def get_membership(team_id: str, user_id: str) -> dict[str, Any] | None:
    if db.is_enabled():
        return _db_row("SELECT * FROM team_members WHERE team_id = %s AND user_id = %s", (team_id, user_id))
    def read(state):
        for membership in state["memberships"]:
            if membership.get("team_id") == team_id and membership.get("user_id") == user_id:
                return deepcopy(membership)
        return None
    return _file_read(read)


def upsert_membership(team_id: str, user_id: str, membership_role: str,
                      created_by: str | None = None) -> dict[str, Any]:
    if membership_role not in {"team_admin", "member"}:
        raise HTTPException(422, "نقش عضویت نامعتبر است.")
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "INSERT INTO team_members (team_id, user_id, membership_role, created_by, created_at, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (team_id, user_id) DO UPDATE SET membership_role = EXCLUDED.membership_role, updated_at = now() "
            "RETURNING *",
            (team_id, user_id, membership_role, created_by, now, now), write=True,
        )
        return row or {}
    def write(state):
        for membership in state["memberships"]:
            if membership.get("team_id") == team_id and membership.get("user_id") == user_id:
                membership["membership_role"] = membership_role
                membership["updated_at"] = _iso(now)
                return deepcopy(membership)
        membership = {
            "team_id": team_id, "user_id": user_id, "membership_role": membership_role,
            "created_by": created_by, "created_at": _iso(now), "updated_at": _iso(now),
        }
        state["memberships"].append(membership)
        return deepcopy(membership)
    return _file_write(write)


def _team_members(team_id: str) -> list[dict[str, Any]]:
    if db.is_enabled():
        return _db_rows(
            "SELECT tm.team_id, tm.user_id, tm.membership_role, tm.created_at, tm.updated_at, "
            "u.username, u.display_name, u.is_active, u.must_change_password, u.last_login_at "
            "FROM team_members tm JOIN app_users u ON u.id = tm.user_id "
            "WHERE tm.team_id = %s ORDER BY u.username",
            (team_id,),
        )
    def read(state):
        rows = []
        for membership in state["memberships"]:
            if membership.get("team_id") != team_id:
                continue
            user = state["users"].get(membership.get("user_id")) or {}
            rows.append({
                **deepcopy(membership),
                "username": user.get("username", ""),
                "display_name": user.get("display_name", ""),
                "is_active": user.get("is_active", True),
                "must_change_password": user.get("must_change_password", False),
                "last_login_at": user.get("last_login_at"),
            })
        return sorted(rows, key=lambda row: row.get("username", ""))
    return _file_read(read)


def _team(team_id: str) -> dict[str, Any] | None:
    if db.is_enabled():
        return _db_row("SELECT * FROM teams WHERE id = %s", (team_id,))
    def read(state):
        row = state["teams"].get(team_id)
        return deepcopy(row) if row else None
    return _file_read(read)


def get_team(team_id: str) -> dict[str, Any] | None:
    """Return a team by id for server-side sharing validation."""
    return _team(team_id)


def _team_by_slug(slug: str) -> dict[str, Any] | None:
    if db.is_enabled():
        return _db_row("SELECT * FROM teams WHERE slug = %s", (slug,))
    def read(state):
        for row in state["teams"].values():
            if row.get("slug") == slug:
                return deepcopy(row)
        return None
    return _file_read(read)


def _insert_team(name: str, slug: str, description: str, owner_user_id: str,
                 created_by: str | None) -> dict[str, Any]:
    slug = _validate_slug(slug)
    if _team_by_slug(slug):
        raise HTTPException(409, "این شناسهٔ تیم قبلاً استفاده شده است.")
    team_id = str(uuid.uuid4())
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "INSERT INTO teams (id, name, slug, description, owner_user_id, created_by, created_at, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (team_id, name.strip(), slug, description.strip(), owner_user_id, created_by, now, now), write=True,
        )
        return row or {}
    def write(state):
        state["teams"][team_id] = {
            "id": team_id, "name": name.strip(), "slug": slug, "description": description.strip(),
            "owner_user_id": owner_user_id, "is_active": True, "created_by": created_by,
            "created_at": _iso(now), "updated_at": _iso(now),
        }
        return deepcopy(state["teams"][team_id])
    return _file_write(write)


def _update_team(team_id: str, *, name: str | None = None, description: str | None = None,
                 owner_user_id: str | None = None) -> dict[str, Any]:
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "UPDATE teams SET name = COALESCE(%s, name), description = COALESCE(%s, description), "
            "owner_user_id = COALESCE(%s, owner_user_id), updated_at = %s WHERE id = %s RETURNING *",
            (name, description, owner_user_id, now, team_id), write=True,
        )
        if not row:
            raise HTTPException(404, "تیم پیدا نشد.")
        return row
    def write(state):
        team = state["teams"].get(team_id)
        if not team:
            raise HTTPException(404, "تیم پیدا نشد.")
        if name is not None:
            team["name"] = name.strip()
        if description is not None:
            team["description"] = description.strip()
        if owner_user_id is not None:
            team["owner_user_id"] = owner_user_id
        team["updated_at"] = _iso(now)
        return deepcopy(team)
    return _file_write(write)


_TEAM_LIST_SELECT = (
    "SELECT t.*, u.username AS owner_username, "
    "COALESCE(NULLIF(u.display_name, ''), u.username) AS owner_display_name "
    "FROM teams t LEFT JOIN app_users u ON u.id = t.owner_user_id "
)


def _team_with_owner(team: dict[str, Any], users_by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    owner = users_by_id.get(team.get("owner_user_id") or "") or {}
    username = owner.get("username")
    return {
        **team,
        "owner_username": username,
        "owner_display_name": owner.get("display_name") or username,
    }


def _list_teams_for_user(user: dict[str, Any]) -> list[dict[str, Any]]:
    if user.get("is_super_admin"):
        if db.is_enabled():
            return _db_rows(_TEAM_LIST_SELECT + "ORDER BY t.name")
        def read_all(state):
            users = state["users"]
            return [
                _team_with_owner(deepcopy(row), users)
                for row in sorted(state["teams"].values(), key=lambda item: item.get("name", ""))
            ]
        return _file_read(read_all)
    if db.is_enabled():
        return _db_rows(
            _TEAM_LIST_SELECT +
            "JOIN team_members tm ON tm.team_id = t.id "
            "WHERE tm.user_id = %s AND tm.membership_role = 'team_admin' AND t.is_active = true ORDER BY t.name",
            (user["id"],),
        )
    def read(state):
        rows = []
        users = state["users"]
        for membership in state["memberships"]:
            if membership.get("user_id") != user["id"] or membership.get("membership_role") != "team_admin":
                continue
            team = state["teams"].get(membership.get("team_id"))
            if team and team.get("is_active", True):
                rows.append({**_team_with_owner(deepcopy(team), users), "membership_role": "team_admin"})
        return sorted(rows, key=lambda row: row.get("name", ""))
    return _file_read(read)


def _project_exists(project_id: str) -> bool:
    if db.is_enabled():
        return bool(_db_row("SELECT id FROM projects WHERE id = %s", (project_id,)))
    return (_projects_path() / f"{project_id}.json").is_file()


def _project_team(project_id: str) -> str | None:
    if db.is_enabled():
        row = _db_row("SELECT team_id FROM team_projects WHERE project_id = %s", (project_id,))
        return row.get("team_id") if row else None
    def read(state):
        for link in state["team_projects"]:
            if link.get("project_id") == project_id:
                return link.get("team_id")
        return None
    return _file_read(read)


def _list_team_projects(team_id: str) -> list[dict[str, Any]]:
    if db.is_enabled():
        return _db_rows(
            "SELECT tp.project_id, p.name AS project_name, tp.created_at FROM team_projects tp "
            "LEFT JOIN projects p ON p.id = tp.project_id WHERE tp.team_id = %s ORDER BY tp.project_id",
            (team_id,),
        )
    def read(state):
        return [
            {"team_id": link.get("team_id"), "project_id": link.get("project_id"), "created_at": link.get("created_at")}
            for link in state["team_projects"] if link.get("team_id") == team_id
        ]
    return _file_read(read)


def _link_project(team_id: str, project_id: str) -> dict[str, Any]:
    if not _project_exists(project_id):
        raise HTTPException(404, "پروژه پیدا نشد.")
    existing_team = _project_team(project_id)
    if existing_team and existing_team != team_id:
        raise HTTPException(409, "این پروژه قبلاً به تیم دیگری متصل شده است.")
    if existing_team == team_id:
        return {"team_id": team_id, "project_id": project_id}
    now = _now()
    if db.is_enabled():
        inserted = db.query_one(
            "INSERT INTO team_projects (team_id, project_id, created_at) VALUES (%s, %s, %s) "
            "ON CONFLICT (project_id) DO NOTHING RETURNING project_id",
            (team_id, project_id, now), write=True,
        )
        if not inserted and _project_team(project_id) != team_id:
            raise HTTPException(409, "Project already assigned.")
        return {"team_id": team_id, "project_id": project_id}
    def write(state):
        if any(link.get("project_id") == project_id for link in state["team_projects"]):
            raise HTTPException(409, "این پروژه قبلاً به تیم دیگری متصل شده است.")
        state["team_projects"].append({"team_id": team_id, "project_id": project_id, "created_at": _iso(now)})
        return {"team_id": team_id, "project_id": project_id}
    return _file_write(write)


def _unlink_project(team_id: str, project_id: str) -> None:
    if db.is_enabled():
        db.execute("DELETE FROM team_projects WHERE team_id = %s AND project_id = %s", (team_id, project_id))
        return
    def write(state):
        state["team_projects"][:] = [
            link for link in state["team_projects"]
            if not (link.get("team_id") == team_id and link.get("project_id") == project_id)
        ]
    _file_write(write)


def _list_roles(team_id: str) -> list[dict[str, Any]]:
    if db.is_enabled():
        roles = _db_rows("SELECT * FROM access_roles WHERE team_id = %s ORDER BY is_system DESC, name", (team_id,))
        permissions = _db_rows(
            "SELECT rp.role_id, rp.permission_key FROM role_permissions rp "
            "JOIN access_roles r ON r.id = rp.role_id WHERE r.team_id = %s", (team_id,),
        )
        by_role: dict[str, list[str]] = {}
        for row in permissions:
            by_role.setdefault(row["role_id"], []).append(row["permission_key"])
        for role in roles:
            role["permissions"] = sorted(by_role.get(role["id"], []))
        return roles
    def read(state):
        rows = []
        for role in state["roles"].values():
            if role.get("team_id") != team_id:
                continue
            rows.append({**deepcopy(role), "permissions": sorted(state["role_permissions"].get(role["id"], []))})
        return sorted(rows, key=lambda row: (not row.get("is_system", False), row.get("name", "")))
    return _file_read(read)


def _role(team_id: str, role_id: str) -> dict[str, Any] | None:
    if db.is_enabled():
        return _db_row("SELECT * FROM access_roles WHERE team_id = %s AND id = %s", (team_id, role_id))
    def read(state):
        row = state["roles"].get(role_id)
        return deepcopy(row) if row and row.get("team_id") == team_id else None
    return _file_read(read)


def _role_by_name(team_id: str, name: str) -> dict[str, Any] | None:
    if db.is_enabled():
        return _db_row("SELECT * FROM access_roles WHERE team_id = %s AND name = %s", (team_id, name))
    def read(state):
        for row in state["roles"].values():
            if row.get("team_id") == team_id and row.get("name") == name:
                return deepcopy(row)
        return None
    return _file_read(read)


def _insert_role(team_id: str, name: str, description: str, *, is_system: bool = False,
                 created_by: str | None = None) -> dict[str, Any]:
    if _role_by_name(team_id, name):
        raise HTTPException(409, "نقشی با این نام در تیم وجود دارد.")
    role_id = str(uuid.uuid4())
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "INSERT INTO access_roles (id, team_id, name, description, is_system, created_by, created_at, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (role_id, team_id, name.strip(), description.strip(), is_system, created_by, now, now), write=True,
        )
        return row or {}
    def write(state):
        state["roles"][role_id] = {
            "id": role_id, "team_id": team_id, "name": name.strip(), "description": description.strip(),
            "is_system": is_system, "created_by": created_by, "created_at": _iso(now), "updated_at": _iso(now),
        }
        state["role_permissions"].setdefault(role_id, [])
        return deepcopy(state["roles"][role_id])
    return _file_write(write)


def _set_role_permissions(team_id: str, role_id: str, permissions: list[str]) -> dict[str, Any]:
    role = _role(team_id, role_id)
    if not role:
        raise HTTPException(404, "نقش پیدا نشد.")
    unknown = sorted(set(permissions) - PERMISSION_KEYS)
    if unknown:
        raise HTTPException(422, f"دسترسی ناشناخته: {', '.join(unknown)}")
    unique = sorted(set(permissions))
    now = _now()
    if db.is_enabled():
        db.execute("DELETE FROM role_permissions WHERE role_id = %s", (role_id,))
        for key in unique:
            db.execute("INSERT INTO role_permissions (role_id, permission_key) VALUES (%s, %s)", (role_id, key))
        db.execute("UPDATE access_roles SET updated_at = %s WHERE id = %s", (now, role_id))
        role["permissions"] = unique
        return role
    def write(state):
        state["role_permissions"][role_id] = unique
        state["roles"][role_id]["updated_at"] = _iso(now)
        return {**deepcopy(state["roles"][role_id]), "permissions": unique}
    return _file_write(write)


def _delete_role(team_id: str, role_id: str) -> None:
    role = _role(team_id, role_id)
    if not role:
        raise HTTPException(404, "نقش پیدا نشد.")
    if role.get("is_system"):
        raise HTTPException(409, "نقش سیستمی قابل حذف نیست.")
    if db.is_enabled():
        db.execute("DELETE FROM access_roles WHERE team_id = %s AND id = %s", (team_id, role_id))
        return
    def write(state):
        state["roles"].pop(role_id, None)
        state["role_permissions"].pop(role_id, None)
        state["assignments"][:] = [row for row in state["assignments"] if row.get("role_id") != role_id]
    _file_write(write)


def _ensure_system_roles(team_id: str, created_by: str | None = None) -> None:
    for name, permissions in SYSTEM_ROLE_PERMISSIONS.items():
        role = _role_by_name(team_id, name)
        if not role:
            role = _insert_role(team_id, name, f"نقش سیستمی {name}", is_system=True, created_by=created_by)
            _set_role_permissions(team_id, role["id"], permissions)


def _list_assignments(team_id: str, user_id: str | None = None) -> list[dict[str, Any]]:
    if db.is_enabled():
        return _db_rows(
            "SELECT a.id, a.team_id, a.user_id, a.role_id, a.project_id, a.stage_id, a.granted_by, a.created_at, "
            "u.username, u.display_name, r.name AS role_name, p.name AS project_name "
            "FROM user_role_assignments a JOIN app_users u ON u.id = a.user_id "
            "JOIN access_roles r ON r.id = a.role_id LEFT JOIN projects p ON p.id = a.project_id "
            "WHERE a.team_id = %s " + ("AND a.user_id = %s " if user_id else "") + "ORDER BY u.username, r.name",
            (team_id, user_id) if user_id else (team_id,),
        )
    def read(state):
        users = state["users"]
        roles = state["roles"]
        rows = []
        for assignment in state["assignments"]:
            if assignment.get("team_id") != team_id or (user_id and assignment.get("user_id") != user_id):
                continue
            user = users.get(assignment.get("user_id")) or {}
            role = roles.get(assignment.get("role_id")) or {}
            rows.append({
                **deepcopy(assignment), "username": user.get("username", ""),
                "display_name": user.get("display_name", ""), "role_name": role.get("name", ""),
            })
        return rows
    return _file_read(read)


def _create_assignment(team_id: str, user_id: str, role_id: str, project_id: str | None,
                       stage_id: str | None, granted_by: str | None) -> dict[str, Any]:
    if not get_membership(team_id, user_id):
        raise HTTPException(422, "کاربر عضو این تیم نیست.")
    if not _role(team_id, role_id):
        raise HTTPException(422, "نقش متعلق به این تیم نیست.")
    if project_id:
        if _project_team(project_id) != team_id:
            raise HTTPException(422, "ابتدا پروژه را به این تیم متصل کنید.")
    if stage_id and stage_id not in _known_stage_ids():
        raise HTTPException(422, "مرحلهٔ انتخاب‌شده وجود ندارد.")
    for assignment in _list_assignments(team_id):
        if (assignment.get("user_id") == user_id and assignment.get("role_id") == role_id
                and assignment.get("project_id") == project_id and assignment.get("stage_id") == stage_id):
            return assignment
    assignment_id = str(uuid.uuid4())
    now = _now()
    if db.is_enabled():
        row = _db_row(
            "INSERT INTO user_role_assignments (id, team_id, user_id, role_id, project_id, stage_id, granted_by, created_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (assignment_id, team_id, user_id, role_id, project_id, stage_id, granted_by, now), write=True,
        )
        return row or {}
    def write(state):
        row = {
            "id": assignment_id, "team_id": team_id, "user_id": user_id, "role_id": role_id,
            "project_id": project_id, "stage_id": stage_id, "granted_by": granted_by, "created_at": _iso(now),
        }
        state["assignments"].append(row)
        return deepcopy(row)
    return _file_write(write)


def _delete_assignment(team_id: str, assignment_id: str) -> None:
    if db.is_enabled():
        db.execute("DELETE FROM user_role_assignments WHERE team_id = %s AND id = %s", (team_id, assignment_id))
        return
    def write(state):
        state["assignments"][:] = [
            row for row in state["assignments"]
            if not (row.get("team_id") == team_id and row.get("id") == assignment_id)
        ]
    _file_write(write)


def _known_stage_ids() -> set[str]:
    return {row["id"] for row in StageCatalog().active()}


def _create_session(user_id: str, request: Request) -> tuple[str, str]:
    token = secrets.token_urlsafe(48)
    token_hash = _hash_token(token)
    session_id = str(uuid.uuid4())
    now = _now()
    expires = now + timedelta(hours=_session_hours())
    user_agent = (request.headers.get("user-agent") or "")[:1000]
    ip_address = (request.client.host if request.client else "")[:64]
    if db.is_enabled():
        db.execute(
            "INSERT INTO auth_sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at, user_agent, ip_address) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (session_id, user_id, token_hash, expires, now, now, user_agent, ip_address),
        )
    else:
        def write(state):
            state["sessions"][token_hash] = {
                "id": session_id, "user_id": user_id, "token_hash": token_hash,
                "expires_at": _iso(expires), "created_at": _iso(now), "last_seen_at": _iso(now),
                "revoked_at": None, "user_agent": user_agent, "ip_address": ip_address,
            }
        _file_write(write)
    _touch_login(user_id)
    return token, _iso(expires) or ""


def _session_row(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    token_hash = _hash_token(token)
    if db.is_enabled():
        return _db_row(
            "SELECT s.id AS session_id, s.expires_at, s.revoked_at, s.created_at AS session_created_at, "
            "u.* FROM auth_sessions s JOIN app_users u ON u.id = s.user_id "
            "WHERE s.token_hash = %s AND s.revoked_at IS NULL AND s.expires_at > now()",
            (token_hash,),
        )
    def read(state):
        session = state["sessions"].get(token_hash)
        if not session or session.get("revoked_at"):
            return None
        expires = session.get("expires_at")
        try:
            if datetime.fromisoformat(expires) <= _now():
                return None
        except (TypeError, ValueError):
            return None
        user = state["users"].get(session.get("user_id"))
        if not user or not user.get("is_active", True):
            return None
        return {**deepcopy(user), "session_id": session.get("id"), "expires_at": expires}
    return _file_read(read)


def _revoke_token(token: str) -> None:
    token_hash = _hash_token(token)
    if db.is_enabled():
        db.execute("UPDATE auth_sessions SET revoked_at = now() WHERE token_hash = %s", (token_hash,))
        return
    def write(state):
        if token_hash in state["sessions"]:
            state["sessions"][token_hash]["revoked_at"] = _iso(_now())
    _file_write(write)


def _revoke_user_sessions(user_id: str, except_token: str | None = None) -> None:
    except_hash = _hash_token(except_token) if except_token else None
    if db.is_enabled():
        if except_hash:
            db.execute("UPDATE auth_sessions SET revoked_at = now() WHERE user_id = %s AND token_hash <> %s", (user_id, except_hash))
        else:
            db.execute("UPDATE auth_sessions SET revoked_at = now() WHERE user_id = %s", (user_id,))
        return
    def write(state):
        for token_hash, session in state["sessions"].items():
            if session.get("user_id") == user_id and token_hash != except_hash and not session.get("revoked_at"):
                session["revoked_at"] = _iso(_now())
    _file_write(write)


def _bearer_token(request: Request) -> str:
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def current_session(request: Request) -> dict[str, Any] | None:
    return session_for_token(_bearer_token(request))


def session_for_token(token: str):
    row = _session_row(token)
    if not row or not row.get("is_active", True):
        return None
    return build_session(dict(row))


def _session_access(user: dict[str, Any]) -> dict[str, Any]:
    """Effective team, project and stage scopes the client needs to mirror RBAC checks."""
    user_id = user.get("id")
    if not user_id or user.get("is_super_admin"):
        return {"access": [], "team_projects": {}, "team_admin_projects": []}
    grouped: dict[tuple[str | None, str | None, str | None], set[str]] = {}
    for row in _team_permission_rows(user_id, None, None, True):
        key = (row.get("team_id"), row.get("project_id"), row.get("stage_id"))
        grouped.setdefault(key, set()).add(row.get("permission_key") or "")
    access = [
        {
            "team_id": team_id,
            "project_id": project_id,
            "stage_id": stage_id,
            "permissions": sorted(permission for permission in permissions if permission),
        }
        for (team_id, project_id, stage_id), permissions in grouped.items()
    ]
    team_projects: dict[str, list[str]] = {}
    team_admin_projects: list[str] = []
    for membership in list_team_memberships(user_id):
        team_id = membership.get("team_id")
        if not team_id:
            continue
        project_ids = [row["project_id"] for row in _list_team_projects(team_id) if row.get("project_id")]
        team_projects[team_id] = project_ids
        if membership.get("membership_role") == "team_admin":
            team_admin_projects.extend(project_ids)
    return {
        "access": access,
        "team_projects": team_projects,
        "team_admin_projects": sorted(set(team_admin_projects)),
    }


def build_session(user: dict[str, Any]) -> dict[str, Any]:
    memberships = list_team_memberships(user["id"])
    return {
        "user": _public_user(user) or {},
        "memberships": memberships,
        "expires_at": user.get("expires_at"),
        **_session_access(user),
    }


def require_session(request: Request) -> dict[str, Any]:
    session = current_session(request)
    if not session:
        raise HTTPException(401, "برای این عملیات باید وارد شوید.")
    return session


def _admin_token_matches(request: Request) -> bool:
    expected = os.getenv("TASKLOOM_ADMIN_TOKEN", "").strip()
    supplied = request.headers.get("X-Taskloom-Admin-Token", "")
    return bool(expected) and hmac.compare_digest(supplied, expected)


def require_super_admin(request: Request) -> dict[str, Any]:
    session = current_session(request)
    if session and session["user"].get("is_super_admin"):
        return session
    if _admin_token_matches(request):
        return {
            "user": {"id": None, "username": "system-admin-token", "display_name": "System admin token", "is_super_admin": True},
            "memberships": [],
            "expires_at": None,
        }
    raise HTTPException(403, "دسترسی ادمین کل سامانه لازم است.")


def _require_team_admin(session: dict[str, Any], team_id: str) -> None:
    if session["user"].get("is_super_admin"):
        return
    membership = next((m for m in session["memberships"] if m["team_id"] == team_id), None)
    if not membership or membership.get("membership_role") != "team_admin":
        raise HTTPException(403, "دسترسی ادمین این تیم لازم است.")


def _require_role_admin(session: dict[str, Any], team_id: str) -> None:
    """Only the team administrator manages team roles; system admins manage teams, not team roles."""
    if session["user"].get("is_super_admin"):
        raise HTTPException(403, "فقط مدیر تیم می‌تواند نقش‌های تیم را مدیریت کند.")
    membership = next((m for m in session["memberships"] if m["team_id"] == team_id), None)
    if not membership or membership.get("membership_role") != "team_admin":
        raise HTTPException(403, "فقط مدیر تیم می‌تواند نقش‌های تیم را مدیریت کند.")


def _can_grant_team_admin(session: dict[str, Any]) -> bool:
    """Only the system administrator may create another team administrator.

    A team admin defines ordinary members and their roles. Keeping the
    promotion path here prevents an owner from silently turning a member into a
    second administrator without the system administrator's knowledge.
    """
    return bool(session["user"].get("is_super_admin"))


def _ensure_can_manage_member(session: dict[str, Any], team: dict[str, Any], team_id: str,
                              target_user_id: str, *, deactivating: bool = False) -> None:
    """Restrict a team admin to ordinary members of its own team.

    Team owners, other team administrators and system administrators may only
    be changed by the system administrator. Deactivation is also global
    (``app_users.is_active``), so a team admin may not disable an account that
    still belongs to another team.
    """
    actor = session["user"]
    if actor.get("is_super_admin"):
        return
    target = get_user(target_user_id)
    if not target:
        raise HTTPException(404, "کاربر پیدا نشد.")
    if target.get("is_super_admin"):
        raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند حساب ادمین سامانه را تغییر دهد.")
    membership = get_membership(team_id, target_user_id)
    if membership and membership.get("membership_role") == "team_admin" and target_user_id != actor.get("id"):
        raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند ادمین‌های دیگر را تغییر دهد.")
    if target_user_id == team.get("owner_user_id"):
        raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند صاحب تیم را تغییر دهد.")
    if deactivating:
        other_teams = [row for row in list_team_memberships(target_user_id) if row.get("team_id") != team_id]
        if other_teams:
            raise HTTPException(
                403,
                "این کاربر عضو تیم دیگری هم هست؛ غیرفعال‌سازی حساب فقط توسط ادمین کل سامانه انجام می‌شود.",
            )


def _team_permission_rows(user_id: str, project_id: str | None, stage_id: str | None,
                          any_scope: bool) -> list[dict[str, Any]]:
    project_team = _project_team(project_id) if project_id else None
    if project_id and project_team is None:
        # An unlinked project has no team, so only system administrators reach it.
        return []
    if db.is_enabled():
        clauses = ["a.user_id = %s", "t.is_active"]
        params: list[Any] = [user_id]
        if project_id:
            clauses.append("a.team_id = %s")
            params.append(project_team)
            clauses.append("(a.project_id IS NULL OR a.project_id = %s)")
            params.append(project_id)
        elif not any_scope:
            clauses.append("a.project_id IS NULL")
        if stage_id:
            clauses.append("(a.stage_id IS NULL OR a.stage_id = %s)")
            params.append(stage_id)
        elif not any_scope:
            clauses.append("a.stage_id IS NULL")
        return _db_rows(
            "SELECT a.team_id, a.project_id, a.stage_id, rp.permission_key "
            "FROM user_role_assignments a JOIN role_permissions rp ON rp.role_id = a.role_id "
            "JOIN team_members tm ON tm.team_id = a.team_id AND tm.user_id = a.user_id "
            "JOIN teams t ON t.id = tm.team_id "
            f"WHERE {' AND '.join(clauses)}",
            tuple(params),
        )
    def read(state):
        rows = []
        active = {m["team_id"] for m in state["memberships"] if m["user_id"] == user_id
                  and state["teams"].get(m["team_id"], {}).get("is_active", False)}
        for assignment in state["assignments"]:
            if assignment.get("team_id") not in active or assignment.get("user_id") != user_id:
                continue
            if project_id and assignment.get("team_id") != project_team:
                continue
            if project_id and assignment.get("project_id") not in (None, project_id):
                continue
            if not project_id and not any_scope and assignment.get("project_id") is not None:
                continue
            if stage_id and assignment.get("stage_id") not in (None, stage_id):
                continue
            if not stage_id and not any_scope and assignment.get("stage_id") is not None:
                continue
            for permission in state["role_permissions"].get(assignment.get("role_id"), []):
                rows.append({
                    "team_id": assignment.get("team_id"), "project_id": assignment.get("project_id"),
                    "stage_id": assignment.get("stage_id"), "permission_key": permission,
                })
        return rows
    return _file_read(read)


def has_permission(user: dict[str, Any] | None, permission: str, *,
                   project_id: str | None = None, stage_id: str | None = None,
                   any_scope: bool = False) -> bool:
    if not user:
        return False
    if user.get("is_super_admin"):
        return True
    user_id = user.get("id")
    if not user_id:
        return False
    memberships = list_team_memberships(user_id)
    if project_id:
        project_team = _project_team(project_id)
        if project_team and any(
            membership.get("team_id") == project_team and membership.get("membership_role") == "team_admin"
            for membership in memberships
        ):
            return True
    elif any(membership.get("membership_role") == "team_admin" for membership in memberships):
        return True
    return any(row.get("permission_key") == permission
               for row in _team_permission_rows(user_id, project_id, stage_id, any_scope))


def _explicit_stage_owner_rows(project_id: str | None, stage_id: str | None = None,
                               permission: str | None = None) -> list[dict[str, Any]]:
    """Assignments scoped to exactly one stage (never a stage-less team-wide grant or an admin bypass)."""
    if not project_id:
        return []
    project_team = _project_team(project_id)
    if not project_team:
        return []
    if db.is_enabled():
        clauses = ["a.team_id = %s", "a.stage_id IS NOT NULL",
                   "(a.project_id IS NULL OR a.project_id = %s)"]
        params: list[Any] = [project_team, project_id]
        if stage_id is not None:
            clauses.append("a.stage_id = %s")
            params.append(stage_id)
        if permission is not None:
            clauses.append("rp.permission_key = %s")
            params.append(permission)
        return _db_rows(
            "SELECT a.user_id, a.project_id, a.stage_id, rp.permission_key, u.username, u.display_name "
            "FROM user_role_assignments a "
            "JOIN app_users u ON u.id = a.user_id AND u.is_active "
            "JOIN team_members tm ON tm.team_id = a.team_id AND tm.user_id = a.user_id "
            "JOIN teams t ON t.id = a.team_id AND t.is_active "
            "JOIN role_permissions rp ON rp.role_id = a.role_id "
            f"WHERE {' AND '.join(clauses)}",
            tuple(params),
        )

    def read(state):
        team = state["teams"].get(project_team) or {}
        if not team.get("is_active", True):
            return []
        members = {m.get("user_id") for m in state["memberships"] if m.get("team_id") == project_team}
        rows = []
        for assignment in state["assignments"]:
            if assignment.get("team_id") != project_team or not assignment.get("stage_id"):
                continue
            if stage_id is not None and assignment.get("stage_id") != stage_id:
                continue
            if assignment.get("project_id") not in (None, project_id):
                continue
            if assignment.get("user_id") not in members:
                continue
            user = state["users"].get(assignment.get("user_id")) or {}
            if not user.get("is_active", True):
                continue
            for key in state["role_permissions"].get(assignment.get("role_id"), []):
                if permission is not None and key != permission:
                    continue
                rows.append({
                    "user_id": assignment.get("user_id"), "project_id": assignment.get("project_id"),
                    "stage_id": assignment.get("stage_id"), "permission_key": key,
                    "username": user.get("username", ""), "display_name": user.get("display_name", ""),
                })
        return rows

    return _file_read(read)


def explicit_stage_owners(project_id: str | None, stage_id: str | None, permission: str) -> list[dict[str, Any]]:
    """Users explicitly owning this stage for `permission`; a project-scoped grant wins over a team-wide one."""
    rows = _explicit_stage_owner_rows(project_id, stage_id, permission)
    project_rows = [row for row in rows if row.get("project_id") == project_id]
    chosen = project_rows or [row for row in rows if row.get("project_id") is None]
    owners: list[dict[str, Any]] = []
    seen: set[str] = set()
    for row in chosen:
        user_id = row.get("user_id")
        if not user_id or user_id in seen:
            continue
        seen.add(user_id)
        owners.append(row)
    return owners


def project_stage_owners(project_id: str | None) -> list[dict[str, Any]]:
    """Every explicit stage owner of a project with the permissions granted on that stage."""
    rows = _explicit_stage_owner_rows(project_id)
    project_scopes = {(row.get("stage_id"), row.get("permission_key"))
                      for row in rows if row.get("project_id") == project_id}
    owners: dict[tuple[str, str], dict[str, Any]] = {}
    for row in rows:
        scope = (row.get("stage_id"), row.get("permission_key"))
        if scope in project_scopes:
            if row.get("project_id") != project_id:
                continue
        elif row.get("project_id") is not None:
            continue
        key = (row.get("stage_id") or "", row.get("user_id") or "")
        owner = owners.setdefault(key, {
            "project_id": project_id, "stage_id": row.get("stage_id"), "user_id": row.get("user_id"),
            "username": row.get("username", ""), "display_name": row.get("display_name", ""),
            "permissions": set(),
        })
        if row.get("permission_key"):
            owner["permissions"].add(row["permission_key"])
    return [{**owner, "permissions": sorted(owner["permissions"])} for owner in owners.values()]


def can_act_on_stage(user: dict[str, Any] | None, permission: str, *,
                     project_id: str | None = None, stage_id: str | None = None) -> bool:
    """Whether `user` may act on this stage.

    When Roles & Members binds a stage to explicit owners, only those owners may act on it: team
    administrators and the system administrator do not bypass that binding. A stage with no explicit
    owner keeps the normal permission rules.
    """
    if not user:
        return False
    if project_id and stage_id:
        owners = explicit_stage_owners(project_id, stage_id, permission)
        if owners:
            return any(row.get("user_id") == user.get("id") for row in owners)
    return has_permission(user, permission, project_id=project_id, stage_id=stage_id)


def auth_configured() -> bool:
    """Whether this deployment has an account store in use.

    Older single-user runs and most tests have no auth store at all; they keep
    working without a login. Once bootstrap has created users (or Postgres is
    enabled) the SDLC endpoints require an authenticated session.
    """
    if db.is_enabled():
        return True
    path = _auth_path()
    if not path.exists():
        return False
    try:
        return bool(_read_file_state().get("users"))
    except Exception:
        return False


def is_team_admin(user: dict[str, Any] | None) -> bool:
    """A team administrator, explicitly excluding the system administrator."""
    if not user or user.get("is_super_admin"):
        return False
    user_id = user.get("id")
    if not user_id:
        return False
    return any(row.get("membership_role") == "team_admin" for row in list_team_memberships(user_id))


def analyst_projects(session: dict) -> set[str]:
    """Find explicit analyst assignments and project analysis grants for task creation."""
    user_id = session["user"]["id"]
    projects = set()
    for membership in session["memberships"]:
        team = membership["team_id"]
        for row in _list_assignments(team, user_id):
            project = row.get("project_id")
            role = row["role_name"].strip().casefold().replace("‌", "").replace(" ", "")
            if (project and role in {"analyst", "تحلیلگر"} and row.get("stage_id") in (None, "", "analysis")
                    and _project_team(project) == team):
                projects.add(project)
    for row in _team_permission_rows(user_id, None, "analysis", any_scope=True):
        project = row["project_id"]
        if (project and row["stage_id"] == "analysis" and row["permission_key"] == "sdlc.create_tasks"
                and _project_team(project) == row["team_id"]):
            projects.add(project)
    return projects


def can_access_project(user: dict[str, Any] | None, project_id: str) -> bool:
    """Only system administrators see every project."""
    if not user or not project_id:
        return False
    if user.get("is_super_admin"):
        return True
    # Viewing a project is project-wide: an assignment limited to one stage still
    # lets that member open the project (stage restrictions apply to stage actions).
    return has_permission(user, "sdlc.view", project_id=project_id, any_scope=True)


def require_permission(request: Request, permission: str, *,
                       project_id: str | None = None, stage_id: str | None = None) -> dict[str, Any]:
    session = require_session(request)
    if not has_permission(session["user"], permission, project_id=project_id, stage_id=stage_id):
        raise HTTPException(403, "دسترسی لازم برای این عملیات را ندارید.")
    return session


def review_member_for_user(user_id: str) -> dict[str, Any] | None:
    return ReviewMembers(_review_members_path()).for_user(user_id)


def ensure_review_identity(user: dict[str, Any]) -> dict[str, Any]:
    members = ReviewMembers(_review_members_path())
    existing = members.for_user(user["id"])
    if existing:
        return existing
    created = members.create(user.get("display_name") or user.get("username") or "member", user_id=user["id"])
    # ``create`` also returns the one-time reviewer token. Accounts authenticate
    # with a session now, so never echo that token back to callers.
    return {key: created[key] for key in ("id", "name", "user_id") if key in created}


def _grant_default_role(team_id: str, user_id: str, role_id: str | None, granted_by: str | None) -> None:
    role = _role(team_id, role_id) if role_id else _role_by_name(team_id, "member")
    if not role:
        raise HTTPException(422, "نقش پیش‌فرض تیم پیدا نشد.")
    _create_assignment(team_id, user_id, role["id"], None, None, granted_by)


def _resolve_owner(body: AdminTeamRequest, actor_id: str | None) -> dict[str, Any]:
    if body.owner_user_id:
        owner = get_user(body.owner_user_id)
        if not owner:
            raise HTTPException(404, "کاربر صاحب تیم پیدا نشد.")
        return owner
    if body.owner_username:
        try:
            owner = get_user_by_username(body.owner_username)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        if owner:
            return owner
        if not body.owner_password:
            raise HTTPException(422, "برای کاربر جدیدِ صاحب تیم، رمز عبور لازم است.")
        try:
            return _insert_user(
                body.owner_username,
                body.owner_display_name or body.owner_username,
                body.owner_password,
                created_by=actor_id,
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    raise HTTPException(422, "صاحب تیم را با owner_user_id یا owner_username مشخص کنید.")


def ensure_bootstrap() -> None:
    """Create the first system administrator from environment variables.

    This runs at startup and again on first login. It is idempotent, and does
    nothing when the variables are absent, so development and tests stay
    unaffected.
    """
    username = os.getenv("TASKLOOM_SUPERADMIN_USERNAME", "").strip()
    password = os.getenv("TASKLOOM_SUPERADMIN_PASSWORD", "")
    if not username or not password:
        return
    try:
        existing = get_user_by_username(username)
    except ValueError:
        return
    if existing:
        if not existing.get("is_super_admin"):
            if db.is_enabled():
                db.execute("UPDATE app_users SET is_super_admin = true WHERE id = %s", (existing["id"],))
            else:
                def write(state):
                    state["users"][existing["id"]]["is_super_admin"] = True
                _file_write(write)
        return
    _insert_user(username, os.getenv("TASKLOOM_SUPERADMIN_DISPLAY_NAME", "System administrator"),
                 password, is_super_admin=True, must_change_password=False)


# --------------------------------------------------------------------------- auth endpoints


@router.post("/auth/login")
def login(body: LoginRequest, request: Request) -> dict[str, Any]:
    ensure_bootstrap()
    try:
        user = get_user_by_username(body.username)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(401, "نام کاربری یا رمز عبور نادرست است.")
    if not user.get("is_active", True):
        raise HTTPException(403, "این حساب غیرفعال شده است.")
    token, expires_at = _create_session(user["id"], request)
    session = build_session(user)
    session.update({"token": token, "expires_at": expires_at})
    _audit(user["id"], None, "login", "user", user["id"])
    return session


@router.get("/auth/me")
def me(request: Request) -> dict[str, Any]:
    return require_session(request)


@router.get("/auth/me/roles")
def my_roles(request: Request):
    session = require_session(request)
    fields = ("team_id", "role_name", "project_id", "project_name", "stage_id")
    return [{field: row.get(field) for field in fields}
            for membership in session["memberships"]
            for row in _list_assignments(membership["team_id"], session["user"]["id"])]


@router.post("/auth/logout")
def logout(request: Request) -> dict[str, bool]:
    token = _bearer_token(request)
    if token:
        row = _session_row(token)
        _revoke_token(token)
        if row:
            live.publish("access", owner=row["id"])
    return {"ok": True}


@router.post("/auth/change-password")
def change_password(body: ChangePasswordRequest, request: Request) -> dict[str, bool]:
    session = require_session(request)
    user = get_user(session["user"]["id"])
    if not user or not verify_password(body.current_password, user.get("password_hash", "")):
        raise HTTPException(401, "رمز عبور فعلی نادرست است.")
    set_user_password(user["id"], body.new_password, must_change_password=False)
    _revoke_user_sessions(user["id"], except_token=_bearer_token(request))
    _audit(user["id"], None, "password_changed", "user", user["id"])
    return {"ok": True}


# --------------------------------------------------------------------------- system admin endpoints


@router.get("/admin/permissions")
def admin_permissions(_: dict[str, Any] = Depends(require_super_admin)) -> list[dict[str, str]]:
    return PERMISSION_CATALOG


@router.get("/admin/users")
def admin_list_users(_: dict[str, Any] = Depends(require_super_admin)) -> list[dict[str, Any]]:
    users = list_users()
    for user in users:
        user["memberships"] = [
            {
                "team_id": row.get("team_id"),
                "team_name": row.get("team_name") or row.get("slug") or "",
                "membership_role": row.get("membership_role") or "member",
            }
            for row in list_team_memberships(user["id"])
        ]
    return users


@router.post("/admin/users", status_code=201)
def admin_create_user(body: AdminUserRequest, request: Request,
                      actor: dict[str, Any] = Depends(require_super_admin)) -> dict[str, Any]:
    try:
        user = _insert_user(body.username, body.display_name or body.username, body.password,
                            is_super_admin=body.is_super_admin, created_by=actor["user"].get("id"))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    _audit(actor["user"].get("id"), None, "user_created", "user", user["id"])
    return _public_user(user) or {}


@router.patch("/admin/users/{user_id}")
def admin_update_user(user_id: str, body: AdminUserPatch, request: Request,
                      actor: dict[str, Any] = Depends(require_super_admin)) -> dict[str, Any]:
    if not get_user(user_id):
        raise HTTPException(404, "کاربر پیدا نشد.")
    actor_id = actor["user"].get("id")
    if body.is_active is False and user_id == actor_id:
        raise HTTPException(409, "برای غیرفعال کردن حساب خود از صفحهٔ حساب استفاده کنید.")
    try:
        updated = _update_user(user_id, username=body.username, display_name=body.display_name,
                               is_active=body.is_active)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if body.is_active is False:
        _revoke_user_sessions(user_id)
    _audit(actor_id, None, "user_updated", "user", user_id, body.model_dump(exclude_none=True))
    return _public_user(updated) or {}


@router.post("/admin/users/{user_id}/password")
def admin_reset_password(user_id: str, body: PasswordResetRequest, request: Request,
                         actor: dict[str, Any] = Depends(require_super_admin)) -> dict[str, bool]:
    if not get_user(user_id):
        raise HTTPException(404, "کاربر پیدا نشد.")
    try:
        set_user_password(user_id, body.password, must_change_password=True)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    _revoke_user_sessions(user_id)
    _audit(actor["user"].get("id"), None, "password_reset", "user", user_id)
    return {"ok": True}


@router.get("/admin/teams")
def admin_list_teams(actor: dict[str, Any] = Depends(require_super_admin)) -> list[dict[str, Any]]:
    return _list_teams_for_user(actor["user"])


@router.post("/admin/teams", status_code=201)
def admin_create_team(body: AdminTeamRequest, request: Request,
                      actor_session: dict[str, Any] = Depends(require_super_admin)) -> dict[str, Any]:
    actor = actor_session["user"]
    owner = _resolve_owner(body, actor.get("id"))
    try:
        team = _insert_team(body.name, body.slug, body.description, owner["id"], actor.get("id"))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    upsert_membership(team["id"], owner["id"], "team_admin", actor.get("id"))
    _ensure_system_roles(team["id"], actor.get("id"))
    ensure_review_identity(owner)
    _audit(actor.get("id"), team["id"], "team_created", "team", team["id"], {"owner_username": owner["username"]})
    return {**team, "owner": _public_user(owner)}


@router.post("/admin/teams/{team_id}/owner")
def admin_set_owner(team_id: str, body: AdminOwnerRequest, request: Request,
                    actor_session: dict[str, Any] = Depends(require_super_admin)) -> dict[str, Any]:
    team = _team(team_id)
    if not team:
        raise HTTPException(404, "تیم پیدا نشد.")
    owner = get_user(body.user_id)
    if not owner:
        raise HTTPException(404, "کاربر پیدا نشد.")
    previous_owner = team.get("owner_user_id")
    upsert_membership(team_id, owner["id"], "team_admin", actor_session["user"].get("id"))
    if previous_owner and previous_owner != owner["id"]:
        upsert_membership(team_id, previous_owner, "member", actor_session["user"].get("id"))
    updated = _update_team(team_id, owner_user_id=owner["id"])
    ensure_review_identity(owner)
    _audit(actor_session["user"].get("id"), team_id, "owner_changed", "user", owner["id"])
    return updated


# --------------------------------------------------------------------------- team admin endpoints


@router.get("/team")
def list_admin_teams(request: Request) -> list[dict[str, Any]]:
    session = require_session(request)
    return _list_teams_for_user(session["user"])


@router.get("/team/{team_id}")
def team_details(team_id: str, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    team = _team(team_id)
    if not team:
        raise HTTPException(404, "تیم پیدا نشد.")
    return team


@router.patch("/team/{team_id}")
def patch_team(team_id: str, body: TeamPatch, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    updated = _update_team(team_id, name=body.name, description=body.description)
    _audit(session["user"].get("id"), team_id, "team_updated", "team", team_id)
    return updated


@router.get("/team/{team_id}/permissions")
def team_permissions(team_id: str, request: Request) -> list[dict[str, str]]:
    _require_team_admin(require_session(request), team_id)
    return PERMISSION_CATALOG


@router.get("/team/{team_id}/members")
def team_members(team_id: str, request: Request) -> list[dict[str, Any]]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    rows = _team_members(team_id)
    for row in rows:
        identity = review_member_for_user(row["user_id"])
        row["review_member_id"] = identity["id"] if identity else None
        row["review_member_name"] = identity["name"] if identity else None
    return rows


@router.get("/team/{team_id}/user-options")
def team_user_options(team_id: str, request: Request, q: str = "") -> list[dict[str, Any]]:
    """Search existing global users that this team admin may add to the team."""
    session = require_session(request)
    _require_team_admin(session, team_id)
    if not _team(team_id):
        raise HTTPException(404, "تیم پیدا نشد.")
    query = q.strip().lower()[:80]
    member_ids = {row.get("user_id") for row in _team_members(team_id)}
    actor_is_super = bool(session["user"].get("is_super_admin"))
    rows: list[dict[str, Any]] = []
    for user in list_users():
        if user.get("id") in member_ids:
            continue
        if user.get("is_super_admin") and not actor_is_super:
            continue
        username = user.get("username") or ""
        display_name = user.get("display_name") or ""
        if query and query not in username.lower() and query not in display_name.lower():
            continue
        rows.append({
            "id": user.get("id"),
            "username": username,
            "display_name": display_name,
            "is_active": user.get("is_active", True),
        })
    if query:
        rows.sort(key=lambda row: (not row["username"].lower().startswith(query), row["username"].lower()))
    return rows[:25]


@router.post("/team/{team_id}/members", status_code=201)
def create_team_member(team_id: str, body: TeamMemberRequest, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    team = _team(team_id)
    if not team:
        raise HTTPException(404, "تیم پیدا نشد.")
    if body.membership_role == "team_admin" and not _can_grant_team_admin(session):
        raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند ادمین تیم تعریف کند.")
    try:
        existing = get_user_by_username(body.username)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    created = existing is None
    if existing:
        if get_membership(team_id, existing["id"]):
            raise HTTPException(409, "این کاربر از قبل عضو این تیم است.")
        if existing.get("is_super_admin") and not session["user"].get("is_super_admin"):
            raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند ادمین کل سامانه را به تیم اضافه کند.")
        user = existing
    else:
        if not body.password:
            raise HTTPException(422, "برای کاربر جدید رمز عبور لازم است.")
        try:
            user = _insert_user(body.username, body.display_name or body.username, body.password,
                                created_by=session["user"].get("id"))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    upsert_membership(team_id, user["id"], body.membership_role, session["user"].get("id"))
    _ensure_system_roles(team_id, session["user"].get("id"))
    if body.grant_default_role:
        _grant_default_role(team_id, user["id"], body.role_id, session["user"].get("id"))
    identity = ensure_review_identity(user)
    _audit(session["user"].get("id"), team_id, "member_created" if created else "member_added",
           "user", user["id"], {"membership_role": body.membership_role, "existing_user": not created})
    return {
        **_public_user(user),
        "membership_role": body.membership_role,
        "review_member": identity,
        "created": created,
    }


@router.patch("/team/{team_id}/members/{user_id}")
def patch_team_member(team_id: str, user_id: str, body: TeamMemberPatch, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    team = _team(team_id)
    if not team:
        raise HTTPException(404, "تیم پیدا نشد.")
    membership = get_membership(team_id, user_id)
    if not membership:
        raise HTTPException(404, "عضو تیم پیدا نشد.")
    if user_id == team.get("owner_user_id") and body.membership_role == "member":
        raise HTTPException(409, "صاحب تیم را نمی‌توان به عضو عادی تغییر داد.")
    if body.membership_role == "team_admin" and not _can_grant_team_admin(session):
        raise HTTPException(403, "فقط ادمین کل سامانه می‌تواند ادمین تیم تعریف کند.")
    if body.is_active is False and user_id == session["user"]["id"]:
        raise HTTPException(409, "برای غیرفعال کردن حساب خود از صفحهٔ حساب استفاده کنید.")
    if body.membership_role is not None or body.is_active is not None:
        _ensure_can_manage_member(session, team, team_id, user_id, deactivating=body.is_active is False)
    if body.membership_role:
        upsert_membership(team_id, user_id, body.membership_role, session["user"].get("id"))
    if body.is_active is not None:
        set_user_active(user_id, body.is_active)
    _audit(session["user"].get("id"), team_id, "member_updated", "user", user_id,
           body.model_dump(exclude_none=True))
    return get_membership(team_id, user_id) or {}


@router.post("/team/{team_id}/members/{user_id}/password")
def team_reset_password(team_id: str, user_id: str, body: PasswordResetRequest, request: Request) -> dict[str, bool]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    team = _team(team_id)
    if not team:
        raise HTTPException(404, "تیم پیدا نشد.")
    if not get_membership(team_id, user_id):
        raise HTTPException(404, "عضو تیم پیدا نشد.")
    if user_id == session["user"]["id"]:
        raise HTTPException(409, "برای تغییر رمز خود از صفحهٔ حساب استفاده کنید.")
    _ensure_can_manage_member(session, team, team_id, user_id)
    try:
        set_user_password(user_id, body.password, must_change_password=True)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    _revoke_user_sessions(user_id)
    _audit(session["user"].get("id"), team_id, "member_password_reset", "user", user_id)
    return {"ok": True}


@router.get("/team/{team_id}/roles")
def team_roles(team_id: str, request: Request) -> list[dict[str, Any]]:
    _require_role_admin(require_session(request), team_id)
    _ensure_system_roles(team_id)
    return _list_roles(team_id)


@router.post("/team/{team_id}/roles", status_code=201)
def create_team_role(team_id: str, body: RoleRequest, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_role_admin(session, team_id)
    role = _insert_role(team_id, body.name.strip(), body.description, created_by=session["user"].get("id"))
    role["permissions"] = []
    _audit(session["user"].get("id"), team_id, "role_created", "role", role["id"])
    return role


@router.put("/team/{team_id}/roles/{role_id}/permissions")
def set_team_role_permissions(team_id: str, role_id: str, body: RolePermissionsRequest,
                              request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_role_admin(session, team_id)
    role = _role(team_id, role_id)
    if not role:
        raise HTTPException(404, "نقش پیدا نشد.")
    if role.get("is_system"):
        raise HTTPException(409, "دسترسی نقش‌های سیستمی قابل تغییر نیست.")
    updated = _set_role_permissions(team_id, role_id, body.permissions)
    _audit(session["user"].get("id"), team_id, "role_permissions_changed", "role", role_id,
           {"permissions": body.permissions})
    return updated


@router.delete("/team/{team_id}/roles/{role_id}", status_code=204)
def delete_team_role(team_id: str, role_id: str, request: Request) -> None:
    session = require_session(request)
    _require_role_admin(session, team_id)
    _delete_role(team_id, role_id)
    _audit(session["user"].get("id"), team_id, "role_deleted", "role", role_id)


@router.get("/team/{team_id}/assignments")
def team_assignments(team_id: str, request: Request) -> list[dict[str, Any]]:
    _require_team_admin(require_session(request), team_id)
    return _list_assignments(team_id)


@router.post("/team/{team_id}/assignments", status_code=201)
def create_team_assignment(team_id: str, body: AssignmentRequest, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    row = _create_assignment(team_id, body.user_id, body.role_id, body.project_id, body.stage_id,
                             session["user"].get("id"))
    _audit(session["user"].get("id"), team_id, "assignment_created", "assignment", row["id"], body.model_dump())
    return row


@router.delete("/team/{team_id}/assignments/{assignment_id}", status_code=204)
def delete_team_assignment(team_id: str, assignment_id: str, request: Request) -> None:
    session = require_session(request)
    _require_team_admin(session, team_id)
    _delete_assignment(team_id, assignment_id)
    _audit(session["user"].get("id"), team_id, "assignment_deleted", "assignment", assignment_id)


@router.get("/team/{team_id}/projects")
def team_projects(team_id: str, request: Request) -> list[dict[str, Any]]:
    _require_team_admin(require_session(request), team_id)
    return _list_team_projects(team_id)


@router.get("/admin/project-teams")
def project_teams(_: dict = Depends(require_super_admin)):
    if db.is_enabled():
        return _db_rows("SELECT project_id, team_id FROM team_projects")
    return _file_read(lambda state: deepcopy(state["team_projects"]))


@router.post("/team/{team_id}/projects", status_code=201)
def link_team_project(team_id: str, body: TeamProjectRequest, request: Request) -> dict[str, Any]:
    session = require_session(request)
    _require_team_admin(session, team_id)
    if not _team(team_id):
        raise HTTPException(404, "تیم پیدا نشد.")
    row = _link_project(team_id, body.project_id)
    _audit(session["user"].get("id"), team_id, "project_linked", "project", body.project_id)
    return row


@router.delete("/team/{team_id}/projects/{project_id}", status_code=204)
def unlink_team_project(team_id: str, project_id: str, request: Request) -> None:
    session = require_session(request)
    _require_team_admin(session, team_id)
    _unlink_project(team_id, project_id)
    _audit(session["user"].get("id"), team_id, "project_unlinked", "project", project_id)


@router.get("/team/{team_id}/audit")
def team_audit(team_id: str, request: Request, limit: int = 100) -> list[dict[str, Any]]:
    _require_team_admin(require_session(request), team_id)
    limit = max(1, min(500, limit))
    if db.is_enabled():
        return _db_rows(
            "SELECT * FROM auth_audit_log WHERE team_id = %s ORDER BY created_at DESC LIMIT %s",
            (team_id, limit),
        )
    def read(state):
        rows = [row for row in state["audit"] if row.get("team_id") == team_id]
        return list(reversed(rows[-limit:]))
    return _file_read(read)

def conversation_preferences(user_id: str) -> dict[str, dict]:
    if db.is_enabled():
        rows = db.query_all("SELECT run_id, category, favorite FROM conversation_preferences WHERE user_id=%s",
                            (user_id,))
        return {r["run_id"]: {"category": r["category"], "favorite": r["favorite"]} for r in rows}
    return _file_read(lambda state: state["conversation_preferences"].get(user_id, {}))


def save_conversation_preference(user_id: str, run_id: str, category: str, favorite: bool) -> None:
    if db.is_enabled():
        if not category and not favorite:
            db.execute("DELETE FROM conversation_preferences WHERE user_id=%s AND run_id=%s", (user_id, run_id))
            return
        db.execute("""INSERT INTO conversation_preferences(user_id,run_id,category,favorite)
                      VALUES (%s,%s,%s,%s) ON CONFLICT (user_id,run_id) DO UPDATE
                      SET category=EXCLUDED.category, favorite=EXCLUDED.favorite""",
                   (user_id, run_id, category, favorite))
        return

    def write(state):
        prefs = state["conversation_preferences"].setdefault(user_id, {})
        if category or favorite:
            prefs[run_id] = {"category": category, "favorite": favorite}
        else:
            prefs.pop(run_id, None)
    _file_write(write)
