"""Per-user notifications derived from SDLC task state, persisted in the shared database.

Rows are keyed per ``(user_id, task_id, kind)`` so polling is idempotent: a task
that is still failed never produces a second notification, and a task that
recovers is re-armable later because the next failure updates the existing row
instead of inserting a duplicate (the partial unique index ignores deleted rows).
"""
from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException

from . import accounts, db

# sdlc_status -> (kind, tone)
STATUS_KINDS = {
    "failed": ("task_failed", "danger"),
    "blocked": ("task_blocked", "danger"),
    "human_review": ("task_waiting", "warning"),
    "human_qa": ("task_waiting", "warning"),
    "pending_approval": ("task_waiting", "warning"),
}

PAGE_SIZE = 5
MAX_PAGE_SIZE = 50

# Task fields are returned to the client so the notification can describe the
# problem ("Task 3 failed at the backend stage") without a second round-trip.
_COLUMNS = (
    "n.id, n.kind, n.tone, n.title, n.body, n.task_id, n.project_id, n.view, n.stage, "
    "n.created_at, n.read_at"
)


def _eligible_users() -> list[dict[str, Any]]:
    """Every active account. Per-user rows are filtered again by project access."""
    rows = db.query_all("select id, is_super_admin from scm_tasklom.app_users where is_active = true")
    return [dict(r) for r in rows]


def _user_can_see(user_row: dict[str, Any], project_id: str) -> bool:
    if user_row.get("is_super_admin"):
        return True
    if not project_id:
        return True
    user = accounts.get_user(str(user_row["id"]))
    if user is None:
        return False
    return accounts.can_access_project(user, project_id)


def _task_fields(task: dict[str, Any]) -> tuple[str, str, str, str]:
    base = task.get("base_task") or {}
    task_id = base.get("task_id") or task.get("id") or ""
    title = task.get("title") or base.get("session_name") or task_id
    project_id = task.get("project_config_id") or ""
    stage = task.get("current_stage") or ""
    return str(task_id), str(title), str(project_id), str(stage)


def sync_for_tasks(tasks: list[dict[str, Any]]) -> None:
    """Fan out one notification per eligible user for tasks that need attention.

    Upserts on ``(user_id, task_id, kind)`` so a task that keeps the same status
    between polls does not explode the list. A task that came back from a
    terminal state gets a fresh row (the old one is soft-deleted first).
    """
    users = _eligible_users()
    for task in tasks:
        status = task.get("sdlc_status") or ""
        if status not in STATUS_KINDS:
            continue
        task_id, title, project_id, stage = _task_fields(task)
        if not task_id:
            continue
        kind, tone = STATUS_KINDS[status]
        body = status
        for user in users:
            if not _user_can_see(user, project_id):
                continue
            user_id = str(user["id"])
            existing = db.query_one(
                "select id from scm_tasklom.notifications "
                "where user_id = %s and task_id = %s and kind = %s and deleted_at is null",
                (user_id, task_id, kind),
            )
            if existing:
                db.execute(
                    "update scm_tasklom.notifications "
                    "set title = %s, body = %s, stage = %s, tone = %s, deleted_at = null "
                    "where id = %s",
                    (title, body, stage, tone, str(existing["id"])),
                )
                continue
            db.execute(
                """insert into scm_tasklom.notifications
                   (id, user_id, kind, tone, title, body, task_id, project_id, view, stage, created_at)
                   values (%s, %s, %s, %s, %s, %s, %s, %s, 'sdlc', %s, now())
                   on conflict (user_id, task_id, kind) where deleted_at is null do nothing""",
                (str(uuid.uuid4()), user_id, kind, tone, title, body, task_id, project_id, stage),
            )


def _serialize(row: dict[str, Any]) -> dict[str, Any]:
    created = row.get("created_at")
    return {
        "id": str(row["id"]), "kind": row["kind"], "tone": row["tone"], "title": row["title"],
        "body": row["body"], "taskId": row["task_id"], "projectId": row["project_id"],
        "view": row["view"], "stage": row.get("stage") or "",
        "createdAt": created.isoformat() if hasattr(created, "isoformat") else (created or ""),
        "read": row.get("read_at") is not None,
    }


def _scoped_rows(user_id: str) -> list[dict[str, Any]]:
    """Notifications whose task the user may still open.

    A notification is only actionable while the task is still visible to this
    user: deleting a task or losing project access retires the row instead of
    leaving a dead link in the bell.
    """
    return db.query_all(
        f"""select {_COLUMNS},
                  case when t.id is null then 1 else 0 end as task_gone
             from scm_tasklom.notifications n
             left join scm_tasklom.sdlc_tasks t
               on t.id = n.task_id
            where n.user_id = %s and n.deleted_at is null
            order by n.created_at desc""",
        (user_id,),
    )


def list_for_user(user: dict[str, Any], *, page: int = 1, page_size: int = PAGE_SIZE) -> dict[str, Any]:
    """One page of visible notifications plus the counters the badge needs."""
    page = max(1, page)
    page_size = max(1, min(page_size, MAX_PAGE_SIZE))
    rows = [row for row in _scoped_rows(str(user["id"])) if not row["task_gone"]]
    total = len(rows)
    unread = sum(1 for row in rows if row.get("read_at") is None)
    start = (page - 1) * page_size
    return {
        "items": [_serialize(row) for row in rows[start:start + page_size]],
        "total": total, "unread": unread, "page": page, "pageSize": page_size,
        "hasMore": start + page_size < total,
    }


def _owned(user_id: str, notification_id: str) -> dict[str, Any]:
    row = db.query_one(
        "select id from scm_tasklom.notifications where id = %s and user_id = %s and deleted_at is null",
        (notification_id, user_id),
    )
    if not row:
        raise HTTPException(404, "Notification not found")
    return dict(row)


def mark_read(user_id: str, notification_id: str) -> None:
    _owned(user_id, notification_id)
    db.execute(
        "update scm_tasklom.notifications set read_at = coalesce(read_at, now()) "
        "where id = %s and user_id = %s",
        (notification_id, user_id),
    )


def mark_all_read(user_id: str) -> None:
    db.execute(
        "update scm_tasklom.notifications set read_at = now() "
        "where user_id = %s and deleted_at is null and read_at is null",
        (user_id,),
    )


def delete_one(user_id: str, notification_id: str) -> None:
    _owned(user_id, notification_id)
    db.execute(
        "update scm_tasklom.notifications set deleted_at = now() where id = %s and user_id = %s",
        (notification_id, user_id),
    )


def delete_all(user_id: str) -> None:
    db.execute(
        "update scm_tasklom.notifications set deleted_at = now() "
        "where user_id = %s and deleted_at is null",
        (user_id,),
    )
