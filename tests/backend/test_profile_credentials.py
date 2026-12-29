"""Profile API boundaries and runtime selection. No network calls or live credentials."""
import asyncio
import json
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from backend.app import cli_accounts, execution_combos, jira_integration, main, personal_credentials
from backend.app.services import SDLCProjectManager
from backend.app.task_discovery import TaskDiscoveryService


@pytest.fixture
def profile(tmp_path, monkeypatch):
    projects = SDLCProjectManager(tmp_path / "projects")
    service = TaskDiscoveryService(projects, None, tmp_path / "discovery", projects.secrets)
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    monkeypatch.setattr(main, "task_discovery_service", service)
    monkeypatch.setattr(main.accounts, "auth_configured", lambda: True)

    def session(request):
        user = request.headers.get("authorization")
        if user:
            return {"user": {"id": user}, "memberships": [], "team_admin_projects": []}

    monkeypatch.setattr(main.accounts, "current_session", session)
    monkeypatch.setenv("JIRA_BASE_URL", BASE)
    monkeypatch.setenv("JIRA_TOKEN", "system-token")
    monkeypatch.setenv("JIRA_USERNAME", "system-name")
    monkeypatch.setenv("JIRA_PASSWORD", "system-password")
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "admin-only")
    monkeypatch.delenv("TASKLOOM_CLI_USERS_DIR", raising=False)
    projects.secrets.set(jira_integration.CONNECTION_KEY, json.dumps({"url": BASE, "secret": "shared-token"}))
    return TestClient(main.app), projects.secrets


BASE = "https://jira.example.test"
URL = "/api/integrations/jira"
ALICE = {"Authorization": "alice"}
BOB = {"Authorization": "bob"}


@pytest.mark.parametrize("mode,username,secret", [
    ("token", "", "alice-personal"), ("basic", "alice", "personal pass"), ("cookie", "", "JSESSIONID=abc"),
])
def test_jira_profile_is_private_and_drives_discovery(profile, monkeypatch, mode, username, secret):
    client, store = profile
    connect = AsyncMock(return_value={"account": "Alice"})
    projects = AsyncMock(return_value=[{"key": "TEST", "name": "Demo"}])
    monkeypatch.setattr(jira_integration, "connect", connect)
    monkeypatch.setattr(jira_integration, "list_projects", projects)
    assert client.get(URL).status_code == 401
    assert client.get(URL, headers=ALICE).json()["server_managed"]
    assert client.get(URL, headers=ALICE).json()["username"] == ""
    body = {"url": BASE, "auth_mode": mode, "username": username, "secret": secret}
    assert client.put(URL, headers=ALICE, json={**body, "secret": ""}).status_code == 400
    assert client.put(URL, headers=ALICE, json={**body, "url": "https://other.invalid"}).status_code == 400
    connect.assert_not_awaited()
    saved = client.put(URL, headers=ALICE, json=body)
    assert saved.status_code == 200 and saved.json()["account"] == "Alice"
    assert secret not in saved.text and secret not in client.get(URL, headers=ALICE).text
    assert client.get(URL + "/projects", headers=BOB).status_code == 400
    projects.assert_not_awaited()
    assert client.get(URL + "/projects", headers=ALICE).status_code == 200
    assert projects.await_args.args == (BASE, username, secret)
    assert client.delete(URL, headers=BOB).status_code == 200
    assert client.get(URL, headers=ALICE).json()["connected"]
    connect.side_effect = jira_integration.JiraError("Denied")
    assert client.put(URL, headers=ALICE, json={**body, "secret": "bad"}).status_code == 400
    assert client.get(URL, headers=ALICE).json()["connected"]
    assert not client.delete(URL, headers=ALICE).json()["connected"]
    assert client.get(URL + "/projects", headers=ALICE).status_code == 400
    assert json.loads(store.get(jira_integration.CONNECTION_KEY))["secret"] == "shared-token"


def test_personal_ai_keys_isolated_and_available_to_children(profile, monkeypatch):
    client, store = profile
    root = "/api/me/ai-keys"
    assert client.get(root).status_code == 401
    assert client.put(root + "/unknown", json={"token":"bad"}, headers=ALICE).status_code == 404
    for provider in personal_credentials.AI_KEYS:
        response = client.put(root + "/" + provider, headers=ALICE, json={"token": provider + "-secret"})
        assert response.json() == {"token_saved": True}
    assert "secret" not in client.get(root, headers=ALICE).text
    assert not any(item["token_saved"] for item in client.get(root, headers=BOB).json().values())
    monkeypatch.setenv("AVALAI_API_KEY", "instance-key")

    async def lookup(user):
        with personal_credentials.as_user(store, user):
            await asyncio.sleep(0)
            return execution_combos.apply_combo_env("claude", "avalai", {})["env"]["ANTHROPIC_AUTH_TOKEN"]

    async def concurrent():
        return await asyncio.gather(lookup("alice"), lookup("bob"))

    assert asyncio.run(concurrent()) == ["avalai-secret", "instance-key"]
    with personal_credentials.as_user(store, "alice"):
        env = cli_accounts.command_options("codex")["env"]
        assert env["OPENAI_API_KEY"] == "openai-secret"
        assert env["CODEX_API_KEY"] == "codex-secret"
        assert "ANTHROPIC_API_KEY" not in env
    assert client.delete(root + "/openai", headers=ALICE).json() == {"token_saved": False}
    assert not client.get(root, headers=ALICE).json()["openai"]["token_saved"]
