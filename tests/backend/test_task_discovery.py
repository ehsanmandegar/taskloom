"""The independent Create Task flow: Jira discovery, analyst chat and pipeline hand-off."""
import asyncio
import base64
import io
import json
from pathlib import Path
import urllib.error
import urllib.parse

import pytest
from fastapi.testclient import TestClient

from backend.app import jira_integration, main
from backend.app.models import AgentConfig, ProjectWorkflowConfig, SDLCProjectConfig
from backend.app.services import SDLCProjectManager, SDLCTaskManager
from backend.app.runtime_adapter import ExecutionResult, validate_workdir
from backend.app.runtime_registry import runtime_registry
from backend.app.task_discovery import CreateDiscoverySessionRequest, DiscoveryNotFound, TaskDiscoveryService, analyst_reply

BASE = "https://jira.example.test"
TOKEN = "jira-token-never-real-000000"


@pytest.fixture
def api(tmp_path, monkeypatch):
    projects = SDLCProjectManager(tmp_path / "projects")
    tasks = SDLCTaskManager(tmp_path / "tasks")
    projects.save_project(SDLCProjectConfig(
        id="shop",
        name="Shop",
        enabled=True,
        sdlc_enabled=True,
        workflow=ProjectWorkflowConfig(stages=["analysis", "backend"]),
        agents={"analysis": AgentConfig(enabled=True), "backend": AgentConfig(enabled=True)},
    ))
    service = TaskDiscoveryService(projects, tasks, tmp_path / "discovery", projects.secrets)
    monkeypatch.setattr(main, "task_discovery_service", service)
    monkeypatch.delenv("TASKLOOM_ADMIN_TOKEN", raising=False)
    for name in ("JIRA_BASE_URL", "JIRA_EMAIL", "JIRA_TOKEN", "JIRA_USERNAME", "JIRA_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    yield TestClient(main.app), service, tasks


def issue(key="SHOP-7"):
    return {
        "id": "1007", "key": key, "summary": "Add cart", "description": "Users need a cart.",
        "project_key": "SHOP", "project_name": "Shop", "status": "To Do",
        "url": f"{BASE}/browse/{key}",
    }


def test_archived_discovery_is_persisted_and_can_be_restored(api):
    client, service, _ = api
    session = client.post("/api/task-discovery/sessions", json={
        "project_id": "shop", "initial_request": "Add cart",
    }).json()
    history = "/api/task-discovery/sessions?project_id=shop"
    archive = f"/api/task-discovery/sessions/{session['id']}/archive"

    assert [row["id"] for row in client.get(history).json()] == [session["id"]]
    assert client.put(archive, json={"archived": True}).json() == {"archived": True}
    assert client.get(history).json() == []
    assert [row["id"] for row in client.get(history + "&archived=true").json()] == [session["id"]]
    assert service.store.history("another-user", "shop", archived=True) == []
    assert service.load(session["id"]).initial_request == "Add cart"

    assert client.put(archive, json={"archived": False}).json() == {"archived": False}
    assert client.get(history + "&archived=true").json() == []
    assert [row["id"] for row in client.get(history).json()] == [session["id"]]


def test_connect_never_returns_or_persists_the_token_in_the_response(api, monkeypatch):
    client, service, _ = api
    captured = {}

    async def fake_connect(base, username, secret, auth_mode="auto"):
        captured.update(base=base, username=username, secret=secret, auth_mode=auth_mode)
        return {"account": "alice", "email": "alice@example.test", "account_id": "a1"}

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    response = client.put("/api/integrations/jira", json={
        "url": BASE + "/", "auth_mode": "basic", "username": "alice", "secret": TOKEN,
    })
    assert response.status_code == 200
    assert response.json() == {"url": BASE, "auth_mode": "basic", "username": "alice", "account": "alice", "connected": True, "token_saved": False, "password_saved": True, "cookie_saved": False}
    assert TOKEN not in response.text
    assert TOKEN not in client.get("/api/integrations/jira").text
    assert captured == {"base": BASE, "username": "alice", "secret": TOKEN, "auth_mode": "basic"}
    assert jira_integration.credentials(service.secrets) == (BASE, "alice", TOKEN, "basic")


def test_basic_and_token_headers_follow_the_selected_authentication_mode():
    expected = "Basic " + base64.b64encode(b"alice:s3cret").decode()
    assert jira_integration._auth_header("alice", "s3cret", "basic") == expected
    assert jira_integration._auth_header("", "pat-123", "token") == "Bearer pat-123"
    assert jira_integration._auth_header("", "pat-123", "auto") == "Bearer pat-123"
    assert jira_integration._auth_header("alice@example.test", "cloud-token", "auto").startswith("Basic ")
    with pytest.raises(jira_integration.JiraError):
        jira_integration._auth_header("", "s3cret", "basic")


def test_basic_auth_encodes_username_password_like_btoa_of_utf8_bytes():
    # Mirrors: btoa(String.fromCharCode(...new TextEncoder().encode("username:password")))
    assert base64.b64encode(b"username:password").decode() == "dXNlcm5hbWU6cGFzc3dvcmQ="
    assert jira_integration._auth_header("username", "password", "basic") == "Basic dXNlcm5hbWU6cGFzc3dvcmQ="
    text = "کاربر:رمز"
    expected = "Basic " + base64.b64encode(text.encode("utf-8")).decode("ascii")
    assert jira_integration._auth_header("کاربر", "رمز", "basic") == expected
    # A Basic password is used exactly as entered, not trimmed.
    spaced = "Basic " + base64.b64encode(b"user:pass ").decode("ascii")
    assert jira_integration._auth_header("user", "pass ", "basic") == spaced


def test_jira_search_sends_basic_authorization_to_the_search_endpoint(monkeypatch):
    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def read(self):
            return b'{"issues": [], "total": 0}'

    class FakeOpener:
        def open(self, request, timeout=30):
            captured["url"] = request.full_url
            captured["header"] = request.get_header("Authorization")
            return FakeResponse()

    monkeypatch.setattr(jira_integration.urllib.request, "build_opener", lambda *handlers: FakeOpener())
    result = asyncio.run(jira_integration.search(BASE, "username", "password", "cart", auth_mode="basic"))
    assert result["items"] == []
    assert captured["url"].startswith(f"{BASE}/rest/api/2/search?")
    assert captured["header"] == "Basic dXNlcm5hbWU6cGFzc3dvcmQ="


def test_cookie_auth_sends_the_cookie_header_and_accept_json_without_authorization(monkeypatch):
    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def read(self):
            return b'{"issues": [], "total": 0}'

    class FakeOpener:
        def open(self, request, timeout=30):
            captured["url"] = request.full_url
            headers = {key.lower(): value for key, value in request.header_items()}
            captured["cookie"] = headers.get("cookie")
            captured["accept"] = headers.get("accept")
            captured["authorization"] = headers.get("authorization")
            captured["xsrf"] = headers.get("x-atlassian-token")
            return FakeResponse()

    monkeypatch.setattr(jira_integration.urllib.request, "build_opener", lambda *handlers: FakeOpener())
    cookie = "JSESSIONID=session-123; atlassian.xsrf.token=xsrf-456"
    result = asyncio.run(jira_integration.search(BASE, "", cookie, "cart", auth_mode="cookie"))
    assert result["items"] == []
    assert captured["url"].startswith(f"{BASE}/rest/api/2/search?")
    assert captured["cookie"] == cookie
    assert captured["accept"] == "application/json"
    assert captured["authorization"] is None
    assert captured["xsrf"] == "no-check"
    assert jira_integration._auth_headers("", f"Cookie: {cookie}", "cookie") == {"Cookie": cookie}


def test_issue_key_queries_use_the_key_field_and_persian_digits_are_normalized(monkeypatch):
    calls = []

    async def fake_request_json(base, username, secret, path, method="GET", body=None, auth_mode="auto"):
        calls.append(urllib.parse.parse_qs(urllib.parse.urlsplit(path).query)["jql"][0])
        return {"issues": [], "total": 0}

    monkeypatch.setattr(jira_integration, "request_json", fake_request_json)
    asyncio.run(jira_integration.search(BASE, "", "cookie", "it-95538", auth_mode="cookie"))
    asyncio.run(jira_integration.search(BASE, "", "cookie", "IT-۹۵۵۳۸", auth_mode="cookie"))
    asyncio.run(jira_integration.search(BASE, "", "cookie", "خطا در پرداخت", auth_mode="cookie"))
    asyncio.run(jira_integration.search(BASE, "", "cookie", "", auth_mode="cookie"))
    assert calls == [
        'key = "IT-95538" ORDER BY updated DESC',
        'key = "IT-95538" ORDER BY updated DESC',
        'text ~ "خطا در پرداخت" ORDER BY updated DESC',
        "created >= -365d ORDER BY updated DESC",
    ]


def test_issue_types_are_loaded_from_createmeta_for_the_selected_project(monkeypatch):
    calls = []

    async def fake_request_json(base, username, secret, path, method="GET", body=None, auth_mode="auto"):
        calls.append(path)
        return {"values": [
            {"id": "3", "name": "Task", "subtask": False},
            {"id": "1", "name": "Bug", "subtask": False},
            {"id": "5", "name": "Sub-task", "subtask": True},
        ]}

    monkeypatch.setattr(jira_integration, "request_json", fake_request_json)
    rows = asyncio.run(jira_integration.list_issue_types(BASE, "", "cookie", "shop", auth_mode="cookie"))
    assert calls == ["/rest/api/2/issue/createmeta/SHOP/issuetypes"]
    assert [row["name"] for row in rows] == ["Bug", "Sub-task", "Task"]
    assert rows[1]["subtask"] is True


def test_issue_types_fall_back_to_the_legacy_createmeta_endpoint(monkeypatch):
    calls = []

    async def fake_request_json(base, username, secret, path, method="GET", body=None, auth_mode="auto"):
        calls.append(path)
        if path.endswith("/issuetypes"):
            raise jira_integration.JiraError("Jira issue or API endpoint was not found.", 404)
        return {"projects": [{"key": "SHOP", "issuetypes": [{"id": "1", "name": "Bug", "subtask": False}]}]}

    monkeypatch.setattr(jira_integration, "request_json", fake_request_json)
    rows = asyncio.run(jira_integration.list_issue_types(BASE, "", "cookie", "shop", auth_mode="cookie"))
    assert calls[0] == "/rest/api/2/issue/createmeta/SHOP/issuetypes"
    assert calls[1].startswith("/rest/api/2/issue/createmeta?")
    assert "projectKeys=SHOP" in calls[1]
    assert rows == [{"id": "1", "name": "Bug", "subtask": False}]


def test_issue_type_errors_are_not_hidden_by_the_legacy_fallback(monkeypatch):
    calls = []

    async def fake_request_json(base, username, secret, path, method="GET", body=None, auth_mode="auto"):
        calls.append(path)
        raise jira_integration.JiraError("Jira token does not have permission for this operation.", 403)

    monkeypatch.setattr(jira_integration, "request_json", fake_request_json)
    with pytest.raises(jira_integration.JiraError, match="permission"):
        asyncio.run(jira_integration.list_issue_types(BASE, "", "cookie", "shop", auth_mode="cookie"))
    assert len(calls) == 1
    with pytest.raises(jira_integration.JiraError, match="project key"):
        asyncio.run(jira_integration.list_issue_types(BASE, "", "cookie", "../bad", auth_mode="cookie"))


def test_issue_types_endpoint_uses_the_saved_jira_connection(api, monkeypatch):
    client, _, _ = api
    captured = {}

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_issue_types(base, username, secret, project_key, auth_mode="auto"):
        captured.update(base=base, secret=secret, project_key=project_key, auth_mode=auth_mode)
        return [{"id": "1", "name": "Bug", "subtask": False}]

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "list_issue_types", fake_issue_types)
    assert client.get("/api/integrations/jira/projects/SHOP/issue-types").status_code == 400
    assert client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN}).status_code == 200
    response = client.get("/api/integrations/jira/projects/SHOP/issue-types")
    assert response.status_code == 200
    assert response.json() == [{"id": "1", "name": "Bug", "subtask": False}]
    assert captured == {"base": BASE, "secret": TOKEN, "project_key": "SHOP", "auth_mode": "bearer"}


def test_cookie_connection_is_validated_saved_and_reported(api, monkeypatch):
    client, service, _ = api
    captured = {}

    async def fake_connect(base, username, secret, auth_mode="auto"):
        captured.update(base=base, username=username, secret=secret, auth_mode=auth_mode)
        return {"account": "Alice", "email": "alice@example.test", "account_id": "a1"}

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    cookie = "JSESSIONID=session-123; atlassian.xsrf.token=xsrf-456"
    response = client.put("/api/integrations/jira", json={
        "url": BASE, "auth_mode": "cookie", "secret": f"Cookie: {cookie}",
    })
    assert response.status_code == 200
    assert response.json() == {
        "url": BASE, "auth_mode": "cookie", "username": "", "account": "Alice",
        "connected": True, "token_saved": False, "password_saved": False, "cookie_saved": True,
    }
    assert cookie not in response.text
    assert cookie not in client.get("/api/integrations/jira").text
    assert captured == {"base": BASE, "username": "", "secret": cookie, "auth_mode": "cookie"}
    assert jira_integration.credentials(service.secrets) == (BASE, "", cookie, "cookie")

    invalid = client.put("/api/integrations/jira", json={
        "url": BASE, "auth_mode": "cookie", "secret": "not-a-cookie",
    })
    assert invalid.status_code == 400
    assert "cookie pairs" in invalid.text


def test_saved_cookie_mode_does_not_fall_back_to_the_env_token(monkeypatch):
    class Secrets:
        def __init__(self):
            self.data = {}

        def get(self, name):
            return self.data.get(name)

        def set(self, name, value):
            self.data[name] = value

        def delete(self, name):
            self.data.pop(name, None)

    secrets = Secrets()
    secrets.set(jira_integration.CONNECTION_KEY, json.dumps(
        {"url": BASE, "auth_mode": "cookie", "account": "Alice"}
    ))
    monkeypatch.setenv("JIRA_BASE_URL", BASE)
    monkeypatch.setenv("JIRA_TOKEN", "pat-only")
    for name in ("JIRA_EMAIL", "JIRA_USERNAME", "JIRA_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    status = jira_integration.status(secrets)
    assert status["connected"] is False
    assert status["token_saved"] is False
    assert status["password_saved"] is False
    assert status["cookie_saved"] is False
    with pytest.raises(jira_integration.JiraError, match="session cookie"):
        jira_integration.credentials(secrets)


def test_http_error_message_matches_the_selected_auth_mode():
    def message(code, mode):
        exc = urllib.error.HTTPError(BASE, code, "error", {}, io.BytesIO(b"{}"))
        return jira_integration._error_message(exc, mode)

    assert "cookie is invalid or expired" in message(401, "cookie")
    assert "username or password" in message(401, "basic")
    assert "access token" in message(401, "bearer")
    assert "session cookie does not have permission" in message(403, "cookie")
    assert "redirected the request to its login page" in message(302, "cookie")


def test_env_username_and_password_select_basic_authentication(monkeypatch):
    class Secrets:
        def __init__(self):
            self.data = {}

        def get(self, name):
            return self.data.get(name)

        def set(self, name, value):
            self.data[name] = value

        def delete(self, name):
            self.data.pop(name, None)

    secrets = Secrets()
    monkeypatch.setenv("JIRA_BASE_URL", BASE)
    monkeypatch.setenv("JIRA_USERNAME", "alice")
    monkeypatch.setenv("JIRA_PASSWORD", "s3cret")
    monkeypatch.delenv("JIRA_TOKEN", raising=False)
    monkeypatch.delenv("JIRA_EMAIL", raising=False)
    assert jira_integration.credentials(secrets) == (BASE, "alice", "s3cret", "basic")
    status = jira_integration.status(secrets)
    assert status == {"url": BASE, "auth_mode": "basic", "username": "alice", "account": "", "connected": True, "token_saved": False, "password_saved": True, "cookie_saved": False}
    assert "s3cret" not in json.dumps(status)


def test_token_only_environment_is_bearer_and_never_reported_as_a_saved_password(monkeypatch):
    class Secrets:
        def __init__(self):
            self.data = {}

        def get(self, name):
            return self.data.get(name)

        def set(self, name, value):
            self.data[name] = value

        def delete(self, name):
            self.data.pop(name, None)

    monkeypatch.setenv("JIRA_BASE_URL", BASE)
    monkeypatch.setenv("JIRA_TOKEN", "pat-only")
    for name in ("JIRA_EMAIL", "JIRA_USERNAME", "JIRA_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    status = jira_integration.status(Secrets())
    assert status == {
        "url": BASE, "auth_mode": "bearer", "username": "", "account": "",
        "connected": True, "token_saved": True, "password_saved": False, "cookie_saved": False,
    }


def test_env_token_is_not_used_as_a_basic_password(monkeypatch):
    class Secrets:
        def __init__(self):
            self.data = {}

        def get(self, name):
            return self.data.get(name)

        def set(self, name, value):
            self.data[name] = value

        def delete(self, name):
            self.data.pop(name, None)

    secrets = Secrets()
    secrets.set(jira_integration.CONNECTION_KEY, json.dumps(
        {"url": BASE, "auth_mode": "basic", "username": "alice", "account": "alice"}
    ))
    monkeypatch.setenv("JIRA_BASE_URL", BASE)
    monkeypatch.setenv("JIRA_TOKEN", "pat-only")
    for name in ("JIRA_EMAIL", "JIRA_USERNAME", "JIRA_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    status = jira_integration.status(secrets)
    assert status["connected"] is False
    assert status["token_saved"] is False
    assert status["password_saved"] is False
    assert status["cookie_saved"] is False
    with pytest.raises(jira_integration.JiraError):
        jira_integration.credentials(secrets)


def test_existing_issue_is_selected_and_updated_without_changing_its_key(api, monkeypatch):
    client, service, tasks = api

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_get(base, username, secret, key, auth_mode="auto"):
        assert base == BASE and secret == TOKEN and key == "SHOP-7"
        return issue()

    updates = []

    async def fake_update(base, username, secret, key, summary, description, auth_mode="auto"):
        updates.append((key, summary, description))
        return {**issue(), "summary": summary, "description": description}

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "get_issue", fake_get)
    monkeypatch.setattr(jira_integration, "update_issue", fake_update)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    assert session["status"] == "jira_pending"
    assert client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN}).status_code == 200

    selected = client.post(f"/api/task-discovery/sessions/{session['id']}/jira/select", json={"key": "SHOP-7"})
    assert selected.status_code == 200
    assert selected.json()["jira_mode"] == "existing"
    assert selected.json()["jira_issue"]["key"] == "SHOP-7"
    assert selected.json()["messages"][0]["content"].startswith("SHOP-7: Add cart")

    assert client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    }).status_code == 200
    final = client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    assert final.status_code == 200, final.text
    assert final.json()["status"] == "reviewing"
    approved = client.post(f"/api/task-discovery/sessions/{session['id']}/approve")
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["status"] == "completed"
    assert body["jira_issue"]["key"] == "SHOP-7"
    assert updates and updates[0][0] == "SHOP-7"

    task = asyncio.run(tasks.load_task(body["pipeline_task_id"]))
    assert task is not None
    assert task.jira_issue_key == "SHOP-7"
    assert task.jira_issue_url == f"{BASE}/browse/SHOP-7"
    assert task.discovery_session_id == session["id"]
    assert task.sdlc_status.value == "created"
    assert task.base_task.messages[0].content.startswith("# Add cart")


def test_new_issue_is_created_once_and_the_pipeline_task_waits_for_a_human_start(api, monkeypatch):
    client, service, tasks = api
    created = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_create(base, username, secret, project_key, summary, description, issue_type, auth_mode="auto"):
        created.append((project_key, summary, issue_type))
        return issue("SHOP-99")

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "create_issue", fake_create)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Cart checkout"}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop", "priority": "high"}).json()
    client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN})
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/jira/new", json={
        "request": "Users need a cart before checkout.", "project_key": "shop", "issue_type": "Task",
    }).status_code == 200
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    first = client.post(f"/api/task-discovery/sessions/{session['id']}/approve")
    second = client.post(f"/api/task-discovery/sessions/{session['id']}/approve")
    assert first.status_code == 200 and second.status_code == 200
    assert len(created) == 1
    assert created[0][0] == "SHOP"

    task = asyncio.run(tasks.load_task(first.json()["pipeline_task_id"]))
    assert task is not None
    assert task.priority == "high"
    assert task.jira_issue_key == "SHOP-99"
    assert task.sdlc_status.value == "created"
    assert task.base_task.logs == []  # nothing was enqueued or executed


@pytest.mark.parametrize("split", [False, True])
def test_jira_can_be_skipped_for_a_simple_conversation(api, monkeypatch, split):
    client, service, tasks = api
    prompts = []

    async def fake(session, prompt):
        prompts.append(prompt)
        return "What would you like to build or change?"

    monkeypatch.setattr(service, "_run_analyst", fake)

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop", "priority": "high"}).json()
    skipped = client.post(f"/api/task-discovery/sessions/{session['id']}/jira/skip")
    assert skipped.status_code == 200, skipped.text
    assert skipped.json()["jira_mode"] == "skip"
    assert skipped.json()["status"] == "runner_pending"
    assert skipped.json()["jira_issue"] is None

    assert client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    }).status_code == 200
    started = client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start")
    assert started.status_code == 200, started.text
    assert "has not linked a Jira issue" in prompts[0]
    assert started.json()["messages"][-1]["role"] == "assistant"

    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Simple change"}, final=True))
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/final").status_code == 200
    options = {"json": {"split_task": True}} if split else {}
    approved = client.post(f"/api/task-discovery/sessions/{session['id']}/approve", **options)
    assert approved.status_code == 200, approved.text

    task = asyncio.run(tasks.load_task(approved.json()["pipeline_task_id"]))
    assert task is not None
    assert task.split_task is split
    assert task.jira_issue_id == ""
    assert task.jira_issue_key == ""
    assert task.jira_issue_url == ""
    assert task.tags == [f"discovery:{session['id']}"]


def test_chat_requires_a_runner_and_invalid_session_ids_cannot_escape_the_store(api, monkeypatch):
    client, service, _ = api
    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    chat = client.post(f"/api/task-discovery/sessions/{session['id']}/chat", json={"message": "hello"})
    assert chat.status_code == 409
    missing_project = client.post(f"/api/task-discovery/sessions/{session['id']}/jira/new", json={"request": "a new request", "project_key": ""})
    assert missing_project.status_code == 400
    with pytest.raises(DiscoveryNotFound):
        service.load("../escape")
    assert client.get(f"/api/task-discovery/sessions/{session['id']}").status_code == 200


def test_jira_failure_is_reported_without_exposing_the_token(api, monkeypatch):
    client, service, _ = api

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def denied(*args, **kwargs):
        raise jira_integration.JiraError("Jira token is invalid or expired.")

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "create_issue", denied)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN})
    client.post(f"/api/task-discovery/sessions/{session['id']}/jira/new", json={"request": "A new request", "project_key": "SHOP"})
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={"runner": "native", "provider": "ollama", "model": "qwen3"})
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    response = client.post(f"/api/task-discovery/sessions/{session['id']}/approve")
    assert response.status_code == 400
    assert TOKEN not in response.text
    assert "invalid or expired" in response.text


def test_project_sources_and_selected_sources_limit_what_the_analyst_reads(api, monkeypatch, tmp_path):
    client, service, _ = api
    analysis_docs = tmp_path / "analysis-docs"
    frontend_docs = tmp_path / "frontend-docs"
    analysis_docs.mkdir()
    frontend_docs.mkdir()
    (analysis_docs / "analysis.md").write_text("# Analysis notes", encoding="utf-8")
    (frontend_docs / "frontend.md").write_text("# Frontend notes", encoding="utf-8")
    project = service.project_manager.get_project("shop")
    project.agents["analysis"] = AgentConfig(enabled=True, knowledge_path=str(analysis_docs))
    project.agents["backend"] = AgentConfig(enabled=True, knowledge_path=str(frontend_docs))
    service.project_manager.save_project(project)

    sources = client.get("/api/task-discovery/projects/shop/sources")
    assert sources.status_code == 200
    rows = sources.json()["sources"]
    assert [row["id"] for row in rows] == ["analysis", "backend"]
    assert {row["kind"] for row in rows} == {"documentation"}

    unknown = client.post("/api/task-discovery/sessions", json={
        "project_id": "shop", "knowledge_sources": ["frontend-analysis"],
    })
    assert unknown.status_code == 400

    session = client.post("/api/task-discovery/sessions", json={
        "project_id": "shop", "knowledge_sources": ["backend"],
    }).json()
    assert session["knowledge_sources"] == ["backend"]
    captured = {}

    async def fake(session, prompt):
        captured["prompt"] = prompt
        service._workspace(session)
        return "Which checkout flow should use the cart?"

    monkeypatch.setattr(service, "_run_analyst", fake)
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    }).status_code == 200
    started = client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start")
    assert started.status_code == 200, started.text
    assert started.json()["messages"][-1]["role"] == "assistant"
    assert "Knowledge sources selected by the user: backend." in captured["prompt"]
    workspace = tmp_path / "discovery" / "workspaces" / session["id"]
    assert (workspace / "backend" / "frontend.md").is_file()
    assert not (workspace / "analysis").exists()


def test_empty_selection_allows_mcp_without_copying_local_docs(api, monkeypatch, tmp_path):
    client, service, _ = api
    docs = tmp_path / "docs"
    docs.mkdir()
    (docs / "local.md").write_text("Local notes")
    project = service.project_manager.get_project("shop")
    project.agents["analysis"] = AgentConfig(enabled=True, knowledge_path=str(docs))
    service.project_manager.save_project(project)
    assert service.project_sources("shop")["sources"]
    session = client.post("/api/task-discovery/sessions", json={
        "project_id": "shop", "knowledge_sources": [],
    }).json()
    assert session["knowledge_sources"] == []

    async def fake(session, prompt):
        assert "Cognia" in prompt
        assert "Use only the selected" not in prompt
        workspace = service._workspace(session)
        assert list(workspace.iterdir()) == [workspace / "PROJECT_CONTEXT.md"]
        return "What would you like to change?"

    monkeypatch.setattr(service, "_run_analyst", fake)
    base = f"/api/task-discovery/sessions/{session['id']}"
    assert client.post(f"{base}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    }).status_code == 200
    assert client.post(f"{base}/chat/start").status_code == 200


def test_chat_start_requires_a_runner(api):
    client, _, _ = api
    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start").status_code == 409


def test_relative_data_dir_gives_the_analyst_an_absolute_workspace(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    projects = SDLCProjectManager(tmp_path / "projects")
    tasks = SDLCTaskManager(tmp_path / "tasks")
    projects.save_project(SDLCProjectConfig(
        id="shop", name="Shop", enabled=True, sdlc_enabled=True,
        workflow=ProjectWorkflowConfig(stages=[]), agents={},
    ))
    service = TaskDiscoveryService(projects, tasks, Path("data/task-discovery"), projects.secrets)
    session = service.create_session(CreateDiscoverySessionRequest(project_id="shop"))

    workspace = service._workspace(session)

    assert workspace == tmp_path.resolve() / "data" / "task-discovery" / "workspaces" / session.id
    valid, error = validate_workdir(workspace)
    assert valid, error


def test_chat_start_restates_the_jira_task_text_and_runs_once(api, monkeypatch):
    client, service, _ = api
    prompts = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_get(*args, **kwargs):
        return issue()

    async def fake(session, prompt):
        prompts.append(prompt)
        return "The task text is SHOP-7: Add cart — Users need a cart. I have some questions."

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "get_issue", fake_get)
    monkeypatch.setattr(service, "_run_analyst", fake)

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    assert client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN}).status_code == 200
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/jira/select", json={"key": "SHOP-7"}).status_code == 200
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    }).status_code == 200

    first = client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start")
    second = client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start")
    assert first.status_code == 200 and second.status_code == 200
    assert len(prompts) == 1
    assert "restate the Jira task text" in prompts[0]
    assert "Title: Add cart" in prompts[0]
    assert "Users need a cart." in prompts[0]
    messages = first.json()["messages"]
    assert messages[-1]["role"] == "assistant"
    assert "have some questions" in messages[-1]["content"]
    assert len(second.json()["messages"]) == len(messages)


def _fake_analyst(data: dict, final: bool):
    async def fake(session, prompt):
        if final:
            payload = {
                "title": data.get("title", "Add cart"),
                "description": "Users need a cart before checkout.",
                "objective": "Allow checkout.",
                "expected_behavior": "The cart persists.",
                "scope": "Backend and frontend.",
                "technical_notes": "Use the existing API.",
                "dependencies": [],
                "acceptance_criteria": ["A cart can be created."],
            }
            return "```json\n" + json.dumps(payload) + "\n```"
        return "Which users must be able to see the cart?"
    return fake


@pytest.mark.parametrize("cleanup_denied", [False, True])
def test_codex_startup_uses_temporary_config_only_when_denied(tmp_path, monkeypatch, cleanup_denied):
    from backend.app import task_discovery
    from backend.app.task_discovery import _analyst_codex_home

    home = tmp_path / "home"
    home.mkdir()
    (home / "config.toml").write_text("[mcp_servers.cognia]")
    (home / "company.config.toml").write_text('model = "test"')
    (home / "auth.json").write_text("{}")
    with _analyst_codex_home(home, "company") as original:
        assert original == home
    startup = home / "tmp" / "arg0-windows"
    assert not list(startup.iterdir())
    mkdir = Path.mkdir

    def deny_probe(path, *args, **kwargs):
        if path.parent == startup:
            raise PermissionError
        return mkdir(path, *args, **kwargs)

    monkeypatch.setattr(Path, "mkdir", deny_probe)
    if cleanup_denied:
        def deny_cleanup(path):
            raise PermissionError("Codex child process still holds a handle")

        monkeypatch.setattr(task_discovery.tempfile, "mkdtemp", lambda **_: tmp_path / "isolated")
        (tmp_path / "isolated").mkdir()
        monkeypatch.setattr(task_discovery.shutil, "rmtree", deny_cleanup)

    with pytest.raises(RuntimeError, match="runner failed"):
        with _analyst_codex_home(home, "company") as isolated:
            assert isolated != home
            assert {p.name for p in isolated.iterdir()} == {"config.toml", "company.config.toml"}
            assert (isolated / "config.toml").read_text() == "[mcp_servers.cognia]"
            raise RuntimeError("runner failed")
    assert isolated.exists() == cleanup_denied
    assert (home / "auth.json").is_file()


def test_codex_analyst_reply_keeps_only_the_last_agent_message():
    output = "\n".join([
        "OpenAI Codex v0.162.1",
        "user",
        "Project: Shop (shop)",
        "warning: Model metadata for `developer-model` not found.",
        json.dumps({"type": "thread.started", "thread_id": "thread-1"}),
        json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Let me read the docs first."}}),
        json.dumps({"type": "item.completed", "item": {"type": "command_execution", "command": "ls", "aggregated_output": "PROJECT_CONTEXT.md"}}),
        json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Which environments need the multiline value?"}}),
    ])

    assert analyst_reply("codex", output) == "Which environments need the multiline value?"
    assert analyst_reply("codex", "Plain answer") == "Plain answer"
    assert analyst_reply("native", output) == output
    failed = json.dumps({"type": "turn.failed", "error": {"message": "Out of credits"}})
    assert analyst_reply("codex", failed) == "Out of credits"


def test_codex_analyst_chat_stores_only_the_final_answer(api, monkeypatch):
    client, _, _ = api
    captured = {}
    transcript = "\n".join([
        "OpenAI Codex v0.162.1",
        "user",
        "Project: Shop (shop)",
        "warning: Model metadata for `developer-model` not found.",
        json.dumps({"type": "thread.started", "thread_id": "thread-1"}),
        json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Let me read the docs first."}}),
        json.dumps({"type": "item.completed", "item": {"type": "command_execution", "command": "ls", "aggregated_output": "PROJECT_CONTEXT.md"}}),
        json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Which environments need the multiline value?"}}),
    ])

    class FakeCodex:
        async def execute(self, config):
            captured["options"] = dict(config.runtime_specific_options)
            captured["prompt"] = config.prompt
            return ExecutionResult(exit_code=0, output=transcript, success=True, error_message="")

    monkeypatch.setattr(runtime_registry, "get", lambda runner: FakeCodex() if runner == "codex" else None)

    session = client.post("/api/task-discovery/sessions", json={
        "project_id": "shop", "initial_request": "PODW-396: change value column type",
    }).json()
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/jira/skip").status_code == 200
    assert client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "codex", "provider": "company", "model": "developer-model",
    }).status_code == 200

    started = client.post(f"/api/task-discovery/sessions/{session['id']}/chat/start")
    assert started.status_code == 200, started.text

    assert captured["options"]["codex_json"] is True
    assert "Taskloom's task discovery analyst" in captured["prompt"]
    messages = started.json()["messages"]
    assert [message["role"] for message in messages] == ["user", "assistant"]
    assert messages[0]["content"] == "PODW-396: change value column type"
    assert messages[-1]["content"] == "Which environments need the multiline value?"
    assert "OpenAI Codex" not in messages[-1]["content"]


def test_legacy_aifa_selection_tracks_installed_profile_only(monkeypatch, tmp_path):
    from backend.app.task_discovery import _runner_provider

    monkeypatch.setenv("CODEX_HOME", str(tmp_path))
    profile = tmp_path / "aifa-junior.config.toml"
    profile.write_text('model="developer-model"\nmodel_provider="aifa"')
    assert _runner_provider("codex", "company", "aifa-junior") == "aifa"
    assert _runner_provider("codex", "company", "aifa-missing") == "company"
    assert _runner_provider("native", "company", "aifa-junior") == "company"
    profile.write_text('model="developer-model"\nmodel_provider="company"')
    assert _runner_provider("codex", "company", "aifa-junior") == "company"


def test_combo_catalog_uses_cache_and_aifa_override(monkeypatch, tmp_path):
    from backend.app import execution_combos as combos
    from unittest.mock import AsyncMock

    monkeypatch.setenv("CODEX_HOME", str(tmp_path))
    (tmp_path / "models_cache.json").write_text(json.dumps({"models": [
        {"slug": "astra", "visibility": "list"}, {"slug": "sol", "visibility": "list"},
        {"slug": "hidden", "visibility": "hide"}]}))
    (tmp_path / "aifa.config.toml").write_text('model="default"\nmodel_provider="company"')
    monkeypatch.setattr(combos, "_combo_cache", None)
    monkeypatch.setattr(combos, "_combo_cache_at", 0)
    monkeypatch.setattr(combos.shutil, "which", lambda name: name == "codex")
    monkeypatch.setattr(combos, "_codex_app_server_models", AsyncMock(return_value=["astra"]))
    monkeypatch.setattr(combos, "_ollama_model_names", AsyncMock(return_value=[]))
    monkeypatch.setattr(combos, "_aifa_models", lambda *args: ["default", "extra"])
    rows = asyncio.run(combos.list_execution_combos(True))["combos"]
    codex = [(c["model"], c["codex_profile"]) for c in rows if c["runtime"] == "codex"]
    assert sorted(codex) == [("astra", ""), ("default", "aifa"), ("extra", "aifa"), ("sol", "")]


def test_jira_comment_is_scoped_to_the_connected_server(monkeypatch):
    from unittest.mock import AsyncMock
    monkeypatch.setattr(jira_integration, "credentials", lambda _: (BASE, "", TOKEN, "bearer"))
    send = AsyncMock()
    monkeypatch.setattr(jira_integration, "request_json", send)
    with pytest.raises(jira_integration.JiraError):
        asyncio.run(jira_integration.add_comment(None, "SHOP-7", "https://other/browse/SHOP-7", "work"))
    send.assert_not_awaited()
    asyncio.run(jira_integration.add_comment(None, "SHOP-7", issue()["url"], "work"))
    send.assert_awaited_once_with(BASE, "", TOKEN, "/rest/api/2/issue/SHOP-7/comment",
                                  "POST", {"body": "work"}, auth_mode="bearer")


def test_call_audio_is_private_and_does_not_change_chat(api, monkeypatch):
    import httpx

    client, service, _ = api
    session = service.create_session(CreateDiscoverySessionRequest(project_id="shop"))
    url = f"/api/task-discovery/sessions/{session.id}/speech"
    monkeypatch.setenv("AIFA_ASR_TOKEN", "test-token")
    monkeypatch.setenv("AIFA_ASR_USER_ID", "نام")
    audio = b"RIFF1234WAVEdata"
    results = [audio, b"not audio"]

    async def synthesize(self, endpoint, **kwargs):
        assert endpoint.endswith("/v1/audio/speech")
        assert kwargs["headers"]["Authorization"] == "Bearer test-token"
        assert "x-user-id" not in kwargs["headers"]
        assert kwargs["json"] == {"input": "سلام", "model": "AIFA-tts", "voice": "alloy"}
        return httpx.Response(200, content=results.pop(0), request=httpx.Request("POST", endpoint))

    monkeypatch.setattr(httpx.AsyncClient, "post", synthesize)
    assert client.post(url, json={"text": "a" * 501}).status_code == 422
    response = client.post(url, json={"text": "سلام"})
    assert response.content == audio
    assert response.headers["cache-control"] == "no-store"
    assert client.post(url, json={"text": "سلام"}).json() == {"detail": "voice_playback"}
    assert service.load(session.id).messages == []


def test_voice_input_only_returns_editable_text(api, monkeypatch):
    import httpx
    from backend.app import voice_input

    client, service, _ = api
    session = service.create_session(CreateDiscoverySessionRequest(project_id="shop"))
    url = f"/api/task-discovery/sessions/{session.id}/transcribe"
    headers = {"content-type": "audio/webm;codecs=opus"}
    monkeypatch.setenv("AIFA_ASR_TOKEN", "test-token")
    responses = [(200, {"text": " سلام "}), (401, {"error": "private"})]

    async def upload(self, endpoint, **kwargs):
        assert endpoint == voice_input.ENDPOINT
        assert kwargs["headers"]["Authorization"] == "Bearer test-token"
        assert kwargs["files"]["file"] == ("voice.webm", b"sample", "audio/webm")
        assert kwargs["data"] == {"model": "AIFA-asr-telegram"}
        status, body = responses.pop(0)
        return httpx.Response(status, json=body, request=httpx.Request("POST", endpoint))

    monkeypatch.setattr(httpx.AsyncClient, "post", upload)
    assert client.post(url, content=b"sample").status_code == 415
    assert client.post(url, headers=headers, content=b"").status_code == 422
    assert client.post(url, headers=headers, content=b"sample").json() == {"text": "سلام"}
    assert service.load(session.id).messages == []
    assert client.post(url, headers=headers, content=b"sample").json() == {"detail": "voice_auth"}
    monkeypatch.setattr(voice_input, "MAX_BYTES", 3)
    assert client.post(url, headers=headers, content=b"sample").status_code == 413


def test_existing_issue_comment_target_keeps_description_and_posts_a_comment(api, monkeypatch):
    client, service, tasks = api
    updates = []
    comments = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_get(base, username, secret, key, auth_mode="auto"):
        return issue()

    async def fake_update(base, username, secret, key, summary, description, auth_mode="auto"):
        updates.append((key, summary, description))
        return {**issue(), "summary": summary, "description": description}

    async def fake_comment(secrets, key, url, text):
        comments.append((key, url, text))

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "get_issue", fake_get)
    monkeypatch.setattr(jira_integration, "update_issue", fake_update)
    monkeypatch.setattr(jira_integration, "add_comment", fake_comment)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Cart checkout"}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN})
    client.post(f"/api/task-discovery/sessions/{session['id']}/jira/select", json={"key": "SHOP-7"})
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    approved = client.post(f"/api/task-discovery/sessions/{session['id']}/approve",
                           json={"jira_prompt_target": "comment"})
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["jira_prompt_target"] == "comment"
    assert updates and updates[0][2] == "Users need a cart."
    assert comments and comments[0][0] == "SHOP-7"
    assert comments[0][2].startswith("# Cart checkout")
    task = asyncio.run(tasks.load_task(body["pipeline_task_id"]))
    assert task.jira_issue_key == "SHOP-7"


def test_new_issue_comment_target_creates_the_issue_then_posts_the_prompt_as_a_comment(api, monkeypatch):
    client, service, _ = api
    created = []
    comments = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_create(base, username, secret, project_key, summary, description, issue_type, auth_mode="auto"):
        created.append((project_key, summary, description, issue_type))
        return issue("SHOP-99")

    async def fake_comment(secrets, key, url, text):
        comments.append((key, text))

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "create_issue", fake_create)
    monkeypatch.setattr(jira_integration, "add_comment", fake_comment)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Cart checkout"}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN})
    client.post(f"/api/task-discovery/sessions/{session['id']}/jira/new", json={
        "request": "Users need a cart before checkout.", "project_key": "SHOP", "issue_type": "Task",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    approved = client.post(f"/api/task-discovery/sessions/{session['id']}/approve",
                           json={"jira_prompt_target": "comment"})
    assert approved.status_code == 200, approved.text
    assert created and created[0][0] == "SHOP" and created[0][2] == ""
    assert comments and comments[0][0] == "SHOP-99" and comments[0][1].startswith("# Cart checkout")


def test_skipped_jira_can_create_a_new_issue_at_approval_and_still_link_the_pipeline_task(api, monkeypatch):
    client, service, tasks = api
    created = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def fake_create(base, username, secret, project_key, summary, description, issue_type, auth_mode="auto"):
        created.append((project_key, summary, description, issue_type))
        return issue("SHOP-77")

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "create_issue", fake_create)
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Simple change"}, final=True))

    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN})
    client.post(f"/api/task-discovery/sessions/{session['id']}/jira/skip")
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    approved = client.post(f"/api/task-discovery/sessions/{session['id']}/approve", json={
        "create_jira_issue": True, "jira_project_key": "shop", "jira_issue_type": "Task",
    })
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["jira_mode"] == "new"
    assert body["jira_issue"]["key"] == "SHOP-77"
    assert created and created[0][0] == "SHOP" and created[0][1] == "Simple change"
    task = asyncio.run(tasks.load_task(body["pipeline_task_id"]))
    assert task.jira_issue_key == "SHOP-77"
    assert task.jira_issue_url == f"{BASE}/browse/SHOP-77"
    assert task.discovery_session_id == session["id"]


def test_skipped_jira_needs_a_project_key_to_create_the_issue_at_approval(api, monkeypatch):
    client, service, _ = api
    monkeypatch.setattr(service, "_run_analyst", _fake_analyst({"title": "Simple change"}, final=True))
    session = client.post("/api/task-discovery/sessions", json={"project_id": "shop"}).json()
    client.post(f"/api/task-discovery/sessions/{session['id']}/jira/skip")
    client.post(f"/api/task-discovery/sessions/{session['id']}/runner", json={
        "runner": "native", "provider": "ollama", "model": "qwen3",
    })
    client.post(f"/api/task-discovery/sessions/{session['id']}/final")
    response = client.post(f"/api/task-discovery/sessions/{session['id']}/approve",
                           json={"create_jira_issue": True, "jira_project_key": ""})
    assert response.status_code == 409


def test_jira_status_stops_reporting_connected_after_the_credential_is_rejected(api, monkeypatch):
    client, service, _ = api

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    async def expired(*args, **kwargs):
        raise jira_integration.JiraError("Jira session cookie is invalid or expired.", 401)

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    monkeypatch.setattr(jira_integration, "search", expired)

    assert client.put("/api/integrations/jira", json={
        "url": BASE, "auth_mode": "cookie", "secret": "JSESSIONID=abc",
    }).status_code == 200
    assert client.get("/api/integrations/jira").json()["connected"] is True

    failed = client.get("/api/integrations/jira/issues?query=cart")
    assert failed.status_code == 400
    status = client.get("/api/integrations/jira").json()
    assert status["connected"] is False
    assert "invalid or expired" in status["error"]


def test_jira_status_verify_checks_the_saved_credential_and_clears_it_after_reconnecting(api, monkeypatch):
    client, service, _ = api
    calls = []

    async def fake_connect(*args, **kwargs):
        return {"account": "alice", "email": "", "account_id": "a1"}

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    assert client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN}).status_code == 200

    async def expired(*args, **kwargs):
        calls.append(1)
        raise jira_integration.JiraError("Jira access token is invalid or expired.", 401)

    monkeypatch.setattr(jira_integration, "connect", expired)
    verified = client.get("/api/integrations/jira?verify=true").json()
    assert calls and verified["connected"] is False
    assert "invalid or expired" in verified["error"]
    assert client.get("/api/integrations/jira").json()["connected"] is False

    monkeypatch.setattr(jira_integration, "connect", fake_connect)
    assert client.put("/api/integrations/jira", json={"url": BASE, "token": TOKEN}).status_code == 200
    assert client.get("/api/integrations/jira?verify=true").json()["connected"] is True
    assert "error" not in client.get("/api/integrations/jira").json()
