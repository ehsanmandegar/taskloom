from copy import deepcopy
from unittest.mock import Mock

from fastapi.testclient import TestClient
from backend.app import main
from backend.app.execution_profiles import profile_manager
from backend.app.models import SDLCProjectConfig


def test_replacement_clears_old_model_overrides_without_touching_input():
    project = {
        "ai_settings": {"default_provider": "anthropic", "stage_providers": {
            "backend": {"provider": "anthropic", "inherit_from_project": False},
        }},
        "agents": {"backend": {"provider_override": "anthropic", "model_override": "old",
                               "project_path": "keep-this", "enabled": True}},
    }
    original = deepcopy(project)
    updated = profile_manager.apply_to_project("fast", project, replace_overrides=True)
    assert project == original
    config = SDLCProjectConfig.model_validate({"id": "draft", "name": "Draft", **updated})
    provider, model, _ = config.agents["backend"].get_effective_provider(config.ai_settings, "backend")
    assert (provider, model) == ("ollama", "qwen3.5:0.8b")
    assert config.agents["backend"].cli_timeout_seconds == 600
    assert config.agents["backend"].project_path == "keep-this"


def test_stage_specific_preset_replaces_previous_stage_settings():
    updated = profile_manager.apply_to_project("analysis-focused", {
        "ai_settings": {"stage_providers": {"obsolete": {}}},
        "agents": {"analysis": {}, "backend": {}},
    }, replace_overrides=True)
    assert "obsolete" not in updated["ai_settings"]["stage_providers"]
    assert updated["ai_settings"]["stage_providers"]["backend"]["provider"] == "ollama"
    assert updated["agents"]["analysis"]["cli_timeout_seconds"] == 3600
    assert updated["agents"]["backend"]["cli_timeout_seconds"] == 1200


def test_draft_endpoint_uses_form_body_and_never_touches_persisted_project(monkeypatch):
    manager = Mock()
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    draft = {"id": "existing", "name": "Unsaved name", "agents": {"backend": {}}}
    response = TestClient(main.app).post("/api/execution/profiles/fast/apply", json={
        "project_id": "existing", "project": draft, "persist": False, "replace_overrides": True,
    })
    assert response.status_code == 200
    assert response.json()["project"]["name"] == "Unsaved name"
    assert response.json()["project"]["agents"]["backend"]["cli_timeout_seconds"] == 600
    manager.get_project.assert_not_called()
    manager.save_project.assert_not_called()


def test_legacy_endpoint_still_saves_existing_project(monkeypatch):
    manager = Mock()
    manager.get_project.return_value = SDLCProjectConfig(id="saved", name="Saved", agents={"backend": {}})
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    response = TestClient(main.app).post("/api/execution/profiles/fast/apply", json={"project_id": "saved"})
    assert response.status_code == 200
    manager.save_project.assert_called_once()
    assert manager.save_project.call_args.args[0].agents["backend"].cli_timeout_seconds == 600


def test_unknown_preset_is_a_client_error(monkeypatch):
    manager = Mock()
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    response = TestClient(main.app).post("/api/execution/profiles/unknown/apply", json={
        "project": {"name": "Draft"}, "persist": False,
    })
    assert response.status_code == 400
    manager.save_project.assert_not_called()
