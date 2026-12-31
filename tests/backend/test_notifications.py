"""Notifications: DB fan-out, paging, read and delete semantics."""
from __future__ import annotations

import pytest

from backend.app import notifications


class FakeDB:
    """In-memory stand-in for the tiny SQL surface notifications uses."""

    def __init__(self):
        self.rows = []
        self.users = [{"id": "u1", "is_super_admin": True}]

    def query_all(self, sql, params=(), *, write=False):
        s = " ".join(sql.split())
        if "from scm_tasklom.app_users" in s:
            return list(self.users)
        if "from scm_tasklom.notifications n" in s:
            return [{**r, "task_gone": 0} for r in self.rows if r["user_id"] == params[0] and r["deleted_at"] is None]
        return []

    def query_one(self, sql, params=(), *, write=False):
        s = " ".join(sql.split())
        if "select id from scm_tasklom.notifications where id" in s:
            for r in self.rows:
                if r["id"] == params[0] and r["user_id"] == params[1] and r["deleted_at"] is None:
                    return {"id": r["id"]}
            return None
        if "select id from scm_tasklom.notifications" in s:
            for r in self.rows:
                if r["user_id"] == params[0] and r["task_id"] == params[1] and r["kind"] == params[2] and r["deleted_at"] is None:
                    return {"id": r["id"]}
            return None
        if "count(*)" in s:
            rows = [r for r in self.rows if r["user_id"] == params[0] and r["deleted_at"] is None]
            if "read_at is null" in s:
                return {"n": sum(1 for r in rows if r["read_at"] is None)}
            if "deleted_at is null" in s:
                return {"n": len(rows)}
            return {"n": len([r for r in rows if r["deleted_at"] is not None])}
        return None

    def execute(self, sql, params=()):
        s = " ".join(sql.split())
        if s.startswith("insert into scm_tasklom.notifications"):
            self.rows.append({
                "id": params[0], "user_id": params[1], "kind": params[2], "tone": params[3],
                "title": params[4], "body": params[5], "task_id": params[6],
                "project_id": params[7], "view": "sdlc", "stage": params[8],
                "created_at": "2026-01-01T10:00:00Z", "read_at": None, "deleted_at": None,
            })
        elif s.startswith("update scm_tasklom.notifications set read_at = coalesce"):
            for r in self.rows:
                if r["id"] == params[0]:
                    r["read_at"] = "2026-01-01T10:05:00Z"
        elif s.startswith("update scm_tasklom.notifications set read_at = now()"):
            for r in self.rows:
                if r["user_id"] == params[0] and r["deleted_at"] is None:
                    r["read_at"] = "2026-01-01T10:05:00Z"
        elif "set deleted_at = now() where id" in s:
            for r in self.rows:
                if r["id"] == params[0]:
                    r["deleted_at"] = "2026-01-01T10:06:00Z"
        elif s.startswith("update scm_tasklom.notifications set deleted_at = now()"):
            for r in self.rows:
                if r["user_id"] == params[0] and r["deleted_at"] is None:
                    r["deleted_at"] = "2026-01-01T10:06:00Z"
        elif s.startswith("update scm_tasklom.notifications set title"):
            for r in self.rows:
                if r["id"] == params[4]:
                    r["title"], r["body"], r["stage"], r["tone"] = params[0], params[1], params[2], params[3]
        else:
            raise AssertionError(f"unexpected SQL: {s}")


@pytest.fixture()
def fake_db(monkeypatch):
    db = FakeDB()
    monkeypatch.setattr(notifications, "db", db)
    monkeypatch.setattr(notifications, "_eligible_users", lambda: list(db.users))
    return db


def task(task_id="t1", status="failed", project="proj"):
    return {"id": task_id, "base_task": {"task_id": task_id, "session_name": "Fix login"},
            "project_config_id": project, "sdlc_status": status, "current_stage": "backend", "title": "Fix login"}


def test_sync_is_idempotent_per_task_and_status(fake_db):
    notifications.sync_for_tasks([task()])
    notifications.sync_for_tasks([task()])
    assert len(fake_db.rows) == 1
    assert fake_db.rows[0]["kind"] == "task_failed"
    assert fake_db.rows[0]["stage"] == "backend"


def test_sync_skips_statuses_that_do_not_need_attention(fake_db):
    notifications.sync_for_tasks([task(status="backend_running")])
    assert fake_db.rows == []


def test_list_is_paged_five_at_a_time(fake_db):
    for i in range(7):
        notifications.sync_for_tasks([task(task_id=f"t{i}")])
    page1 = notifications.list_for_user({"id": "u1"}, page=1)
    page2 = notifications.list_for_user({"id": "u1"}, page=2)
    assert len(page1["items"]) == 5 and page1["hasMore"] is True
    assert len(page2["items"]) == 2 and page2["hasMore"] is False
    assert page1["total"] == 7


def test_mark_read_delete_and_ownership(fake_db):
    notifications.sync_for_tasks([task()])
    row_id = fake_db.rows[0]["id"]
    notifications.mark_read("u1", row_id)
    data = notifications.list_for_user({"id": "u1"})
    assert data["items"][0]["read"] is True and data["unread"] == 0
    notifications.delete_one("u1", row_id)
    assert notifications.list_for_user({"id": "u1"})["total"] == 0
    with pytest.raises(Exception):
        notifications.delete_one("other", row_id)


def test_deleted_notification_can_come_back_for_a_new_failure(fake_db):
    notifications.sync_for_tasks([task(task_id="t9")])
    first = fake_db.rows[0]["id"]
    notifications.delete_one("u1", first)
    notifications.sync_for_tasks([task(task_id="t9")])
    assert len([r for r in fake_db.rows if r["deleted_at"] is None]) == 1
    assert fake_db.rows[0]["deleted_at"] is not None
