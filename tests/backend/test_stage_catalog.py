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
    assert len(catalog.list()) == 6


def test_stage_api_persists_definitions_and_rejects_path_identifiers(tmp_path, monkeypatch):
    manager = SDLCProjectManager(tmp_path / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    client = TestClient(main.app)
    assert client.post("/api/sdlc/stages", json={"id": "../pm", "name": "PM"}).status_code == 422
    response = client.post("/api/sdlc/stages", json={"id": "pm", "name": " PM ", "report_only": True})
    assert response.status_code == 201 and response.json()["name"] == "PM"
    assert client.post("/api/sdlc/stages", json={"id": "pm", "name": "PM"}).status_code == 409
    assert client.get("/api/sdlc/stages").json()[-1]["id"] == "pm"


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
        await asyncio.wait_for(pm_running.wait(), timeout=5)
        running = await manager.load_task("SDLC-1")
        assert running.current_stage == running.current_agent == "pm"
        assert running.sdlc_status == SDLCStatus.stage_running
        assert len(await manager.list_tasks(status_filter="stage:pm")) == 1
        assert not await manager.list_tasks(status_filter="stage:other")
        release.set()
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
