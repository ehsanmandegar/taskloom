from fastapi.testclient import TestClient

from backend.app import github_integration, main
from backend.app.git_flow import auth_args
from backend.app.models import AgentConfig, RepositoryConfig, SDLCProjectConfig
from backend.app.sdlc_git import resolve_token
from backend.app.services import SDLCProjectManager


def test_shared_github_connection_and_stage_token_precedence(tmp_path, monkeypatch):
    manager = SDLCProjectManager(tmp_path / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin")
    client = TestClient(main.app)
    headers = {"X-Taskloom-Admin-Token": "test-admin"}
    endpoint = "/api/integrations/github"

    async def github_api(method, path, token):
        assert (method, path) == ("GET", "/user")
        return (200, {"login": "octocat"}) if token == "shared-test-token" else (401, {})

    monkeypatch.setattr(github_integration, "github_api", github_api)
    body = {"token": "shared-test-token"}
    assert client.put(endpoint, json=body).status_code == 403
    expected = {"username": "octocat", "token_saved": True}
    assert client.put(endpoint, json=body, headers=headers).json() == expected
    assert client.put(endpoint, json={"token": "invalid"}, headers=headers).status_code == 400
    assert client.put(endpoint, json={"token": "bad\ntoken"}, headers=headers).status_code == 400
    assert client.get(endpoint).json() == expected

    manager.save_project(SDLCProjectConfig(id="github-test", name="GitHub", agents={
        "backend": AgentConfig(repository=RepositoryConfig(mode="create")),
        "frontend": AgentConfig(repository=RepositoryConfig(mode="create", github_token="stage-token")),
        "analysis": AgentConfig(repository=RepositoryConfig(mode="none")),
    }))
    shared = resolve_token(manager.github_token("github-test", "backend"))
    assert shared == "shared-test-token"
    assert auth_args(shared, "https://github.com/octocat/test.git")
    assert not auth_args(shared, "https://gitlab.example.test/octocat/test.git")
    assert manager.github_token("github-test", "frontend") == "stage-token"
    assert manager.github_token("github-test", "analysis") == ""
    assert client.delete(endpoint, headers=headers).json() == {"username": "", "token_saved": False}
    assert manager.github_token("github-test", "backend") == ""
    assert manager.github_token("github-test", "frontend") == "stage-token"
