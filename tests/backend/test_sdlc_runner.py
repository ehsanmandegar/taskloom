import asyncio
import json
import sys
from pathlib import Path

import pytest

from backend.app import sdlc_runner, services
from backend.app.models import (
    AgentConfig, AgentResult, ProjectWorkflowConfig, RunStatus, SDLCProjectConfig, SDLCStatus,
    SDLCTask, StageRunner, TaskState,
)


def make_task(task_id: str = "sdlc-run", stage: str = "backend") -> SDLCTask:
    base = TaskState(id=task_id, task_id=task_id, project_path=".", branch=f"tasks/{task_id}", status=RunStatus.queued, step="sdlc")
    return SDLCTask(base_task=base, title="Add login", description="JWT auth", current_stage=stage, current_agent=stage, project_config_id="p")


def report(**fields) -> str:
    return "Done.\n```json\n" + json.dumps(fields) + "\n```"


@pytest.fixture
def fake_agent(monkeypatch):
    """Replace the CLI with a callable that may edit the working folder and returns a reply."""
    calls = {}

    def install(reply: str, edit=None, exit_code: int = 0):
        async def fake_run(agent_type, args, repo, state, timeout):
            calls.update(args=args, agent_type=agent_type, prompt=args[-1], repo=repo, timeout=timeout)
            if edit:
                edit(Path(repo))
            return exit_code, reply

        monkeypatch.setattr(sdlc_runner, "agent_executable", lambda agent_type: "agent.exe")
        monkeypatch.setattr(sdlc_runner, "run_agent_command", fake_run)
        monkeypatch.setattr(sdlc_runner, "agent_response", lambda agent_type, output: ("session-1", output))
        return calls

    return install


def project(tmp_path: Path, **agent_fields) -> tuple[SDLCProjectConfig, AgentConfig]:
    config = AgentConfig(project_path=str(tmp_path), **agent_fields)
    return SDLCProjectConfig(id="p", name="Shop", agents={"backend": config}), config


def test_auto_runner_uses_cli_only_when_stage_has_a_folder_and_cli(monkeypatch):
    monkeypatch.setattr(sdlc_runner.shutil, "which", lambda name: "claude.exe" if name == "claude" else None)
    assert sdlc_runner.resolve_runner(AgentConfig(project_path="E:/shop")) == StageRunner.claude
    assert sdlc_runner.resolve_runner(AgentConfig()) == StageRunner.ollama
    assert sdlc_runner.resolve_runner(AgentConfig(project_path="E:/shop", runner="ollama")) == StageRunner.ollama

    monkeypatch.setattr(sdlc_runner.shutil, "which", lambda name: None)
    assert sdlc_runner.resolve_runner(AgentConfig(project_path="E:/shop")) == StageRunner.ollama


def test_project_runner_uses_saved_stage_provider_and_model():
    project = SDLCProjectConfig.model_validate({
        "id": "p", "name": "Shop",
        "ai_settings": {
            "default_provider": "codex", "default_model": "default-model",
            "stage_providers": {"analysis": {
                "provider": "codex", "model": "analysis-model", "inherit_from_project": False,
            }},
        },
    })
    assert sdlc_runner.resolve_project_runner(AgentConfig(), project, "analysis") == (
        StageRunner.codex, "analysis-model")
    assert sdlc_runner.resolve_project_runner(AgentConfig(), project, "frontend") == (
        StageRunner.codex, "default-model")
    assert sdlc_runner.resolve_project_runner(
        AgentConfig(provider_override="claude", model_override="custom-model"), project, "analysis"
    ) == (StageRunner.claude, "custom-model")
    assert sdlc_runner.resolve_project_runner(AgentConfig(runner=StageRunner.claude), project, "analysis") == (
        StageRunner.claude, None)


def test_cli_stage_records_real_file_changes_and_builds_full_prompt(tmp_path, fake_agent):
    (tmp_path / "old.py").write_text("x = 1", encoding="utf-8")
    calls = fake_agent(
        report(status="completed", summary="Added login API", issues=["no rate limit"], recommendations={"security": ["add MFA"]}),
        edit=lambda repo: (repo / "auth.py").write_text("def login(): ...", encoding="utf-8"),
    )
    proj, config = project(
        tmp_path, system_prompt="Use FastAPI.", knowledge_path=str(tmp_path / "docs"), cli_timeout_seconds=77,
        test_instructions={"command": f'"{sys.executable}" -c "pass"'},
    )
    task = make_task()
    task.agent_results["analysis"] = AgentResult(
        agent="analysis", status="completed", summary="Needs JWT login",
        tests={"executed": True, "passed": False, "results": []},
    )

    result = asyncio.run(sdlc_runner.run_cli_stage("backend", task, proj, config, StageRunner.claude))

    assert result.status == "completed"
    assert result.summary == "Added login API"
    assert [(c.file, c.kind) for c in result.changes] == [("auth.py", "created")]
    assert result.issues == ["no rate limit"]
    assert result.recommendations == {"security": ["add MFA"]}
    assert result.tests.executed and result.tests.passed
    assert task.base_task.codex_thread_id == "session-1"
    assert calls["repo"] == tmp_path.resolve() and calls["timeout"] == 77
    for expected in ("Use FastAPI.", "Add login", "JWT auth", str(tmp_path / "docs"), "Needs JWT login",
                     "tests: FAILED", "Taskloom itself runs", "Do not commit"):
        assert expected in calls["prompt"]


def test_code_stage_without_report_or_changes_is_flagged(tmp_path, fake_agent):
    fake_agent("I looked around.")
    proj, config = project(tmp_path)

    result = asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))

    assert result.status == "completed"
    assert result.summary == "I looked around."
    assert any("JSON report" in issue for issue in result.issues)
    assert any("without changing any file" in issue for issue in result.issues)


def test_failing_stage_tests_send_the_stage_back_to_itself(tmp_path, fake_agent):
    fake_agent(report(status="completed", summary="ok"), edit=lambda repo: (repo / "a.py").write_text("1", encoding="utf-8"))
    proj, config = project(tmp_path, test_instructions={"command": f'"{sys.executable}" -c "import sys; sys.exit(3)"'})

    result = asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))

    assert result.status == "needs_revision"
    assert result.tests.executed and not result.tests.passed
    assert result.tests.results[0]["exit_code"] == 3
    assert result.revision_request.target_agent == "backend"
    assert "exited with code 3" in result.revision_request.reason


def test_agent_can_ask_a_human_or_request_a_revision(tmp_path, fake_agent):
    proj, config = project(tmp_path)

    fake_agent(report(status="needs_human", summary="Unclear", question_for_human="Which payment gateway?"))
    asked = asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))
    assert asked.status == "needs_human"
    assert asked.human_intervention.description == "Which payment gateway?"

    fake_agent(report(status="needs_revision", summary="Spec missing", revision_target="analysis", revision_reason="No data model"))
    revised = asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))
    assert revised.revision_request.target_agent == "analysis"
    assert revised.revision_request.reason == "No data model"


def test_cli_exit_code_fails_the_stage(tmp_path, fake_agent):
    fake_agent('{"type":"error","message":"not logged in"}', exit_code=1)
    proj, config = project(tmp_path)

    result = asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))

    assert result.status == "failed"
    assert "exited with code 1" in result.summary


def test_missing_project_folder_is_an_error(tmp_path, fake_agent):
    fake_agent("unused")
    proj, config = project(tmp_path / "missing")

    with pytest.raises(RuntimeError, match="does not exist"):
        asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), proj, config, StageRunner.claude))


def test_manager_routes_needs_human_to_the_inbox(tmp_path, monkeypatch, fake_agent):
    monkeypatch.chdir(tmp_path)
    workdir = tmp_path / "shop"
    workdir.mkdir()
    fake_agent(report(status="needs_human", summary="?", question_for_human="Which currency?"))
    monkeypatch.setattr(sdlc_runner.shutil, "which", lambda name: "claude.exe" if name == "claude" else None)
    manager = services.SDLCTaskManager(data_dir=tmp_path / "tasks")
    proj = SDLCProjectConfig(id="p", name="Shop", agents={"backend": AgentConfig(project_path=str(workdir), runner="claude")})
    asyncio.run(manager.save_task(make_task()))

    asyncio.run(manager._run_agent_async("sdlc-run", "backend", proj))

    task = asyncio.run(manager.load_task("sdlc-run"))
    assert task.sdlc_status == SDLCStatus.human_review
    assert task.human_interventions[0].description == "Which currency?"
    pending = manager.list_pending_interventions()
    assert [(item.description, item.context["kind"]) for item in pending] == [("Which currency?", "agent_question")]


def test_manager_marks_failed_stage_with_reason(tmp_path, monkeypatch, fake_agent):
    workdir = tmp_path / "shop"
    workdir.mkdir()
    fake_agent(report(status="blocked", summary="Cannot reach DB", issues=["DB down"]))
    manager = services.SDLCTaskManager(data_dir=tmp_path / "tasks")
    proj = SDLCProjectConfig(
        id="p", name="Shop", workflow=ProjectWorkflowConfig(stages=["backend"]),
        agents={"backend": AgentConfig(project_path=str(workdir), runner="claude")},
    )
    asyncio.run(manager.save_task(make_task()))

    asyncio.run(manager._run_agent_async("sdlc-run", "backend", proj))

    task = asyncio.run(manager.load_task("sdlc-run"))
    assert task.sdlc_status == SDLCStatus.failed
    assert task.transition_reason == "backend blocked: DB down"


def test_ollama_file_claims_are_proposals_not_changes(monkeypatch):
    runner = services.OllamaAgentRunner()
    monkeypatch.setattr(runner, "_chat", lambda system, user, timeout=240: json.dumps(
        {"summary": "plan", "changes": [{"file": "api.py", "description": "add route"}], "issues": []}
    ))

    result = runner.run_agent("backend", make_task(), SDLCProjectConfig(id="p", name="p"), {})

    assert result.changes == []
    assert result.recommendations["proposed_changes"] == ["api.py: add route"]


def test_codex_profile_survives_reload_and_distinguishes_same_model(tmp_path, monkeypatch, fake_agent):
    from backend.app import execution_combos
    from backend.app.models import ProjectAISettings, StageProviderConfig

    cfg, agent = project(tmp_path)
    async def isolated_workdir(task, workdir, *args, **kwargs):
        return workdir

    monkeypatch.setattr(sdlc_runner, "task_workdir", isolated_workdir)
    cfg.agents["analysis"] = agent
    cfg.ai_settings = ProjectAISettings(
        default_provider="codex", default_model="developer-model", codex_profile="aifa", reasoning_effort="high",
        stage_providers={"backend": StageProviderConfig(provider="codex", model="developer-model",
                                                        codex_profile="aifa-junior", reasoning_effort="medium", inherit_from_project=False)},
    )
    cfg = SDLCProjectConfig.model_validate_json(cfg.model_dump_json())
    monkeypatch.setattr(execution_combos, "codex_profile_entries", lambda: [
        {"profile": name, "model": "developer-model", "model_provider": "company"}
        for name in ("aifa", "aifa-junior")
    ])
    calls = fake_agent(report(status="completed", summary="OK"))
    for stage, expected in (("analysis", "aifa"), ("backend", "aifa-junior")):
        runner, model = sdlc_runner.resolve_project_runner(agent, cfg, stage)
        asyncio.run(sdlc_runner.run_cli_stage(stage, make_task(stage=stage), cfg, agent, runner, model_name=model))
        args = calls["args"]
        assert args[args.index("-p") + 1] == expected
        assert args[args.index("--model") + 1] == "developer-model"

        effort = "high" if stage == "analysis" else "medium"
        assert args[args.index("-c") + 1] == f'model_reasoning_effort="{effort}"'


def test_aifa_telegram_variant_uses_existing_profile_until_installed(tmp_path, monkeypatch, fake_agent):
    from backend.app.codex_runtime_adapter import CodexRuntimeAdapter
    from backend.app.execution_combos import codex_profile_entries
    from backend.app.models import ProjectAISettings
    from backend.app.runtime_adapter import ExecutionConfig

    home = tmp_path / "codex"
    home.mkdir()
    monkeypatch.setenv("CODEX_HOME", str(home))
    model = "AIFA-asr-telegram"
    name = "aifa-asr-telegram"
    base = home / "aifa.config.toml"
    settings = 'model = "developer-model"\nmodel_provider = "company"\nmodel_reasoning_effort = "high"\n'
    base.write_text(settings.replace("company", "other"))
    assert [row["profile"] for row in codex_profile_entries()] == ["aifa"]
    base.write_text(settings)
    cfg, agent = project(tmp_path)
    cfg.ai_settings = ProjectAISettings(default_provider="codex", default_model=model, codex_profile=name)
    calls = fake_agent(report(status="completed", summary="OK"))

    async def isolated_workdir(task, workdir, *args, **kwargs):
        return workdir

    monkeypatch.setattr(sdlc_runner, "task_workdir", isolated_workdir)
    for expected in ("aifa", name):
        if expected == name:
            (home / f"{name}.config.toml").write_text(settings.replace("developer-model", model))
        assert [p["profile"] for p in codex_profile_entries() if p["model"] == model] == [name]
        runner, selected = sdlc_runner.resolve_project_runner(agent, cfg, "backend")
        asyncio.run(sdlc_runner.run_cli_stage("backend", make_task(), cfg, agent, runner, model_name=selected))
        args = calls["args"]
        assert args[args.index("-p") + 1] == expected
        assert args[args.index("--model") + 1] == model

        config = ExecutionConfig(workdir=tmp_path, prompt="test", provider="company", model=model, tools=[])
        args = CodexRuntimeAdapter()._build_command(config)
        assert args[args.index("-p") + 1] == expected
        if expected == "aifa":
            assert args[args.index("-m") + 1] == model


def test_task_model_override_retries_and_reset(tmp_path, monkeypatch):
    from backend.app.models import ProjectAISettings, StageProviderConfig

    manager = services.SDLCTaskManager(data_dir=tmp_path / "tasks")
    cfg, agent = project(tmp_path)
    cfg.workflow.stages = ["backend"]
    cfg.ai_settings = ProjectAISettings(default_provider="codex", default_model="sol", reasoning_effort="medium")
    custom = StageProviderConfig(provider="codex", model="developer-model", codex_profile="aifa",
                                 reasoning_effort="high", inherit_from_project=False)
    calls = []

    async def fake_run(stage, task, project, config, runner, *args):
        calls.append((args[-1], project.ai_settings.profile_for_stage(stage, config),
                      project.ai_settings.effort_for_stage(stage, config)))
        return AgentResult(agent=stage, status="blocked", summary="retry")

    monkeypatch.setattr(sdlc_runner, "run_cli_stage", fake_run)

    async def exercise():
        await manager.save_task(make_task())
        for choice in [custom, None, StageProviderConfig(inherit_from_project=True)]:
            await manager.execute_stage("sdlc-run", "backend", cfg, model_override=choice)
            await manager.task_workers["sdlc-run"]
        assert not (await manager.load_task("sdlc-run")).stage_model_overrides

    asyncio.run(exercise())
    assert calls == [("developer-model", "aifa", "high")] * 2 + [("sol", "", "medium")]
    assert agent.model_override is None and not cfg.ai_settings.stage_providers

def test_start_checks_model_and_effort_before_launch(tmp_path, monkeypatch):
    from backend.app import main
    from backend.app.providers import CodexModelInfo, provider_registry
    from fastapi.testclient import TestClient

    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    manager = services.SDLCTaskManager(data_dir=tmp_path / "tasks")
    cfg, _ = project(tmp_path)
    cfg.workflow.stages = ["backend"]
    monkeypatch.setattr(main, "sdlc_task_manager", manager)
    monkeypatch.setattr(manager, "load_project", lambda _: cfg)
    asyncio.run(manager.save_task(make_task()))

    async def catalog(provider):
        assert provider == "codex"
        return [CodexModelInfo(name="sol", reasoning_efforts=("medium",))]

    async def no_external_run(*args):
        pass

    monkeypatch.setattr(provider_registry, "get_provider_models", catalog)
    monkeypatch.setattr(manager, "_run_agent_async", no_external_run)
    client = TestClient(main.app)
    url = "/api/sdlc/tasks/sdlc-run/transition"
    choice = dict(provider="codex", model="sol", reasoning_effort="high", inherit_from_project=False)
    body = dict(task_id="sdlc-run", stage="backend", force=True, model_override=choice)
    assert client.post(url, json=body).status_code == 422
    choice["reasoning_effort"] = "medium"
    choice["codex_profile"] = "unlisted"
    assert client.post(url, json=body).status_code == 422
    choice["codex_profile"] = ""
    response = client.post(url, json=body)
    assert response.status_code == 200, response.text
    assert response.json()["stage_model_overrides"] == {"backend": choice}
