import base64
import json

from fastapi.testclient import TestClient

from backend.app import gitlab_integration, main
from backend.app.services import SDLCProjectManager


ENDPOINT = "/api/sdlc/agent-settings/backend/suggestions"
README = """# Example
## Installation
```bash
pip install -r requirements.txt
```
## Run locally
```bash
uvicorn server:app
```
## Agent instructions
Keep public API changes compatible.
"""


def test_suggest_from_local_readme_without_saving_or_running(tmp_path, monkeypatch):
    manager = SDLCProjectManager(tmp_path / "saved")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    folder = tmp_path / "workspace"
    folder.mkdir()
    (folder / "README.md").write_text(README, encoding="utf-8")
    (folder / "docs").mkdir()
    (folder / "docs" / "architecture.md").write_text("# Layers", encoding="utf-8")
    client = TestClient(main.app)
    response = client.post(ENDPOINT, json={
        "id": "draft", "name": "Draft", "agents": {"backend": {"project_path": str(folder)}},
    })
    assert response.status_code == 200
    result = response.json()
    assert result["values"] == {
        "project_path": str(folder), "knowledge_path": str(folder / "docs"),
        "setup_command": "pip install -r requirements.txt", "run_command": "uvicorn server:app",
        "system_prompt": "Keep public API changes compatible.",
    }
    assert result["evidence"]["setup_command"] == ["README.md"]
    assert manager.list_projects() == []


def test_suggest_from_selected_gitlab_branch_before_clone(tmp_path, monkeypatch):
    manager = SDLCProjectManager(tmp_path / "saved")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    base = "https://gitlab.example.test"
    token = "test-token"
    manager.secrets.set(gitlab_integration.CONNECTION_KEY, json.dumps({"url": base, "token": token}))

    async def api(url, credential, path):
        assert (url, credential) == (base, token)
        assert path.startswith("/projects/42/repository/")
        assert "ref=feature%2Fsetup" in path
        if "/tree?" in path:
            if "path=Docs" in path:
                return [{"name": "training.md", "type": "blob"}], ""
            return [{"name": "package.json", "type": "blob"}, {"name": "Docs", "type": "tree"}], ""
        if "/files/Docs%2Ftraining.md?" in path:
            content = "# Training"
        else:
            assert "/files/package.json?" in path
            content = '{"packageManager":"pnpm@9", "scripts":{"start":"node server.js"}}'
        return {"encoding": "base64", "content": base64.b64encode(content.encode()).decode()}, ""

    monkeypatch.setattr(gitlab_integration, "api", api)
    folder = tmp_path / "future-clone"
    response = TestClient(main.app).post(ENDPOINT, json={
        "id": "draft", "name": "Draft", "agents": {"backend": {"repository": {
            "mode": "existing", "provider": "gitlab", "url": f"{base}/team/repo.git",
            "gitlab_url": base, "gitlab_project_id": 42, "default_branch": "feature/setup",
            "local_path": str(folder),
        }}},
    })
    assert response.status_code == 200
    assert response.json()["values"]["knowledge_path"] == str(folder / "Docs")
    assert response.json()["values"]["run_command"] == "pnpm run start"
    assert response.json()["values"]["setup_command"] == "pnpm install"
    assert response.json()["evidence"]["knowledge_path"] == ["Docs", "Docs/training.md"]
    assert not folder.exists()
    assert token not in response.text



def test_suggest_from_monorepo_structure_and_manifests_without_readme(tmp_path):
    folder = tmp_path / "workspace"
    backend = folder / "apps" / "api"
    frontend = folder / "apps" / "web"
    knowledge = folder / "docs" / "backend"
    for path in (backend, frontend, knowledge):
        path.mkdir(parents=True)
    (frontend / "package.json").write_text('{"scripts":{"dev":"vite"}}', encoding="utf-8")
    (backend / "requirements.txt").write_text("fastapi\nuvicorn", encoding="utf-8")
    (backend / "main.py").write_text("from fastapi import FastAPI\napi = FastAPI()", encoding="utf-8")
    (knowledge / "tutorial.md").write_text("# Running the API", encoding="utf-8")
    (folder / "AGENTS.md").write_text("# Project conventions", encoding="utf-8")

    response = TestClient(main.app).post(ENDPOINT, json={
        "id": "draft", "name": "Draft", "agents": {"backend": {"project_path": str(folder)}},
    })
    assert response.status_code == 200
    result = response.json()
    assert result["values"]["knowledge_path"] == str(knowledge)
    assert result["values"]["setup_command"] == 'cd "apps/api" && python -m pip install -r requirements.txt'
    assert result["values"]["run_command"] == 'cd "apps/api" && python -m uvicorn main:api --reload'
    assert "AGENTS.md" in result["values"]["system_prompt"]
    assert result["evidence"]["run_command"] == ["apps/api/main.py"]


def test_empty_project_leaves_commands_and_knowledge_without_suggestions(tmp_path):
    response = TestClient(main.app).post(ENDPOINT, json={
        "id": "draft", "name": "Draft", "agents": {"backend": {"project_path": str(tmp_path)}},
    })
    assert response.status_code == 200
    assert response.json()["values"] == {"project_path": str(tmp_path)}
