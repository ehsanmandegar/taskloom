import asyncio

import pytest
from fastapi.testclient import TestClient

from backend.app import main, sdlc_runner
from backend.app.models import AgentConfig, AgentResult, ProjectWorkflowConfig, RunStatus, SDLCProjectConfig, SDLCStatus, SDLCTask, StageRunner, TaskState
from backend.app.services import SDLCProjectManager, SDLCTaskManager
from backend.app.stage_catalog import StageCatalog, StageConflictError, StageDefinition


def test_shared_stage_survives_restart_and_can_be_selected_in_two_projects(tmp_path):
    catalog = StageCatalog(tmp_path / "stages.json")
    catalog.create(StageDefinition(id="pm", name="PM", description="Plan the delivery and priorities"))
    manager = SDLCProjectManager(tmp_path / "projects")
    for project_id in ("one", "two"):
        manager.save_project(SDLCProjectConfig(id=project_id, name=project_id,
            workflow=ProjectWorkflowConfig(stages=["pm", "backend"])))
    loaded = SDLCProjectManager(tmp_path / "projects")
    for project_id in ("one", "two"):
        agent = loaded.get_project(project_id).agents["pm"]
        assert agent.stage_name == "PM" and agent.report_only is True
        assert agent.system_prompt == "Plan the delivery and priorities"
    assert StageCatalog(tmp_path / "stages.json").list()[-1]["id"] == "pm"
    loaded.get_project("one").agents["pm"].project_path = "project-one"
    assert loaded.get_project("two").agents["pm"].project_path == ""


def test_catalog_does_not_add_unselected_stages_to_other_projects(tmp_path):
    StageCatalog(tmp_path / "stages.json").create(StageDefinition(id="pm", name="PM"))
    manager = SDLCProjectManager(tmp_path / "projects")
    project = SDLCProjectConfig(id="normal", name="Normal")
    manager.save_project(project)
    assert "pm" not in project.workflow.stages and "pm" not in project.agents


@pytest.mark.parametrize("stage", [StageDefinition(id="backend", name="Backend 2"),
                                 StageDefinition(id="pm", name="PM"),
                                 StageDefinition(id="other", name="pm"),
                                 StageDefinition(id="done", name="Done stage")])
def test_duplicates_and_reserved_identifiers_do_not_overwrite_catalog(tmp_path, stage):
    catalog = StageCatalog(tmp_path / "stages.json")
    catalog.create(StageDefinition(id="pm", name="PM"))
    with pytest.raises(StageConflictError):
        catalog.create(stage)
    assert len(catalog.list()) == 7


def test_only_system_admin_can_manage_stage_catalog(tmp_path, monkeypatch):
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    monkeypatch.setattr(main, "sdlc_project_manager", SDLCProjectManager(tmp_path / "projects"))
    monkeypatch.setattr(main.accounts, "current_session", lambda request: {"user": {"is_super_admin": False}})
    monkeypatch.setattr(main.accounts, "_admin_token_matches", lambda request: False)
    client = TestClient(main.app)
    url = "/api/sdlc/stages"
    stage = {"id": "scrum", "name": "Scrum", "description": "Plan a sprint"}
    assert client.post(url, json=stage).status_code == 403
    assert client.put(url + "/scrum", json=stage).status_code == 403
    monkeypatch.setattr(main.accounts, "current_session", lambda request: {"user": {"is_super_admin": True}})
    assert client.post(url, json=stage).status_code == 201
    assert client.post(url, json=stage).status_code == 409
    assert client.put(url + "/qa", json={**stage, "id": "qa"}).status_code == 409
    assert client.put(url + "/scrum", json={**stage, "id": "new"}).status_code == 422
    changed = {**stage, "name": "Scrum Master", "archived": True}
    assert client.put(url + "/scrum", json=changed).status_code == 200
    assert client.get(url).json()[-1]["archived"]
    assert client.put(url + "/scrum", json=stage).json()["archived"] is False


def test_project_stages_can_change_without_affecting_other_projects(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "sdlc_project_manager", SDLCProjectManager(tmp_path / "projects"))
    monkeypatch.setattr(main, "sdlc_task_manager", SDLCTaskManager(tmp_path / "tasks"))
    monkeypatch.setattr(main, "_creation_team", lambda request: None)
    monkeypatch.setattr(main, "_project_admin", lambda *args: None)
    catalog = StageCatalog(tmp_path / "stages.json")
    scrum = StageDefinition(id="scrum", name="Scrum", description="Plan the sprint")
    catalog.create(scrum)
    client = TestClient(main.app)
    url = "/api/sdlc/projects"
    project = {"id": "one", "name": "One", "workflow": {"stages": ["backend", "scrum"]}}
    assert client.post(url, json=project).status_code == 200
    other = {**project, "id": "two"}
    assert client.post(url, json=other).status_code == 200
    project["workflow"]["stages"] = ["scrum", "analysis", "backend"]
    project["agents"] = {"scrum": {"stage_name": "Team one", "system_prompt": "Local instructions"}}
    assert client.put(url + "/one", json=project).status_code == 200
    manager = main.sdlc_project_manager
    assert manager.get_project("one").agents["scrum"].stage_name == "Team one"
    assert manager.get_project("two").agents["scrum"].stage_name == "Scrum"
    catalog.update(scrum.model_copy(update={"archived": True}))
    assert client.put(url + "/one", json=project).status_code == 200
    assert client.post(url, json={**other, "id": "three"}).status_code == 422
    project["workflow"]["stages"] = ["backend"]
    assert client.put(url + "/one", json=project).status_code == 200
    for invalid in (["scrum"], ["unknown"], ["qa", "qa"], []):
        project["workflow"]["stages"] = invalid
        assert client.put(url + "/one", json=project).status_code == 422


@pytest.mark.parametrize("order", [["pm", "backend"], ["backend", "pm"]])
def test_custom_stage_runs_in_selected_order_and_has_its_own_filter(tmp_path, monkeypatch, order):
    StageCatalog(tmp_path / "stages.json").create(StageDefinition(id="pm", name="PM"))
    projects = SDLCProjectManager(tmp_path / "projects")
    project = SDLCProjectConfig(id="delivery", name="Delivery", workflow=ProjectWorkflowConfig(
        stages=order, require_final_human_approval=True))
    projects.save_project(project)
    manager = SDLCTaskManager(tmp_path / "tasks")
    calls = []

    async def scenario():
        pm_running, release = asyncio.Event(), asyncio.Event()

        async def agent(stage, *args, **kwargs):
            calls.append(stage)
            if stage == "pm":
                pm_running.set()
                await release.wait()
            return AgentResult(agent=stage, status="completed", summary=f"{stage} done")

        monkeypatch.setattr(sdlc_runner, "resolve_project_runner", lambda *args: (StageRunner.claude, ""))
        monkeypatch.setattr(sdlc_runner, "run_cli_stage", agent)
        task = SDLCTask(base_task=TaskState(id="t1", task_id="SDLC-1", project_path=".", branch="SDLC-1",
                                          status=RunStatus.queued, step="sdlc"), title="Delivery", project_config_id="delivery")
        await manager.save_task(task)
        await manager.enqueue_task(task, project)
        async def refer():
            await manager.task_workers["SDLC-1"]
            queued = await manager.handoff("SDLC-1", order[0], order[1], "tester")
            assert queued.sdlc_status == SDLCStatus.created and calls == order[:1]
            await manager.execute_stage("SDLC-1", order[1], project)

        if order[0] != "pm":
            await refer()
        await asyncio.wait_for(pm_running.wait(), timeout=5)
        running = await manager.load_task("SDLC-1")
        assert running.current_stage == running.current_agent == "pm"
        assert running.sdlc_status == SDLCStatus.stage_running
        assert len(await manager.list_tasks(status_filter="stage:pm")) == 1
        assert not await manager.list_tasks(status_filter="stage:other")
        release.set()
        if order[0] == "pm":
            await refer()
        for _ in range(300):
            finished = await manager.load_task("SDLC-1")
            if finished.sdlc_status == SDLCStatus.pending_approval:
                break
            await asyncio.sleep(.01)
        assert finished.sdlc_status == SDLCStatus.pending_approval
        assert list(finished.agent_results) == order
        assert calls == order

    asyncio.run(scenario())


def test_report_stage_prompt_uses_pm_role_and_does_not_require_code_changes(tmp_path):
    config = AgentConfig(stage_name="Project Manager", report_only=True, system_prompt="Plan priorities")
    task = SDLCTask(base_task=TaskState(id="t1", task_id="t1", project_path=".", branch="t1", status=RunStatus.queued, step="sdlc"),
                    title="Plan work", project_config_id="p")
    prompt = sdlc_runner.build_stage_prompt("pm", task, SDLCProjectConfig(id="p", name="P"), config, tmp_path)
    assert "Project Manager" in prompt and "Plan priorities" in prompt
    assert "Do not change application source code" in prompt
    assert sdlc_runner.report_only_stage("pm", config)
    assert not sdlc_runner.report_only_stage("pm", AgentConfig(report_only=False))


def test_interrupted_custom_stage_is_recovered_instead_of_disappearing(tmp_path):
    manager = SDLCTaskManager(tmp_path / "tasks")

    async def scenario():
        task = SDLCTask(base_task=TaskState(id="t1", task_id="SDLC-1", project_path=".", branch="SDLC-1", status=RunStatus.queued, step="sdlc"),
                        title="Plan work", project_config_id="p", current_stage="pm", current_agent="pm", sdlc_status="stage_running")
        await manager.save_task(task)
        assert await manager.recover_interrupted_tasks() == ["SDLC-1"]
        assert manager.list_pending_interventions()[0].context["stage"] == "pm"

    asyncio.run(scenario())


def test_custom_role_works_in_project_builder_conversation_and_scopes(tmp_path, monkeypatch):
    from backend.app import project_builder
    from backend.app.project_conversation import ConversationService
    path = tmp_path / "stages.json"
    monkeypatch.setenv("TASKLOOM_STAGES_PATH", str(path))
    catalog = StageCatalog(path)
    role = StageDefinition(id="scrum", name="Scrum Master", description="Plan the sprint")
    catalog.create(role)
    draft = project_builder.BuildRequest(idea="Build a project tracker", stages=["scrum", "backend"])
    plan = project_builder.plan(draft)
    assert list(plan.stage_files) == ["scrum", "backend"]
    assert plan.project.agents["scrum"].report_only
    assert "Plan the sprint" in plan.project.agents["scrum"].system_prompt
    conversation = ConversationService(tmp_path / "conversations", catalog=catalog)
    session = conversation.create_conversation("We need a Scrum Master")
    conversation._update_specification(session)
    assert "scrum" in session.specification.enabled_stages
    assert "scrum" in main.accounts._known_stage_ids()
    catalog.update(role.model_copy(update={"archived": True}))
    assert "scrum" not in main.accounts._known_stage_ids()
    assert "scrum" not in conversation._get_system_prompt("en")


def test_old_database_defaults_become_optional_without_duplicate_roles(tmp_path, monkeypatch):
    from backend.app import db
    from backend.scripts.import_taskloom_data import stage_statement
    monkeypatch.setattr(db, "is_enabled", lambda: True)
    monkeypatch.setattr(db, "list_catalog_stages", lambda: [
        {"id": "analysis", "name": "Old analysis"},
        {"id": "n8n", "name": "Automation", "report_only": False},
        {"id": "scrum", "name": "Scrum", "archived": True},
    ])
    catalog = StageCatalog(tmp_path / "stages.json")
    active = catalog.active()
    assert [row["id"] for row in active].count("analysis") == 1
    assert active[-1]["id"] == "n8n" and not active[-1]["builtin"]
    assert "scrum" not in {row["id"] for row in active}
    assert "archived = EXCLUDED.archived" in stage_statement("scrum", "Scrum", "", True, False, 6, True)
