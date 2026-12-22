from unittest.mock import Mock

from fastapi.testclient import TestClient

from backend.app import main, workspace_launcher
from backend.app.models import AgentConfig, SDLCProjectConfig


WORKSPACE = "/api/sdlc/projects/dws/agents/backend/workspace"


def test_workspace_open_uses_saved_stage_folder_and_allowed_targets(tmp_path, monkeypatch):
    folder = tmp_path / "folder with spaces"
    folder.mkdir()
    project = SDLCProjectConfig(id="dws", name="DWS", agents={
        "backend": AgentConfig(project_path=str(folder)),
    })
    monkeypatch.setattr(main.sdlc_project_manager, "get_project", lambda project_id: project if project_id == "dws" else None)
    launcher = Mock()
    monkeypatch.setattr(workspace_launcher, "open_workspace", launcher)
    client = TestClient(main.app, client=("127.0.0.1", 50100))
    assert client.get(WORKSPACE).json() == {"path": str(folder)}
    for target in ("folder", "vscode", "pycharm", "cmd"):
        response = client.post(WORKSPACE + "/open", json={"target": target, "path": str(tmp_path)})
        assert response.status_code == 200
        launcher.assert_called_with(folder, target)
    assert client.post(WORKSPACE + "/open", json={"target": "other"}).status_code == 422
    assert launcher.call_count == 4

    launcher.side_effect = FileNotFoundError()
    response = client.post(WORKSPACE + "/open", json={"target": "pycharm"})
    assert response.status_code == 404
    assert "PyCharm" in response.json()["detail"]


def test_workspace_open_requires_a_local_connection(monkeypatch):
    launcher = Mock()
    monkeypatch.setattr(workspace_launcher, "open_workspace", launcher)
    client = TestClient(main.app, client=("192.0.2.50", 50100))
    response = client.post(WORKSPACE + "/open", json={"target": "folder"})
    assert response.status_code == 403
    launcher.assert_not_called()
