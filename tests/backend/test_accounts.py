import asyncio
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import accounts
from backend.app.main import app


@pytest.fixture
def auth_env(tmp_path: Path, monkeypatch):
    projects = tmp_path / "projects"
    projects.mkdir()
    (projects / "demo.json").write_text("{}", encoding="utf-8")
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    monkeypatch.setenv("TASKLOOM_REVIEW_MEMBERS_PATH", str(tmp_path / "review-members.json"))
    monkeypatch.setenv("TASKLOOM_PROJECTS_PATH", str(projects))
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_USERNAME", "root")
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_PASSWORD", "rootpass123")
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin-token")
    return TestClient(app)


def login(client: TestClient, username: str, password: str) -> dict:
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def bearer(session: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {session['token']}"}


def test_bootstrap_login_and_logout(auth_env: TestClient):
    client = auth_env
    session = login(client, "ROOT", "rootpass123")
    assert session["user"]["is_super_admin"] is True
    assert client.get("/api/auth/me", headers=bearer(session)).status_code == 200
    assert client.post("/api/auth/logout", headers=bearer(session)).status_code == 200
    assert client.get("/api/auth/me", headers=bearer(session)).status_code == 401
    assert client.post("/api/auth/login", json={"username": "root", "password": "wrong-pass"}).status_code == 401


def test_super_admin_creates_team_and_owner_can_use_admin_panel(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    response = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={
            "name": "Platform",
            "slug": "platform",
            "owner_username": "owner",
            "owner_display_name": "Team owner",
            "owner_password": "ownerpass123",
        },
    )
    assert response.status_code == 201, response.text
    team = response.json()
    assert team["owner_user_id"] == team["owner"]["id"]

    owner = login(client, "owner", "ownerpass123")
    assert owner["memberships"][0]["membership_role"] == "team_admin"
    teams = client.get("/api/team", headers=bearer(owner)).json()
    assert [row["id"] for row in teams] == [team["id"]]
    assert teams[0]["owner_username"] == "owner"
    assert teams[0]["owner_display_name"] == "Team owner"

    root_teams = client.get("/api/admin/teams", headers=bearer(root)).json()
    assert root_teams[0]["owner_username"] == "owner"
    assert root_teams[0]["owner_display_name"] == "Team owner"

    members = client.get(f"/api/team/{team['id']}/members", headers=bearer(owner)).json()
    assert members[0]["username"] == "owner"
    assert members[0]["review_member_id"]


def test_team_admin_defines_member_role_and_project_stage_scope(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Delivery", "slug": "delivery", "owner_username": "lead", "owner_password": "leadpass123"},
    ).json()
    lead = login(client, "lead", "leadpass123")

    role = client.post(
        f"/api/team/{team['id']}/roles",
        headers=bearer(lead),
        json={"name": "qa_reviewer", "description": "Only QA reviews"},
    ).json()
    updated = client.put(
        f"/api/team/{team['id']}/roles/{role['id']}/permissions",
        headers=bearer(lead),
        json={"permissions": ["sdlc.view", "human_review.respond"]},
    )
    assert updated.status_code == 200, updated.text

    created = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(lead),
        json={
            "username": "reviewer1", "display_name": "Reviewer One", "password": "reviewer123",
            "role_id": role["id"], "grant_default_role": False,
        },
    )
    assert created.status_code == 201, created.text
    member = created.json()
    assert member["membership_role"] == "member"

    linked = client.post(
        f"/api/team/{team['id']}/projects",
        headers=bearer(lead),
        json={"project_id": "demo"},
    )
    assert linked.status_code == 201, linked.text

    assignment = client.post(
        f"/api/team/{team['id']}/assignments",
        headers=bearer(lead),
        json={"user_id": member["id"], "role_id": role["id"], "project_id": "demo", "stage_id": "qa"},
    )
    assert assignment.status_code == 201, assignment.text

    reviewer = login(client, "reviewer1", "reviewer123")
    assert accounts.has_permission(reviewer["user"], "human_review.respond", project_id="demo", stage_id="qa")
    assert not accounts.has_permission(reviewer["user"], "human_review.respond", project_id="demo", stage_id="backend")
    assert not accounts.has_permission(reviewer["user"], "human_review.respond", project_id="other", stage_id="qa")


def test_team_admin_cannot_create_another_team_admin(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Ops", "slug": "ops", "owner_username": "opsowner", "owner_password": "opspass123"},
    ).json()
    lead = login(client, "opsowner", "opspass123")
    other = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(lead),
        json={"username": "teammate", "password": "teammate123"},
    )
    assert other.status_code == 201, other.text
    escalated = client.patch(
        f"/api/team/{team['id']}/members/{other.json()['id']}",
        headers=bearer(lead),
        json={"membership_role": "team_admin"},
    )
    assert escalated.status_code == 403


def _team_with_two_admins(client: TestClient) -> tuple[dict, dict, str]:
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Core", "slug": "core", "owner_username": "corelead", "owner_password": "corelead123"},
    ).json()
    second = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(root),
        json={"username": "coreops", "password": "coreops123", "membership_role": "team_admin"},
    )
    assert second.status_code == 201, second.text
    return root, team, second.json()["id"]


def test_created_member_never_returns_review_token(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Token", "slug": "token", "owner_username": "tokenlead", "owner_password": "tokenlead123"},
    ).json()
    lead = login(client, "tokenlead", "tokenlead123")
    created = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(lead),
        json={"username": "plainer", "password": "plainer123"},
    )
    assert created.status_code == 201, created.text
    review_member = created.json()["review_member"]
    assert review_member["id"]
    assert "token" not in review_member


def test_team_admin_cannot_reset_other_admins_password(auth_env: TestClient):
    client = auth_env
    root, team, second_admin_id = _team_with_two_admins(client)
    lead = login(client, "corelead", "corelead123")
    escalated = client.post(
        f"/api/team/{team['id']}/members/{second_admin_id}/password",
        headers=bearer(lead),
        json={"password": "takeover123"},
    )
    assert escalated.status_code == 403
    # The system administrator keeps the authority to reset any member.
    allowed = client.post(
        f"/api/team/{team['id']}/members/{second_admin_id}/password",
        headers=bearer(root),
        json={"password": "rotation123"},
    )
    assert allowed.status_code == 200, allowed.text


def test_team_admin_cannot_deactivate_owner_or_other_admin(auth_env: TestClient):
    client = auth_env
    root, team, second_admin_id = _team_with_two_admins(client)
    lead = login(client, "corelead", "corelead123")
    ops = login(client, "coreops", "coreops123")
    owner_id = team["owner"]["id"]
    owner_deactivates_admin = client.patch(
        f"/api/team/{team['id']}/members/{second_admin_id}",
        headers=bearer(lead),
        json={"is_active": False},
    )
    assert owner_deactivates_admin.status_code == 403, owner_deactivates_admin.text
    admin_deactivates_owner = client.patch(
        f"/api/team/{team['id']}/members/{owner_id}",
        headers=bearer(ops),
        json={"is_active": False},
    )
    assert admin_deactivates_owner.status_code == 403, admin_deactivates_owner.text
    assert accounts.get_user(second_admin_id)["is_active"] is True
    assert accounts.get_user(owner_id)["is_active"] is True


def test_super_admin_can_deactivate_team_admin(auth_env: TestClient):
    client = auth_env
    root, team, second_admin_id = _team_with_two_admins(client)
    response = client.patch(
        f"/api/team/{team['id']}/members/{second_admin_id}",
        headers=bearer(root),
        json={"is_active": False},
    )
    assert response.status_code == 200, response.text
    assert accounts.get_user(second_admin_id)["is_active"] is False


def test_super_admin_can_edit_team_manager(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={
            "name": "Ops", "slug": "ops", "owner_username": "opslead",
            "owner_display_name": "Ops Lead", "owner_password": "opslead123",
        },
    ).json()
    owner_id = team["owner"]["id"]

    renamed = client.patch(
        f"/api/admin/users/{owner_id}",
        headers=bearer(root),
        json={"username": "opslead2", "display_name": "Ops Lead 2"},
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["username"] == "opslead2"
    assert renamed.json()["display_name"] == "Ops Lead 2"
    assert "password_hash" not in renamed.json()

    manager = login(client, "opslead2", "opslead123")
    deactivated = client.patch(
        f"/api/admin/users/{owner_id}",
        headers=bearer(root),
        json={"is_active": False},
    )
    assert deactivated.status_code == 200, deactivated.text
    assert deactivated.json()["is_active"] is False
    assert client.get("/api/auth/me", headers=bearer(manager)).status_code == 401
    assert client.post("/api/auth/login", json={"username": "opslead2", "password": "opslead123"}).status_code == 403

    teams = client.get("/api/admin/teams", headers=bearer(root)).json()
    assert teams[0]["owner_username"] == "opslead2"
    assert teams[0]["owner_display_name"] == "Ops Lead 2"

    reactivated = client.patch(
        f"/api/admin/users/{owner_id}",
        headers=bearer(root),
        json={"is_active": True},
    )
    assert reactivated.status_code == 200, reactivated.text
    assert login(client, "opslead2", "opslead123")["user"]["display_name"] == "Ops Lead 2"


def test_super_admin_can_reassign_team_manager(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Data", "slug": "data", "owner_username": "datalead", "owner_password": "datalead123"},
    ).json()
    replacement = client.post(
        "/api/admin/users",
        headers=bearer(root),
        json={"username": "newlead", "display_name": "New Lead", "password": "newlead123"},
    )
    assert replacement.status_code == 201, replacement.text
    replacement_id = replacement.json()["id"]

    changed = client.post(
        f"/api/admin/teams/{team['id']}/owner",
        headers=bearer(root),
        json={"user_id": replacement_id},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["owner_user_id"] == replacement_id

    previous = login(client, "datalead", "datalead123")
    assert previous["memberships"][0]["membership_role"] == "member"
    new_lead = login(client, "newlead", "newlead123")
    assert new_lead["memberships"][0]["membership_role"] == "team_admin"
    teams = client.get("/api/admin/teams", headers=bearer(root)).json()
    assert teams[0]["owner_username"] == "newlead"


def test_super_admin_user_edit_validates_username_and_self_deactivation(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Guard", "slug": "guard", "owner_username": "guardlead", "owner_password": "guardlead123"},
    )
    other = client.post(
        "/api/admin/users",
        headers=bearer(root),
        json={"username": "second", "password": "second123"},
    ).json()

    duplicate = client.patch(
        f"/api/admin/users/{other['id']}",
        headers=bearer(root),
        json={"username": "guardlead"},
    )
    assert duplicate.status_code == 409

    invalid = client.patch(
        f"/api/admin/users/{other['id']}",
        headers=bearer(root),
        json={"username": "!!"},
    )
    assert invalid.status_code == 422

    self_disable = client.patch(
        f"/api/admin/users/{root['user']['id']}",
        headers=bearer(root),
        json={"is_active": False},
    )
    assert self_disable.status_code == 409

    manager_attempt = client.patch(
        f"/api/admin/users/{other['id']}",
        headers=bearer(login(client, "guardlead", "guardlead123")),
        json={"display_name": "Hijacked"},
    )
    assert manager_attempt.status_code == 403


def test_team_scope_does_not_leak_across_teams(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    projects_dir = Path(os.environ["TASKLOOM_PROJECTS_PATH"])
    (projects_dir / "other.json").write_text("{}", encoding="utf-8")
    team_a = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Alpha", "slug": "alpha", "owner_username": "alphaowner", "owner_password": "alphaowner123"},
    ).json()
    team_b = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Beta", "slug": "beta", "owner_username": "betaowner", "owner_password": "betaowner123"},
    ).json()
    alpha = login(client, "alphaowner", "alphaowner123")
    beta = login(client, "betaowner", "betaowner123")
    assert client.post(
        f"/api/team/{team_a['id']}/projects", headers=bearer(alpha), json={"project_id": "demo"}
    ).status_code == 201
    assert client.post(
        f"/api/team/{team_b['id']}/projects", headers=bearer(beta), json={"project_id": "other"}
    ).status_code == 201
    created = client.post(
        f"/api/team/{team_a['id']}/members",
        headers=bearer(alpha),
        json={"username": "alphamember", "password": "alphamember123"},
    )
    assert created.status_code == 201, created.text
    member = login(client, "alphamember", "alphamember123")
    # The team-wide default role covers Alpha's project but never Beta's.
    assert accounts.has_permission(member["user"], "human_review.respond", project_id="demo", stage_id="qa")
    assert not accounts.has_permission(member["user"], "human_review.respond", project_id="other", stage_id="qa")
    # Alpha's team admin is likewise limited to Alpha's project.
    assert accounts.has_permission(alpha["user"], "human_review.respond", project_id="demo", stage_id="qa")
    assert not accounts.has_permission(alpha["user"], "human_review.respond", project_id="other", stage_id="qa")

def test_super_admin_cannot_manage_team_roles(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Platform", "slug": "platform", "owner_username": "owner", "owner_password": "ownerpass123"},
    ).json()
    denied = client.post(
        f"/api/team/{team['id']}/roles",
        headers=bearer(root),
        json={"name": "release_manager", "description": "Release management"},
    )
    assert denied.status_code == 403
    assert client.get(f"/api/team/{team['id']}/roles", headers=bearer(root)).status_code == 403

    owner = login(client, "owner", "ownerpass123")
    created = client.post(
        f"/api/team/{team['id']}/roles",
        headers=bearer(owner),
        json={"name": "release_manager", "description": "Release management"},
    )
    assert created.status_code == 201, created.text


def test_member_cannot_create_project_but_can_edit_ai_settings_of_linked_project(
    auth_env: TestClient, tmp_path: Path, monkeypatch,
):
    from backend.app import main as main_module
    from backend.app.models import ProjectAISettings, SDLCProjectConfig
    from backend.app.services import SDLCProjectManager

    client = auth_env
    projects = SDLCProjectManager(tmp_path / "sdlc-projects")
    projects.save_project(SDLCProjectConfig(id="demo", name="Demo", ai_settings=ProjectAISettings()))
    monkeypatch.setattr(main_module, "sdlc_project_manager", projects)

    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Delivery", "slug": "delivery", "owner_username": "lead", "owner_password": "leadpass123"},
    ).json()
    lead = login(client, "lead", "leadpass123")
    assert client.post(
        f"/api/team/{team['id']}/projects", headers=bearer(lead), json={"project_id": "demo"}
    ).status_code == 201
    created = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(lead),
        json={"username": "member1", "password": "member12345"},
    )
    assert created.status_code == 201, created.text
    member = login(client, "member1", "member12345")

    payload = projects.get_project("demo").model_dump(mode="json")
    payload["id"] = "new-project"
    payload["name"] = "New project"
    assert client.post("/api/sdlc/projects", headers=bearer(member), json=payload).status_code == 403
    assert client.put("/api/sdlc/projects/demo", headers=bearer(member), json=payload).status_code == 403

    updated = client.put(
        "/api/sdlc/projects/demo/ai-settings",
        headers=bearer(member),
        json={"default_model": "qwen3.5:0.8b"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["default_model"] == "qwen3.5:0.8b"


def test_final_approval_requires_team_admin_session_when_accounts_exist(
    auth_env: TestClient, tmp_path: Path, monkeypatch,
):
    from backend.app import main as main_module
    from backend.app.models import RunStatus, SDLCStatus, SDLCTask, TaskState
    from backend.app.services import SDLCProjectManager, SDLCTaskManager

    client = auth_env
    manager = SDLCTaskManager(data_dir=tmp_path / "tasks")
    monkeypatch.setattr(main_module, "sdlc_task_manager", manager)
    monkeypatch.setattr(main_module, "sdlc_project_manager", SDLCProjectManager(tmp_path / "sdlc-projects"))
    base = TaskState(
        id="t1", task_id="t1", project_path=".", branch="tasks/t1", status=RunStatus.queued, step="sdlc",
    )
    task = SDLCTask(
        base_task=base, title="Shop", current_stage="qa", current_agent="qa", project_config_id="p",
        sdlc_status=SDLCStatus.pending_approval,
    )
    asyncio.run(manager.save_task(task))

    root = login(client, "root", "rootpass123")
    assert client.post("/api/sdlc/tasks/t1/approve").status_code == 401
    assert client.post("/api/sdlc/tasks/t1/approve", headers=bearer(root)).status_code == 403

    client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Delivery", "slug": "delivery", "owner_username": "lead", "owner_password": "leadpass123"},
    )
    lead = login(client, "lead", "leadpass123")
    assert client.post("/api/sdlc/tasks/t1/approve", headers=bearer(lead)).status_code == 403
    assert client.get("/api/sdlc/metrics", headers=bearer(lead)).json()["total"] == 0
    (Path(os.environ["TASKLOOM_PROJECTS_PATH"]) / "p.json").write_text("{}")
    accounts._link_project(lead["memberships"][0]["team_id"], "p")
    assert client.get("/api/sdlc/metrics", headers=bearer(lead)).json()["total"] == 1
    response = client.post("/api/sdlc/tasks/t1/approve", headers=bearer(lead))
    assert response.status_code == 200, response.text
    assert response.json()["sdlc_status"] == "done"


def test_stage_scoped_member_sees_linked_project(auth_env: TestClient, tmp_path: Path, monkeypatch):
    from backend.app import main as main_module
    from backend.app.models import SDLCProjectConfig
    from backend.app.services import SDLCProjectManager

    client = auth_env
    projects_dir = Path(os.environ["TASKLOOM_PROJECTS_PATH"])
    (projects_dir / "other.json").write_text("{}", encoding="utf-8")
    projects = SDLCProjectManager(tmp_path / "sdlc-projects")
    projects.save_project(SDLCProjectConfig(id="demo", name="Demo"))
    projects.save_project(SDLCProjectConfig(id="other", name="Other"))
    monkeypatch.setattr(main_module, "sdlc_project_manager", projects)

    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "dws", "slug": "dws", "owner_username": "lead", "owner_password": "leadpass123"},
    ).json()
    lead = login(client, "lead", "leadpass123")
    for project_id in ("demo", "other"):
        assert client.post(
            f"/api/team/{team['id']}/projects", headers=bearer(lead), json={"project_id": project_id}
        ).status_code == 201

    role = client.post(
        f"/api/team/{team['id']}/roles",
        headers=bearer(lead),
        json={"name": "stage_reviewer", "description": "Single stage reviewer"},
    ).json()
    assert client.put(
        f"/api/team/{team['id']}/roles/{role['id']}/permissions",
        headers=bearer(lead),
        json={"permissions": ["sdlc.view", "human_review.respond"]},
    ).status_code == 200
    created = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(lead),
        json={
            "username": "stageuser", "password": "stageuser123",
            "role_id": role["id"], "grant_default_role": False,
        },
    )
    assert created.status_code == 201, created.text
    member = created.json()
    assignment = client.post(
        f"/api/team/{team['id']}/assignments",
        headers=bearer(lead),
        json={"user_id": member["id"], "role_id": role["id"], "project_id": "demo", "stage_id": "backend"},
    )
    assert assignment.status_code == 201, assignment.text

    member_session = login(client, "stageuser", "stageuser123")
    assert accounts.can_access_project(member_session["user"], "demo")
    assert not accounts.can_access_project(member_session["user"], "other")
    assert accounts.has_permission(
        member_session["user"], "human_review.respond", project_id="demo", stage_id="backend"
    )
    assert not accounts.has_permission(
        member_session["user"], "human_review.respond", project_id="demo", stage_id="frontend"
    )
    listed = client.get("/api/sdlc/projects", headers=bearer(member_session))
    assert listed.status_code == 200, listed.text
    assert [project["id"] for project in listed.json()] == ["demo"]


def test_existing_global_user_can_join_another_team_without_duplicate_record(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    alpha = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Alpha", "slug": "alpha", "owner_username": "alphaowner", "owner_password": "alphaowner123"},
    ).json()
    beta = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Beta", "slug": "beta", "owner_username": "betaowner", "owner_password": "betaowner123"},
    ).json()
    alpha_owner = login(client, "alphaowner", "alphaowner123")
    beta_owner = login(client, "betaowner", "betaowner123")

    created = client.post(
        f"/api/team/{alpha['id']}/members",
        headers=bearer(alpha_owner),
        json={"username": "shared", "display_name": "Shared Person", "password": "sharedpass123"},
    )
    assert created.status_code == 201, created.text
    created_body = created.json()
    assert created_body["created"] is True

    attached = client.post(
        f"/api/team/{beta['id']}/members",
        headers=bearer(beta_owner),
        json={"username": "SHARED", "display_name": "Should Not Rename"},
    )
    assert attached.status_code == 201, attached.text
    attached_body = attached.json()
    assert attached_body["created"] is False
    assert attached_body["id"] == created_body["id"]
    assert attached_body["display_name"] == "Shared Person"

    # The original credentials remain in effect after attaching to the second team.
    assert login(client, "shared", "sharedpass123")["user"]["id"] == created_body["id"]
    assert client.post(
        "/api/auth/login", json={"username": "shared", "password": "Should Not Rename"}
    ).status_code == 401

    duplicate = client.post(
        f"/api/team/{alpha['id']}/members",
        headers=bearer(alpha_owner),
        json={"username": "shared"},
    )
    assert duplicate.status_code == 409

    missing_password = client.post(
        f"/api/team/{alpha['id']}/members",
        headers=bearer(alpha_owner),
        json={"username": "brandnew"},
    )
    assert missing_password.status_code == 422

    users = client.get("/api/admin/users", headers=bearer(root)).json()
    matches = [user for user in users if user["username"] == "shared"]
    assert len(matches) == 1
    memberships = {row["team_id"]: row for row in matches[0]["memberships"]}
    assert set(memberships) == {alpha["id"], beta["id"]}
    assert memberships[alpha["id"]]["team_name"] == "Alpha"
    assert memberships[beta["id"]]["team_name"] == "Beta"
    assert memberships[alpha["id"]]["membership_role"] == "member"


def test_team_admin_cannot_attach_existing_super_admin_to_team(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Guard", "slug": "guard", "owner_username": "guardowner", "owner_password": "guardowner123"},
    ).json()
    owner = login(client, "guardowner", "guardowner123")
    response = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(owner),
        json={"username": "root"},
    )
    assert response.status_code == 403

    added = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(root),
        json={"username": "root", "membership_role": "member"},
    )
    assert added.status_code == 201, added.text
    assert added.json()["created"] is False


def test_team_user_options_returns_searchable_existing_users(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Suggest", "slug": "suggest", "owner_username": "suggestowner", "owner_password": "suggestowner123"},
    ).json()
    owner = login(client, "suggestowner", "suggestowner123")
    created_member = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(owner),
        json={"username": "alreadyin", "display_name": "Already In Team", "password": "alreadyin123"},
    )
    assert created_member.status_code == 201, created_member.text
    assert client.post(
        "/api/admin/users",
        headers=bearer(root),
        json={"username": "availableuser", "display_name": "Available Person", "password": "available123"},
    ).status_code == 201

    listed = client.get(f"/api/team/{team['id']}/user-options", headers=bearer(owner))
    assert listed.status_code == 200, listed.text
    usernames = [row["username"] for row in listed.json()]
    assert "availableuser" in usernames
    assert "alreadyin" not in usernames
    assert "suggestowner" not in usernames
    assert "root" not in usernames
    assert all(set(row) == {"id", "username", "display_name", "is_active"} for row in listed.json())

    filtered = client.get(
        f"/api/team/{team['id']}/user-options", headers=bearer(owner), params={"q": "AVAIL"}
    )
    assert filtered.status_code == 200, filtered.text
    assert [row["username"] for row in filtered.json()] == ["availableuser"]

    member = login(client, "alreadyin", "alreadyin123")
    forbidden = client.get(f"/api/team/{team['id']}/user-options", headers=bearer(member))
    assert forbidden.status_code == 403

    # Blank passwords from the form are treated as omitted, not as a length error.
    blank = client.post(
        f"/api/team/{team['id']}/members",
        headers=bearer(owner),
        json={"username": "availableuser", "password": ""},
    )
    assert blank.status_code == 201, blank.text
    assert blank.json()["created"] is False


def test_project_admin_and_discovery_are_scoped(auth_env, tmp_path, monkeypatch):
    from backend.app import main
    from backend.app.services import SDLCProjectManager, SDLCTaskManager
    from backend.app.task_discovery import TaskDiscoveryService
    client = auth_env
    projects = SDLCProjectManager(Path(os.environ["TASKLOOM_PROJECTS_PATH"]))
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    discovery = TaskDiscoveryService(projects, SDLCTaskManager(tmp_path / "tasks"), tmp_path / "drafts", projects.secrets)
    monkeypatch.setattr(main, "task_discovery_service", discovery)
    root = login(client, "root", "rootpass123")
    for name in ("alpha", "beta"):
        assert client.post("/api/admin/teams", headers=bearer(root), json={
            "name": name, "slug": name, "owner_username": name, "owner_password": "testpassword",
        }).status_code == 201
    a, b = [bearer(login(client, name, "testpassword")) for name in ("alpha", "beta")]
    path = "/api/sdlc/projects"
    assert client.post(path, headers=a, json={"id": "new", "name": "New"}).status_code == 200
    assert [r["id"] for r in client.get(path, headers=a).json()] == ["new"]
    assert client.get(path, headers=b).json() == []
    assert client.delete(path + "/new", headers=b).status_code == 403
    for route in ("combos/demo", "profiles/fast"):
        assert client.post(f"/api/execution/{route}/apply", headers=b, json={"project_id": "new"}).status_code == 403
    assert client.get("/api/integrations/jira").status_code == 401
    assert client.get("/api/mcp/servers").status_code == 401
    assert client.get(path + "/new/default-workflow", headers=b).status_code == 403
    drafts = "/api/task-discovery/sessions"
    row = client.post(drafts, headers=a, json={"project_id": "new", "initial_request": "private"})
    assert row.status_code == 201, row.text
    assert client.get(drafts + "?project_id=new", headers=a).json()[0]["title"] == "private"
    assert client.get(drafts + "?project_id=new", headers=b).status_code == 403
    url = drafts + "/" + row.json()["id"]
    assert client.get("/api/task-discovery/projects", headers=a).json()[0]["can_create_task"] is False
    draft_headers = {**a, "X-Taskloom-Admin-Token": os.environ["TASKLOOM_ADMIN_TOKEN"]}
    assert client.post(url + "/jira/skip", headers=draft_headers).status_code == 200
    assert client.post(url + "/jira/select", headers=draft_headers, json={"key": "PODW-202"}).status_code == 403
    assert client.post(url + "/approve", headers=draft_headers).status_code == 403
    session = client.get("/api/auth/me", headers=draft_headers).json()
    team = session["memberships"][0]["team_id"]
    role = accounts._role_by_name(team, "analyst")
    user_id = session["user"]["id"]
    project_manager = accounts._role_by_name(team, "project_manager")
    reviewer = accounts._role_by_name(team, "reviewer")
    accounts._create_assignment(team, user_id, project_manager["id"], "new", None, None)
    accounts._create_assignment(team, user_id, project_manager["id"], "new", "backend", None)
    accounts._create_assignment(team, user_id, reviewer["id"], "new", "analysis", None)
    assert client.get("/api/task-discovery/projects", headers=draft_headers).json()[0]["can_create_task"] is False
    assert client.post(url + "/approve", headers=draft_headers).status_code == 403

    analysis_assignment = accounts._create_assignment(team, user_id, project_manager["id"], "new", "analysis", None)
    assert client.get("/api/task-discovery/projects", headers=draft_headers).json()[0]["can_create_task"] is True
    assert client.post(url + "/approve", headers=draft_headers).status_code == 409

    accounts._delete_assignment(team, analysis_assignment["id"])
    accounts._create_assignment(team, user_id, role["id"], "new", None, None)
    assert client.get("/api/task-discovery/projects", headers=draft_headers).json()[0]["can_create_task"] is True
    assert client.post(url + "/approve", headers=draft_headers).status_code == 409

    assert client.get(url, headers=b).status_code == 403
    assert client.get(url, headers=bearer(root)).status_code == 403
    assert client.get(url).status_code == 401
    assert client.get("/api/releases").status_code == 401
    assert client.get("/api/sdlc/metrics").status_code == 401


def test_orchestration_registers_team_project_and_limits_progress(auth_env, tmp_path, monkeypatch):
    from backend.app import main
    from backend.app.project_creation_models import ProjectCreationConfig, ProjectSpecification
    from backend.app.services import SDLCProjectManager

    client = auth_env
    manager = SDLCProjectManager(Path(os.environ["TASKLOOM_PROJECTS_PATH"]))
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    service = main.ProjectOrchestrationService(tmp_path / "jobs", main._register_created_project)
    monkeypatch.setattr(main, "_orchestration_service", service)
    root = login(client, "root", "rootpass123")
    for name in ("alpha", "beta"):
        client.post("/api/admin/teams", headers=bearer(root), json={
            "name": name, "slug": name, "owner_username": name, "owner_password": "testpassword",
        })
    a, b = [login(client, name, "testpassword") for name in ("alpha", "beta")]
    spec = ProjectSpecification(project_name="New", project_id="new", enabled_stages=["analysis"])
    config = ProjectCreationConfig(specification=spec, base_directory=str(tmp_path), use_ai_discovery=False)
    async def skip_git(*args, **kwargs):
        return {"repository": str(tmp_path / "new")}
    monkeypatch.setattr(service, "_initialize_git", skip_git)
    job = service.create_orchestration(config, owner=a["user"]["id"], team_id=a["memberships"][0]["team_id"])
    asyncio.run(service.execute_orchestration(job.session_id))
    final = service.get_orchestration(job.session_id)
    assert final.status == "completed", final.error
    assert accounts.can_access_project(a["user"], "new")
    assert not accounts.can_access_project(b["user"], "new")
    path = "/api/project-creation/progress/" + job.session_id
    assert client.get(path, headers=bearer(a)).status_code == 200
    assert client.get(path, headers=bearer(b)).status_code == 403
    assert client.get("/api/workspace/tree", params={"project_path": str(tmp_path / "new")},
                      headers=bearer(b)).status_code == 403


def test_explicit_stage_owner_cannot_be_bypassed_by_team_admin_or_super_admin(auth_env: TestClient):
    client = auth_env
    root = login(client, "root", "rootpass123")
    team = client.post(
        "/api/admin/teams",
        headers=bearer(root),
        json={"name": "Owners", "slug": "owners", "owner_username": "ownerslead", "owner_password": "ownerslead123"},
    ).json()
    lead = login(client, "ownerslead", "ownerslead123")
    assert client.post(
        f"/api/team/{team['id']}/projects", headers=bearer(lead), json={"project_id": "demo"}
    ).status_code == 201
    role = client.post(
        f"/api/team/{team['id']}/roles", headers=bearer(lead),
        json={"name": "stage_owner", "description": "Owns one stage"},
    ).json()
    assert client.put(
        f"/api/team/{team['id']}/roles/{role['id']}/permissions", headers=bearer(lead),
        json={"permissions": ["sdlc.view", "human_review.respond", "human_intervention.respond"]},
    ).status_code == 200
    member = client.post(
        f"/api/team/{team['id']}/members", headers=bearer(lead),
        json={"username": "stageowner", "display_name": "Stage Owner", "password": "stageowner123",
              "grant_default_role": False},
    ).json()
    assert client.post(
        f"/api/team/{team['id']}/assignments", headers=bearer(lead),
        json={"user_id": member["id"], "role_id": role["id"], "project_id": "demo", "stage_id": "qa"},
    ).status_code == 201
    owner = login(client, "stageowner", "stageowner123")

    # The explicit owner of `qa` is the only one who may answer that stage.
    assert accounts.can_act_on_stage(owner["user"], "human_review.respond", project_id="demo", stage_id="qa")
    assert not accounts.can_act_on_stage(owner["user"], "human_review.respond", project_id="demo", stage_id="backend")
    assert not accounts.can_act_on_stage(lead["user"], "human_review.respond", project_id="demo", stage_id="qa")
    assert not accounts.can_act_on_stage(root["user"], "human_review.respond", project_id="demo", stage_id="qa")
    # A stage with no explicit owner keeps the normal rules.
    assert accounts.can_act_on_stage(lead["user"], "human_review.respond", project_id="demo", stage_id="backend")
    assert accounts.can_act_on_stage(root["user"], "human_review.respond", project_id="demo", stage_id="backend")

    owners = accounts.project_stage_owners("demo")
    assert len(owners) == 1
    assert owners[0]["stage_id"] == "qa"
    assert owners[0]["user_id"] == member["id"]
    assert owners[0]["username"] == "stageowner"
    assert set(owners[0]["permissions"]) == {"sdlc.view", "human_review.respond", "human_intervention.respond"}
