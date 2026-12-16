from unittest.mock import Mock

from fastapi.testclient import TestClient

from backend.app import main
from backend.app.services import _ollama_runner


def test_preview_resolves_unsaved_stage_settings_without_accessing_saved_projects(monkeypatch):
    projects = Mock()
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    response = TestClient(main.app).post("/api/execution/preview", json={
        "stages": ["analysis", "backend", "custom", "qa", "disabled", "local", "invalid"],
        "agents": {
            "custom": {"runner": "claude", "provider_override": "codex", "model_override": "agent-model"},
            "qa": {"runner": "claude"},
            "disabled": {"enabled": False},
            "invalid": {"provider_override": "invalid"},
        },
        "ai_settings": {
            "default_provider": "codex",
            "default_model": "project-model",
            "stage_providers": {
                "analysis": {"provider": "claude", "model": "ignored", "inherit_from_project": True},
                "backend": {"provider": "claude", "model": "stage-model", "inherit_from_project": False},
                "local": {"provider": "ollama", "model": "form-model", "inherit_from_project": False},
            },
        },
    })

    assert response.status_code == 200
    rows = response.json()["stages"]
    assert [(row["stage"], row["source"], row.get("runner"), row.get("model")) for row in rows] == [
        ("analysis", "project", "codex", "project-model"),
        ("backend", "stage", "claude", "stage-model"),
        ("custom", "agent", "codex", "agent-model"),
        ("qa", "runner", "claude", None),
        ("disabled", "disabled", None, None),
        ("local", "stage", "ollama", _ollama_runner.model),
        ("invalid", "invalid", None, None),
    ]
    assert rows[-2]["configured_model"] == "form-model"
    assert not projects.mock_calls
