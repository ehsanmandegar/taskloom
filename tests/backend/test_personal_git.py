"""No external Git requests. Check actual credentials at the subprocess boundary."""
import asyncio
import base64
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from backend.app import github_integration, gitlab_integration, main, personal_git, services
from backend.app.git_flow import GitFlowError, GitRepo
from backend.app.models import AgentConfig, RepositoryConfig, SDLCProjectConfig
from backend.app.services import SDLCProjectManager


@pytest.fixture
def accounts(tmp_path, monkeypatch):
    manager = SDLCProjectManager(tmp_path / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    monkeypatch.setattr(main.accounts, "auth_configured", lambda: True)
    def session(request):
        user = request.headers.get("authorization")
        if user:
            return {"user": {"id": user}, "team_admin_projects": ["demo"]}

    async def github(method, path, token):
        return 200, {"login": "validated-" + token[0]}

    monkeypatch.setattr(main.accounts, "current_session", session)
    monkeypatch.setattr(github_integration, "github_api", github)
    monkeypatch.setattr(gitlab_integration, "api", AsyncMock(return_value=({"username": "tester"}, "")))
    manager.secrets.set(github_integration.CONNECTION_KEY, json.dumps({"token": "shared-secret"}))
    return manager


def test_private_connections_and_disconnect(accounts):
    client = TestClient(main.app)
    alice = {"Authorization": "alice"}
    bob = {"Authorization": "bob"}
    url = "/api/me/git"
    assert client.get(url).status_code == 401
    result = client.put(url + "/github", headers=alice, json={"token": "alice-secret", "user_id": "bob"})
    assert result.json() == {"token_saved": True, "username": "validated-a"}
    assert "secret" not in client.get(url, headers=alice).text
    assert not client.get(url, headers=bob).json()["github"]["token_saved"]
    assert client.delete(url + "/github", headers=bob).status_code == 200
    assert client.get(url, headers=alice).json()["github"]["token_saved"]
    assert not client.delete(url + "/github", headers=alice).json()["token_saved"]
    assert github_integration.token_for(accounts.secrets) == "shared-secret"


def test_concurrent_push_and_no_shared_fallback(accounts, monkeypatch, tmp_path):
    seen = []
    async def git(args, root, *rest, env=None):
        if args[1] == "remote":
            assert "--push" in args
            return 0, "https://github.com/company/repo.git"
        header = env["GIT_CONFIG_VALUE_1"].split()[-1]
        assert header not in " ".join(args)
        secret = base64.b64decode(header).decode().split(":")[1]
        seen.append(secret)
        return 1, f"rejected {secret} {header}"

    monkeypatch.setattr(services, "command", git)
    monkeypatch.setenv("GITHUB_TOKEN", "environment-secret")

    async def run():
        jobs = []
        for user in ("alice", "bob", "none"):
            with personal_git.as_user(accounts.secrets, user):
                if user != "none":
                    personal_git.current().set(github_integration.CONNECTION_KEY, json.dumps({"token": user+"-secret"}))
                repo = GitRepo(tmp_path, "stage-secret")
                jobs.append(asyncio.create_task(repo.run("push", "origin", "develop", network=True)))
        results = await asyncio.gather(*jobs)
        assert sorted(seen) == ["alice-secret", "bob-secret"]
        assert "secret" not in str(results)
        assert "personal GitHub" in results[-1][1]
        with pytest.raises(GitFlowError, match="Sign in"):
            await repo.run("push", "origin", "sandbox", network=True, check=True)
    asyncio.run(run())


def test_gitlab_server_binding(accounts):
    client = TestClient(main.app)
    headers = {"Authorization": "bob"}
    base = gitlab_integration.DEFAULT_URL
    body = {"token": "lab-only", "url": "https://other.invalid"}
    assert client.put("/api/me/git/gitlab", headers=headers, json=body).status_code == 400
    body["url"] = base
    assert client.put("/api/me/git/gitlab", headers=headers, json=body).json()["username"] == "tester"
    with personal_git.as_user(accounts.secrets, "bob"):
        from backend.app.git_flow import auth_args
        from backend.app.sdlc_git import resolve_token
        token = resolve_token(personal_git.for_remote(base + "/group/project.git"))
        assert token == "lab-only" and base in auth_args(token)[1]
        assert auth_args(token, "https://github.com/group/project.git") == []
        with pytest.raises(GitFlowError):
            personal_git.for_remote("https://other.invalid/group/project.git")
        with pytest.raises(GitFlowError):
            personal_git.for_remote("https://github.com/group/project.git")


def test_request_session_wins_over_inline_and_project_tokens(accounts, monkeypatch, tmp_path):
    client = TestClient(main.app)
    headers = {"Authorization": "alice"}
    repo = RepositoryConfig(mode="existing", url="https://github.com/org/shop", local_path=str(tmp_path))
    accounts.save_project(SDLCProjectConfig(id="demo", name="Demo", agents={"frontend": AgentConfig(repository=repo)}))
    task = SimpleNamespace(project_config_id="demo", repos={str(tmp_path): SimpleNamespace(path=str(tmp_path))})
    monkeypatch.setattr(main.sdlc_task_manager, "load_task", AsyncMock(return_value=task))
    monkeypatch.setattr(main.sdlc_task_manager, "update_task", AsyncMock())
    monkeypatch.setattr(main, "git_root", AsyncMock(return_value=tmp_path))
    publish = AsyncMock(return_value={"message": "done"})
    monkeypatch.setattr(main, "commit_and_push", publish)
    url = "/api/sdlc/tasks/T1/github/commit-push"
    body = {"agent": "frontend", "github_token": "inline-secret"}
    assert client.post(url, headers=headers, json=body).status_code == 409
    publish.assert_not_awaited()
    client.put("/api/me/git/github", headers=headers, json={"token": "alice-secret"})
    result = client.post(url, headers=headers, json=body)
    assert result.status_code == 200, result.text
    assert publish.await_args.args[-1] == "alice-secret"


def test_profile_lists_only_own_roles_in_current_teams(monkeypatch):
    state = {
        "users": {"alice": {}, "bob": {}},
        "roles": {"qa": {"name": "Reviewer"}},
        "assignments": [
            {"team_id": "one", "user_id": "alice", "role_id": "qa", "stage_id": "backend"},
            {"team_id": "one", "user_id": "bob", "role_id": "qa", "stage_id": "analysis"},
            {"team_id": "other", "user_id": "alice", "role_id": "qa", "stage_id": "frontend"},
        ],
    }
    monkeypatch.setattr(main.accounts, "_file_read", lambda fn: fn(state))
    monkeypatch.setattr(main.accounts, "current_session", lambda request: {
        "user": {"id": "alice"}, "memberships": [{"team_id": "one"}]})
    response = TestClient(main.app).get("/api/auth/me/roles")
    assert response.json() == [{"role_name": "Reviewer", "team_id": "one", "stage_id": "backend",
                                "project_name": None, "project_id": None}]
