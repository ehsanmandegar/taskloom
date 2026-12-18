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
