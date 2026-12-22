from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import main as main_module
from backend.app.main import app, task_workers, tasks
from backend.app.models import ChatMessage, RunStatus, TaskState


@pytest.fixture
def conversation_env(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    monkeypatch.setenv("TASKLOOM_REVIEW_MEMBERS_PATH", str(tmp_path / "review-members.json"))
    monkeypatch.setenv("TASKLOOM_PROJECTS_PATH", str(tmp_path / "projects"))
    monkeypatch.setenv("TASKLOOM_SESSIONS_PATH", str(tmp_path / "sessions.json"))
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_USERNAME", "root")
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_PASSWORD", "rootpass123")
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin-token")

    async def no_follow_up(message: str, state: TaskState) -> None:
        return None

    async def no_todo_queue(state: TaskState) -> None:
        return None

    monkeypatch.setattr(main_module, "run_follow_up", no_follow_up)
    monkeypatch.setattr(main_module, "advance_todo_queue", no_todo_queue)

    original_tasks = dict(tasks)
    original_workers = dict(task_workers)
    tasks.clear()
    task_workers.clear()
    try:
        yield TestClient(app)
    finally:
        for worker in task_workers.values():
            if hasattr(worker, "cancel"):
                worker.cancel()
        tasks.clear()
        tasks.update(original_tasks)
        task_workers.clear()
        task_workers.update(original_workers)


def login(client: TestClient, username: str, password: str) -> dict:
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def bearer(session: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {session['token']}"}


def create_team(client: TestClient, root: dict, name: str, slug: str, owner: str) -> dict:
    response = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={
            "name": name,
            "slug": slug,
            "owner_username": owner,
            "owner_password": f"{owner}pass123",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_member(client: TestClient, team: dict, team_admin: dict, username: str) -> dict:
    response = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(team_admin),
        json={"username": username, "display_name": username.title(), "password": f"{username}pass123"},
    )
    assert response.status_code == 201, response.text
    return login(client, username, f"{username}pass123")


def make_task(run_id: str, owner_user_id: str | None, *, status: RunStatus = RunStatus.passed) -> TaskState:
    return TaskState(
        id=run_id,
        task_id=run_id,
        session_name=run_id,
        owner_user_id=owner_user_id,
        project_path=".",
        branch=f"tasks/{run_id}",
        status=status,
        step="Ready",
        codex_thread_id="thread-1",
        messages=[ChatMessage(role="user", content="hello"), ChatMessage(role="assistant", content="hi")],
    )


@pytest.fixture
def team_members(conversation_env: TestClient):
    client = conversation_env
    root = login(client, "root", "rootpass123")
    team = create_team(client, root, "Platform", "platform", "lead")
    lead = login(client, "lead", "leadpass123")
    alice = create_member(client, team, lead, "alice")
    bob = create_member(client, team, lead, "bob")
    return client, root, team, lead, alice, bob


def test_recent_conversations_are_private_to_each_user(team_members):
    client, root, _team, _lead, alice, bob = team_members
    tasks["alice-run"] = make_task("alice-run", alice["user"]["id"])
    tasks["bob-run"] = make_task("bob-run", bob["user"]["id"])

    alice_items = client.get("/api/tasks", headers=bearer(alice)).json()
    bob_items = client.get("/api/tasks", headers=bearer(bob)).json()
    root_items = client.get("/api/tasks", headers=bearer(root)).json()

    assert [item["id"] for item in alice_items] == ["alice-run"]
    assert [item["id"] for item in bob_items] == ["bob-run"]
    assert {item["id"] for item in root_items} == {"alice-run", "bob-run"}
    assert client.get("/api/tasks/alice-run", headers=bearer(alice)).status_code == 200
    assert client.get("/api/tasks/bob-run", headers=bearer(alice)).status_code == 403


def test_team_member_can_read_and_continue_a_shared_conversation(team_members):
    client, _root, team, _lead, alice, bob = team_members
    tasks["alice-run"] = make_task("alice-run", alice["user"]["id"])

    shared = client.patch(
        "/api/tasks/alice-run/share",
        headers=bearer(alice),
        json={"team_id": team["id"]},
    )
    assert shared.status_code == 200, shared.text
    assert shared.json()["shared_team_id"] == team["id"]

    bob_items = client.get("/api/tasks", headers=bearer(bob)).json()
    assert [item["id"] for item in bob_items] == ["alice-run"]
    assert client.get("/api/tasks/alice-run", headers=bearer(bob)).status_code == 200

    reply = client.post(
        "/api/tasks/alice-run/messages",
        headers=bearer(bob),
        json={"message": "please continue"},
    )
    assert reply.status_code == 202, reply.text
    assert reply.json()["messages"][-1]["content"] == "please continue"

    assert client.patch("/api/tasks/alice-run", headers=bearer(bob), json={"session_name": "hijack"}).status_code == 403
    assert client.patch("/api/tasks/alice-run/role", headers=bearer(bob), json={"role": "developer"}).status_code == 403
    assert client.patch("/api/tasks/alice-run/share", headers=bearer(bob), json={"team_id": None}).status_code == 403
    assert client.delete("/api/tasks/alice-run", headers=bearer(bob)).status_code == 403


def test_owner_controls_sharing_and_only_own_teams_are_allowed(team_members):
    client, root, team, _lead, alice, bob = team_members
    other_team = create_team(client, root, "Beta", "beta", "betaowner")
    tasks["alice-run"] = make_task("alice-run", alice["user"]["id"])

    foreign = client.patch("/api/tasks/alice-run/share", headers=bearer(alice), json={"team_id": other_team["id"]})
    assert foreign.status_code == 403
    assert client.patch("/api/tasks/alice-run/share", headers=bearer(alice), json={"team_id": "not-a-uuid"}).status_code == 404
    assert client.patch("/api/tasks/alice-run/share", headers=bearer(bob), json={"team_id": team["id"]}).status_code == 403

    assert client.patch("/api/tasks/alice-run/share", headers=bearer(alice), json={"team_id": team["id"]}).status_code == 200
    assert [item["id"] for item in client.get("/api/tasks", headers=bearer(bob)).json()] == ["alice-run"]

    private = client.patch("/api/tasks/alice-run/share", headers=bearer(alice), json={"team_id": None})
    assert private.status_code == 200
    assert private.json()["shared_team_id"] is None
    assert client.get("/api/tasks", headers=bearer(bob)).json() == []
    assert client.get("/api/tasks/alice-run", headers=bearer(bob)).status_code == 403

    # The system administrator may inspect and share any conversation.
    assert client.patch("/api/tasks/alice-run/share", headers=bearer(root), json={"team_id": other_team["id"]}).status_code == 200


def test_legacy_unowned_conversation_requires_explicit_sharing(team_members):
    client, root, team, _lead, alice, bob = team_members
    tasks["legacy-run"] = make_task("legacy-run", None)
    assert client.get("/api/tasks", headers=bearer(alice)).json() == []
    assert client.get("/api/tasks/legacy-run", headers=bearer(alice)).status_code == 403
    assert client.get("/api/tasks/legacy-run/events", headers=bearer(alice)).status_code == 403
    assert client.patch("/api/tasks/legacy-run/share", headers=bearer(root), json={"team_id": team["id"]}).status_code == 200
    assert client.get("/api/tasks/legacy-run", headers=bearer(bob)).json()["owner_user_id"] is None
    assert client.patch("/api/tasks/legacy-run", headers=bearer(alice), json={"session_name": "mine"}).status_code == 403


def test_new_conversation_records_the_signed_in_owner(team_members, monkeypatch, tmp_path: Path):
    client, _root, _team, _lead, alice, _bob = team_members
    project = tmp_path / "repo"
    (project / ".git").mkdir(parents=True)

    async def clean_preflight(repo, branch, confirmed):
        return "main", False

    monkeypatch.setattr(main_module, "task_branch_preflight", clean_preflight)
    monkeypatch.setattr(main_module, "save_tasks", lambda states: None)
    monkeypatch.setattr(main_module.asyncio, "create_task", lambda coroutine: coroutine.close())

    response = client.post(
        "/api/tasks",
        headers=bearer(alice),
        json={"project_path": str(project), "task_id": "DWS-225", "request": "add a useful feature"},
    )

    assert response.status_code == 202, response.text
    assert response.json()["owner_user_id"] == alice["user"]["id"]


def test_only_system_admin_can_assign_an_unowned_conversation_once(team_members):
    client, root, team, lead, alice, bob = team_members
    tasks["old"] = make_task("old", None)
    path = "/api/admin/unowned-conversations"
    assert client.get(path, headers=bearer(alice)).status_code == 403
    assert client.get(path, headers=bearer(root)).json()[0]["id"] == "old"
    target = f"{path}/old/{alice['user']['id']}"
    assert client.put(target, headers=bearer(lead)).status_code == 403
    assert client.put(target, headers=bearer(root)).status_code == 200
    assert client.put(target, headers=bearer(root)).status_code == 409
    assert client.get("/api/tasks/old", headers=bearer(alice)).status_code == 200
    assert client.get("/api/tasks/old/events", headers=bearer(alice)).text.startswith("data: ")
    assert client.get("/api/tasks/old", headers=bearer(bob)).status_code == 403


def test_private_preferences_follow_access_to_shared_chat(team_members):
    client, root, team, lead, alice, bob = team_members
    tasks["shared"] = make_task("shared", alice["user"]["id"])
    path = "/api/conversation-preferences"
    item = path + "/shared"
    data = {"category": "طراحی", "favorite": True}
    assert client.get(path).status_code == 401
    assert client.put(item, headers=bearer(bob), json=data).status_code == 403
    assert client.put(item, headers=bearer(alice), json=data).json() == data
    assert client.put(item, headers=bearer(alice), json={"category": "a" * 61}).status_code == 422
    assert client.patch("/api/tasks/shared/share", headers=bearer(alice), json={"team_id": team["id"]}).is_success
    assert client.get(path, headers=bearer(bob)).json() == {}
    assert client.get(path, headers=bearer(root)).json() == {}
    assert client.put(item, headers=bearer(bob), json={"category": " QA "}).json()["category"] == "QA"
    assert client.get(path, headers=bearer(alice)).json() == {"shared": data}
    assert client.patch("/api/tasks/shared/share", headers=bearer(alice), json={"team_id": None}).is_success
    assert client.get(path, headers=bearer(bob)).json() == {}
    assert client.put(item, headers=bearer(bob), json=data).status_code == 403
    assert client.put(item, headers=bearer(alice), json={}).is_success
    assert client.get(path, headers=bearer(alice)).json() == {}


def test_health_reports_storage_outage_without_connection_details(monkeypatch):
    from backend.app import db
    def unavailable():
        raise db.StorageError("private host")
    monkeypatch.setattr(db, "is_enabled", lambda: True)
    monkeypatch.setattr(db, "check_storage", unavailable)
    response = TestClient(app).get("/api/health")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable", "storage": "postgres"}


def test_health_checks_postgres_and_keeps_success_response(monkeypatch):
    from backend.app import db
    calls = []
    monkeypatch.setattr(db, "is_enabled", lambda: True)
    monkeypatch.setattr(db, "check_storage", lambda: calls.append(True))
    response = TestClient(app).get("/api/health")
    assert calls == [True]
    assert response.json() == {"status": "ok"}
    assert response.headers["X-Taskloom-Storage"] == "postgres"


def test_live_socket_scopes_changes_and_revokes_logout(team_members):
    from backend.app import live
    from starlette.websockets import WebSocketDisconnect

    client, _, team, _, alice, bob = team_members
    with client.websocket_connect("/api/live") as ws:
        ws.send_json({"token": alice["token"]})
        assert ws.receive_json() == {"type": "ready"}
        live.publish("tasks", owner=bob["user"]["id"], key="secret")
        live.publish("sdlc", project="other-team")
        live.publish("preferences", owner=alice["user"]["id"])
        assert ws.receive_json() == {"type": "change", "topics": ["preferences"], "projects": []}
        live.publish("tasks", team=team["id"], key="shared")
        assert ws.receive_json()["topics"] == ["tasks"]
        client.post("/api/auth/logout", headers=bearer(alice))
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
        assert closed.value.code == 4401


def test_live_socket_rejects_bad_token_and_origin(conversation_env):
    from starlette.websockets import WebSocketDisconnect

    with conversation_env.websocket_connect("/api/live") as ws:
        ws.send_json({"token": "invalid"})
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
        assert closed.value.code == 4401
    with pytest.raises(WebSocketDisconnect):
        with conversation_env.websocket_connect("/api/live", headers={"origin": "https://other.invalid"}):
            pass


def test_live_share_and_unshare_invalidate_previous_team(team_members):
    client, _, team, _, alice, bob = team_members
    tasks["shared-run"] = make_task("shared-run", alice["user"]["id"])
    with client.websocket_connect("/api/live") as ws:
        ws.send_json({"token": bob["token"]})
        assert ws.receive_json()["type"] == "ready"
        for team_id, expected in [(team["id"], 200), (None, 403)]:
            response = client.patch("/api/tasks/shared-run/share", headers=bearer(alice), json={"team_id": team_id})
            assert response.status_code == 200
            assert ws.receive_json() == {"type": "change", "topics": ["tasks"], "projects": []}
            assert client.get("/api/tasks/shared-run", headers=bearer(bob)).status_code == expected
