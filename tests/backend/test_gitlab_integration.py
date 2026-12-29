"""GitLab discovery, credential isolation and clone/setup/run integration."""
import asyncio
import json
import subprocess
import sys
import time
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app import gitlab_integration as gl, main, run_processes, sdlc_git
from backend.app.git_flow import auth_args, redact_auth
from backend.app.models import AgentConfig, RepositoryConfig, SDLCProjectConfig
from backend.app.services import SDLCProjectManager

BASE = "https://gitlab.example.test"
URL = BASE + "/team/subgroup/DTNBackend.git"
TOKEN = "glpat-test-credential-never-real"


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    manager = SDLCProjectManager(tmp_path / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    monkeypatch.delenv("TASKLOOM_ADMIN_TOKEN", raising=False)
    yield TestClient(main.app), manager
    run_processes.stop_project("gitlab-test")


def saved_connection(manager):
    manager.secrets.set(gl.CONNECTION_KEY, json.dumps({"url": BASE, "token": TOKEN, "username": "alice"}))


def test_connection_validates_before_replacing_secret_and_never_returns_token(api, monkeypatch):
    client, manager = api

    async def fake_api(base, token, path, *args):
        assert (base, token, path) == (BASE, TOKEN, "/user")
        return {"username": "alice"}, ""

    monkeypatch.setattr(gl, "api", fake_api)
    response = client.put("/api/integrations/gitlab", json={"url": BASE + "/", "token": TOKEN})
    assert response.status_code == 200
    assert response.json() == {"url": BASE, "username": "alice", "token_saved": True}
    assert TOKEN not in response.text
    assert TOKEN not in client.get("/api/integrations/gitlab").text
    assert gl.token_for(manager.secrets, BASE) == TOKEN

    async def denied(*args):
        raise gl.GitLabError("Invalid token")

    monkeypatch.setattr(gl, "api", denied)
    assert client.put("/api/integrations/gitlab", json={"url": BASE, "token": "bad"}).status_code == 400
    assert gl.token_for(manager.secrets, BASE) == TOKEN
    assert client.delete("/api/integrations/gitlab").json()["token_saved"] is False


def test_projects_and_branches_forward_search_and_pagination_without_credentials(api, monkeypatch):
    client, manager = api
    saved_connection(manager)
    paths = []

    async def fake_api(base, token, path, *args):
        assert base == BASE and token == TOKEN
        paths.append(path)
        if "/branches" in path:
            return [{"name": "feature/setup", "default": False}], "3"
        return [{"id": 71, "name": "DTNBackend", "path_with_namespace": "team/subgroup/DTNBackend",
                 "http_url_to_repo": URL, "default_branch": "develop", "private_token": TOKEN}], "2"

    monkeypatch.setattr(gl, "api", fake_api)
    response = client.get("/api/integrations/gitlab/projects", params={"search": "DTN backend", "page": 1})
    assert response.status_code == 200 and TOKEN not in response.text
    assert response.json()["items"][0]["url"] == URL
    assert response.json()["next_page"] == 2
    assert "search=DTN+backend" in paths[0] and "membership=true" in paths[0]
    response = client.get("/api/integrations/gitlab/projects/71/branches?page=2")
    assert response.json() == {"items": [{"name": "feature/setup", "default": False}], "next_page": 3}
    assert "page=2" in paths[1]
    assert client.get("/api/integrations/gitlab/projects?page=0").status_code == 422


@pytest.mark.parametrize("advertised_url", [
    "http://gitlab.example.test/team/subgroup/DTNBackend.git",
    "https://internal.example.test/team/subgroup/DTNBackend.git",
])
def test_project_discovery_uses_the_connected_https_instance_for_clone_urls(monkeypatch, advertised_url):
    secrets = Mock()
    secrets.get.return_value = json.dumps({"url": BASE, "token": TOKEN})

    async def fake_api(base, token, path, *args):
        return [{"id": 71, "name": "DTNBackend", "path_with_namespace": "team/subgroup/DTNBackend",
                 "http_url_to_repo": advertised_url, "default_branch": "main"}], ""

    monkeypatch.setattr(gl, "api", fake_api)
    result = asyncio.run(gl.projects(secrets))
    assert result["items"][0]["url"] == URL
    assert TOKEN not in json.dumps(result)


def test_project_discovery_rejects_namespace_traversal(monkeypatch):
    secrets = Mock()
    secrets.get.return_value = json.dumps({"url": BASE, "token": TOKEN})

    async def fake_api(*args):
        return [{"id": 71, "name": "Bad", "path_with_namespace": "../other/repo",
                 "http_url_to_repo": URL}], ""

    monkeypatch.setattr(gl, "api", fake_api)
    with pytest.raises(gl.GitLabError):
        asyncio.run(gl.projects(secrets))


def test_stage_configuration_uses_shared_gitlab_secret_without_exposing_it(api):
    client, manager = api
    saved_connection(manager)
    project = SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={
        "backend": AgentConfig(repository=RepositoryConfig(provider="gitlab", mode="existing", url=URL,
                                                            gitlab_url=BASE, gitlab_project_id=71))})
    manager.save_project(project)
    assert manager.github_token(project.id, "backend") == TOKEN
    assert TOKEN not in client.get("/api/sdlc/projects/gitlab-test").text
    assert TOKEN not in (manager.data_dir / "gitlab-test.json").read_text(encoding="utf-8")
    with pytest.raises(gl.GitLabError):
        gl.token_for(manager.secrets, "https://another.example.test")


@pytest.mark.parametrize("url", ["http://gitlab.example.test", "https://user:token@gitlab.example.test",
                                  "https://gitlab.example.test?token=x", "https://gitlab.example.test/../other"])
def test_connection_rejects_unsafe_urls(url):
    with pytest.raises(gl.GitLabError):
        gl.instance_url(url)


def test_repository_cannot_send_shared_token_to_another_host():
    with pytest.raises(ValidationError):
        RepositoryConfig(provider="gitlab", mode="existing", url="https://other.example.test/a/b", gitlab_url=BASE)
    with pytest.raises(ValidationError):
        RepositoryConfig(provider="gitlab", mode="create", gitlab_url=BASE)
    with pytest.raises(ValidationError):
        RepositoryConfig(default_branch="--upload-pack=bad")
    header = auth_args(TOKEN, URL)[1]
    assert f"http.{URL}/.extraheader=" in header
    assert "github.com" not in header and TOKEN not in header
    assert TOKEN not in redact_auth(TOKEN + header, TOKEN)
    assert auth_args(TOKEN, "http://gitlab.example.test/a/b") == []


def git(folder, *args):
    return subprocess.run(["git", *args], cwd=folder, check=True, capture_output=True, text=True).stdout.strip()


def test_gitlab_clone_checks_out_selected_branch_and_preserves_clean_origin(tmp_path, monkeypatch):
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
    seed = tmp_path / "seed"
    seed.mkdir()
    git(seed, "init", "-q", "-b", "main")
    git(seed, "-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "--allow-empty", "-m", "seed")
    git(seed, "branch", "develop")
    git(seed, "push", str(remote), "main", "develop")
    folder = tmp_path / "clone"
    project = SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(repository=RepositoryConfig(
        provider="gitlab", mode="existing", url=URL, gitlab_url=BASE, default_branch="develop", local_path=str(folder)))})
    original = sdlc_git.command
    calls = []

    async def local_remote(args, cwd, *extra, **kwargs):
        calls.append(args)
        return await original(args, cwd, *extra, **kwargs)

    monkeypatch.setattr(sdlc_git, "command", local_remote)
    monkeypatch.setattr(gl, "repository_url", lambda url, base: str(remote))
    path = asyncio.run(sdlc_git.ensure_workspace(project, "backend", TOKEN))
    assert git(path, "branch", "--show-current") == "develop"
    clone_call = next(args for args in calls if "clone" in args)
    assert clone_call[clone_call.index("--branch") + 1] == "develop"
    assert asyncio.run(sdlc_git.ensure_workspace(project, "backend", TOKEN)) == path
    assert len([args for args in calls if "clone" in args]) == 1
    assert TOKEN not in (folder / ".git" / "config").read_text(encoding="utf-8")


def test_gitlab_existing_repo_gets_missing_taskloom_branches_once(tmp_path, monkeypatch):
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
    seed = tmp_path / "seed"
    seed.mkdir()
    git(seed, "init", "-q", "-b", "main")
    git(seed, "-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "--allow-empty", "-m", "seed")
    git(seed, "push", str(remote), "main")
    folder = tmp_path / "clone"
    project = SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(repository=RepositoryConfig(
        provider="gitlab", mode="existing", url=URL, gitlab_url=BASE, default_branch="main", local_path=str(folder)))})
    original = sdlc_git.command
    pushes = []

    async def local_remote(args, cwd, *extra, **kwargs):
        if "push" in args:
            pushes.append(list(args))
        return await original(args, cwd, *extra, **kwargs)

    monkeypatch.setattr(sdlc_git, "command", local_remote)
    monkeypatch.setattr(gl, "repository_url", lambda url, base: str(remote))
    path = asyncio.run(sdlc_git.ensure_workspace(project, "backend", TOKEN))

    assert git(path, "branch", "--show-current") == "main"
    remote_branches = set(git(path, "branch", "-r", "--format=%(refname:short)").split())
    assert {"origin/main", "origin/develop", "origin/sandbox"} <= remote_branches
    assert len(pushes) == 2
    assert all("--force" not in args and not any(item.startswith("+") for item in args) for args in pushes)
    assert asyncio.run(sdlc_git.ensure_workspace(project, "backend", TOKEN)) == path
    assert len(pushes) == 2
    assert TOKEN not in (folder / ".git" / "config").read_text(encoding="utf-8")


@pytest.mark.parametrize("install_exit", [0, 7])
def test_prepare_installs_then_runs_only_after_success(api, monkeypatch, tmp_path, install_exit):
    client, manager = api
    folder = tmp_path / "workspace"
    folder.mkdir()
    setup = f'"{sys.executable}" -c "from pathlib import Path; Path(\'installed\').touch(); raise SystemExit({install_exit})"'
    run = f'"{sys.executable}" -c "from pathlib import Path; Path(\'started\').touch()"'
    project = SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(
        setup_command=setup, run_command=run, repository=RepositoryConfig(mode="create", local_path=str(folder)))})
    manager.save_project(project)

    async def workspace(*args):
        return folder

    monkeypatch.setattr(main, "ensure_workspace", workspace)
    response = client.post("/api/sdlc/projects/gitlab-test/agents/backend/repository/prepare", json={"install": True, "start": True})
    assert response.status_code == 200, response.text
    deadline = time.monotonic() + 10
    while run_processes.status("gitlab-test", "backend")["running"] and time.monotonic() < deadline:
        time.sleep(.02)
    assert (folder / "installed").is_file()
    assert (folder / "started").exists() == (install_exit == 0)
    assert run_processes.status("gitlab-test", "backend")["exit_code"] == install_exit


def test_missing_setup_command_is_rejected_before_clone(api, monkeypatch, tmp_path):
    client, manager = api
    manager.save_project(SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(
        repository=RepositoryConfig(mode="create", local_path=str(tmp_path / "never-created")))}))
    response = client.post("/api/sdlc/projects/gitlab-test/agents/backend/repository/prepare", json={"install": True})
    assert response.status_code == 400
    assert not (tmp_path / "never-created").exists()


def test_storage_failure_is_safe_and_retryable(api, monkeypatch):
    client, manager = api

    async def verified(*args):
        return {"username": "alice"}, ""

    def unavailable(*args):
        raise OSError(TOKEN)

    monkeypatch.setattr(gl, "api", verified)
    monkeypatch.setattr(manager.secrets, "set", unavailable)
    response = client.put("/api/integrations/gitlab", json={"url": BASE, "token": TOKEN})
    assert response.status_code == 503
    assert TOKEN not in response.text
    assert not manager.secrets.has(gl.CONNECTION_KEY)

@pytest.mark.parametrize("manifest, expected", [
    ("package.json", "npm install"),
    ("requirements.txt", "python -m pip install -r requirements.txt"),
    ("app.csproj", "dotnet restore"),
    ("README.md", None),
])
def test_manual_prepare_detects_install_after_clone(api, monkeypatch, tmp_path, manifest, expected):
    client, manager = api
    folder = tmp_path / "workspace"
    manager.save_project(SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(
        repository=RepositoryConfig(mode="existing", url=URL, local_path=str(folder)))}))

    async def clone(*args):
        folder.mkdir()
        (folder / manifest).touch()
        return folder

    monkeypatch.setattr(main, "ensure_workspace", clone)
    start = Mock(return_value={"running": True})
    monkeypatch.setattr(run_processes, "start_process", start)
    response = client.post("/api/sdlc/projects/gitlab-test/agents/backend/repository/prepare",
                           json={"install": True, "detect_install": True})
    assert response.status_code == 200, response.text
    assert response.json()["install_missing"] == (expected is None)
    if expected:
        constructor = Mock()
        monkeypatch.setattr(run_processes, "RunProcess", constructor)
        start.call_args.args[2]("key")
        constructor.assert_called_once_with("key", expected, expected, str(folder), mode="setup")
    else:
        start.assert_not_called()

def test_prepare_streams_partial_prompt_and_accepts_input_for_current_process(api, monkeypatch, tmp_path):
    client, manager = api
    url = "/api/sdlc/projects/gitlab-test/agents/backend"
    setup = f'"{sys.executable}" -u -c "print(input(\'Continue? \' ) == \'yes\')"'
    run = f'"{sys.executable}" -u -c "print(\'running\');input()"'
    manager.save_project(SDLCProjectConfig(id="gitlab-test", name="GitLab", agents={"backend": AgentConfig(
        setup_command=setup, run_command=run, repository=RepositoryConfig(mode="create", local_path=str(tmp_path)))}))

    async def workspace(*args):
        return tmp_path

    monkeypatch.setattr(main, "ensure_workspace", workspace)
    response = client.post(url + "/repository/prepare", json={"install": True, "start": True})
    assert response.status_code == 200, response.text
    process = response.json()["process"]
    assert process["phase"] == "install" and process["interactive"]

    def wait_for(text):
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            status = client.get(url + "/run").json()
            if text in status["log"]:
                return status
            time.sleep(.05)
        pytest.fail(str(status))

    wait_for("Continue?")
    body = {"line": "yes", "started_at": process["started_at"]}
    assert client.post(url + "/run/input", json={**body, "started_at": "old"}).status_code == 409
    assert client.post(url + "/run/input", json={**body, "line": "a\nb"}).status_code == 422
    assert client.post(url + "/run/input", json=body).status_code == 200
    status = wait_for("running")
    assert status["phase"] == "run" and "True" in status["log"]
    assert "TASKLOOM_RUN_" not in status["log"]
    assert client.post(url + "/run/input", json={**body, "line": ""}).status_code == 200
