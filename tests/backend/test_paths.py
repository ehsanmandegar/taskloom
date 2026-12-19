"""Portable project paths: stored relative, resolved with the machine's workspace root."""

import json

from backend.app import paths
from backend.app.models import AgentConfig, SDLCProjectConfig
from backend.app.services import SDLCProjectManager


def test_relative_paths_resolve_and_portable_paths_round_trip(tmp_path, monkeypatch):
    root = tmp_path / "workspace"
    root.mkdir()
    monkeypatch.setenv("TASKLOOM_WORKSPACE_ROOT", str(root))

    assert paths.resolve("shop/backend") == str((root / "shop" / "backend").resolve())
    assert paths.portable(str(root / "shop" / "backend")) == "shop/backend"
    assert paths.portable(str(root)) == "."
    assert paths.portable(str(tmp_path / "outside")) == str((tmp_path / "outside").resolve())
    assert paths.portable("already/relative") == "already/relative"


def test_workspace_root_settings_are_written_locally(tmp_path, monkeypatch):
    settings = tmp_path / "workspace.json"
    monkeypatch.delenv("TASKLOOM_WORKSPACE_ROOT", raising=False)
    monkeypatch.setenv("TASKLOOM_WORKSPACE_SETTINGS", str(settings))

    saved = paths.save_workspace_root(str(tmp_path / "my-root"))

    assert saved.is_dir()
    assert paths.workspace_root() == saved
    assert json.loads(settings.read_text(encoding="utf-8"))["workspace_root"] == str(saved)
    assert paths.workspace_root_info()["source"] == "file"


def test_project_manager_stores_paths_relative_and_loads_them_absolute(tmp_path, monkeypatch):
    root = tmp_path / "workspace"
    root.mkdir()
    monkeypatch.setenv("TASKLOOM_WORKSPACE_ROOT", str(root))
    projects = tmp_path / "data" / "projects"
    manager = SDLCProjectManager(projects)
    project = SDLCProjectConfig(
        id="shop",
        name="Shop",
        agents={"backend": AgentConfig(project_path=str(root / "shop" / "backend"), knowledge_path=str(root / "shop" / "knowledge"))},
    )

    manager.save_project(project)
    stored = json.loads((projects / "shop.json").read_text(encoding="utf-8"))
    assert stored["agents"]["backend"]["project_path"] == "shop/backend"
    assert stored["agents"]["backend"]["knowledge_path"] == "shop/knowledge"

    reloaded = SDLCProjectManager(projects).get_project("shop")
    assert reloaded.agents["backend"].project_path == str((root / "shop" / "backend").resolve())
    assert reloaded.agents["backend"].knowledge_path == str((root / "shop" / "knowledge").resolve())


def test_paths_outside_the_workspace_stay_absolute(tmp_path, monkeypatch):
    root = tmp_path / "workspace"
    root.mkdir()
    outside = tmp_path / "elsewhere"
    outside.mkdir()
    monkeypatch.setenv("TASKLOOM_WORKSPACE_ROOT", str(root))
    manager = SDLCProjectManager(tmp_path / "data" / "projects")

    manager.save_project(SDLCProjectConfig(id="other", name="Other", agents={"qa": AgentConfig(project_path=str(outside))}))

    stored = json.loads((tmp_path / "data" / "projects" / "other.json").read_text(encoding="utf-8"))
    assert stored["agents"]["qa"]["project_path"] == str(outside.resolve())
