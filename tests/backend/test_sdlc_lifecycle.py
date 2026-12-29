"""Human gates, human answers, and the revision loop of SDLCTaskManager."""

import asyncio

import pytest

from backend.app import services
from backend.app.models import (
    AgentConfig, AgentResult, ProjectWorkflowConfig, RevisionRequest, RunStatus, SDLCProjectConfig,
    SDLCStatus, SDLCTask, TaskState,
)
from backend.app.sdlc_runner import build_stage_prompt, stage_feedback


def make_task(stage: str = "analysis") -> SDLCTask:
    base = TaskState(id="t1", task_id="t1", project_path=".", branch="tasks/t1", status=RunStatus.queued, step="sdlc")
    return SDLCTask(base_task=base, title="Shop", current_stage=stage, current_agent=stage, project_config_id="p")


@pytest.fixture
def setup(tmp_path, monkeypatch):
    """A manager whose stage launches are recorded instead of running agents."""
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    manager = services.SDLCTaskManager(data_dir=tmp_path / "tasks")
    project = SDLCProjectConfig(
        id="p", name="Shop",
        workflow=ProjectWorkflowConfig(
            stages=["analysis", "backend", "qa"], require_analysis_approval=True, max_revision_attempts=2,
        ),
        agents={"n8n": AgentConfig(enabled=False)},
    )
    services.SDLCProjectManager(tmp_path / "projects").save_project(project)
    launched = []

    async def fake_execute(task_id, stage, project=None):
        task = await manager.load_task(task_id)
        task.current_stage = stage
        task.stage_review = None
        task.sdlc_status = manager.STAGE_STATUS.get(stage, SDLCStatus.stage_running)
        await manager.save_task(task)
        launched.append(stage)

    monkeypatch.setattr(manager, "execute_stage", fake_execute)
    return manager, project, launched


def run(coro):
    return asyncio.run(coro)


def finish_analysis(manager, project):
    task = make_task("analysis")
    task.agent_results["analysis"] = AgentResult(agent="analysis", status="completed", summary="Needs a cart API")
    run(manager.save_task(task))
    run(manager._advance_or_complete(task, project))
    return run(manager.load_task("t1"))


def test_analysis_gate_asks_a_human_and_approval_waits_for_manual_handoff(setup):
    manager, project, launched = setup

    task = finish_analysis(manager, project)

    assert task.sdlc_status == SDLCStatus.human_review
    [question] = manager.list_pending_interventions()
    assert question.context["kind"] == "analysis_approval"
    assert "Needs a cart API" in question.description
    assert launched == []

    assert run(manager.submit_human_response(question.id, "approve"))

    assert not launched
    assert run(manager.load_task("t1")).sdlc_status == SDLCStatus.stage_completed
    for target in ("analysis", "n8n", "unknown"):
        with pytest.raises(ValueError):
            run(manager.handoff("t1", "analysis", target, "analyst"))
    task = run(manager.handoff("t1", "analysis", "qa", "analyst"))
    assert task.current_stage == "qa" and task.sdlc_status == SDLCStatus.created
    assert not launched
    with pytest.raises(ValueError):
        run(manager.handoff("t1", "analysis", "backend", "analyst"))
    run(manager._advance_or_complete(task, project))
    task = run(manager.handoff("t1", "qa", "backend", "tester"))
    assert task.completed_stages == ["analysis", "qa"]
    assert not launched
    assert manager.list_pending_interventions() == []
    task = run(manager.load_task("t1"))
    assert task.human_interventions[0].response == "approve"


def test_project_role_queues_and_stage_review_decisions(setup, monkeypatch):
    from fastapi.testclient import TestClient

    from backend.app import main
    from backend.app.stage_catalog import StageCatalog, StageDefinition

    manager, project, launched = setup
    projects = services.SDLCProjectManager(manager.data_dir.parent / "projects")
    StageCatalog(manager.data_dir.parent / "stages.json").create(StageDefinition(id="pm", name="PM"))
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    monkeypatch.setattr(main, "sdlc_task_manager", manager)
    manager.assigned_final_approver = main.approve_assigned_final_review
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin")
    client = TestClient(main.app)

    def create_member(name):
        response = client.post("/api/sdlc/review-members", json={"name": name},
                               headers={"X-Taskloom-Admin-Token": "test-admin"})
        assert response.status_code == 201
        member = response.json()
        return member["id"], {"X-Taskloom-Reviewer-Token": member["token"]}

    ehsan, ehsan_headers = create_member("Ehsan")
    pm, pm_headers = create_member("PM reviewer")
    assert "token" not in client.get("/api/sdlc/review-members").json()[0]

    dws = project.model_copy(deep=True)
    dws.agents["n8n"].enabled = True
    dws.workflow.stages = ["n8n", "pm"]
    # Existing custom workflows remain editable, but cannot be added to new projects.
    projects.save_project(dws)
    dws.workflow.stage_review_roles = {"n8n": "backend", "pm": "pm"}
    dws.workflow.review_role_members = {"backend": ehsan, "pm": pm}
    dws.workflow.require_final_human_approval = True
    response = client.put("/api/sdlc/projects/p", json=dws.model_dump(mode="json"),
                          headers={"X-Taskloom-Admin-Token": "test-admin"})
    assert response.status_code == 200, response.text

    crm = SDLCProjectConfig(id="crm", name="CRM", workflow=ProjectWorkflowConfig(
        stages=["analysis", "qa"], stage_review_roles={"analysis": "analysis", "qa": "qa"},
        review_role_members={"analysis": ehsan, "qa": ehsan},
    ))
    projects.save_project(crm)

    def finish(stage, config, task_id="t1"):
        task = run(manager.load_task(task_id)) or make_task(stage)
        task.base_task.id = task_id
        task.base_task.task_id = task_id
        task.project_config_id = config.id
        result = AgentResult(agent=stage, status="completed", summary=f"{stage} report")
        run(manager._route_result(task, stage, result, config))
        return run(manager.load_task(task_id)).stage_review

    n8n_review = finish("n8n", dws)
    finish("analysis", crm, "t2")
    finish("qa", crm, "t3")
    assert launched == []
    assert client.get("/api/sdlc/reviews").status_code == 401
    queue = client.get("/api/sdlc/reviews", headers=ehsan_headers).json()["tasks"]
    assert {(item["project_id"], item["review"]["stage"], item["review"]["role"]) for item in queue} == {
        ("p", "n8n", "backend"), ("crm", "analysis", "analysis"), ("crm", "qa", "qa"),
    }

    url = f"/api/sdlc/tasks/t1/reviews/{n8n_review.id}"
    assert client.post(url, headers=pm_headers, json={"decision": "approve"}).status_code == 403
    transition = {"task_id": "t1", "stage": "pm", "force": True}
    assert client.post("/api/sdlc/tasks/t1/transition", json=transition).status_code == 409
    response = client.post(url, headers=ehsan_headers, json={"decision": "revise", "feedback": "Fix the event mapping"})
    assert response.status_code == 200, response.text
    assert launched == ["n8n"]
    assert "Fix the event mapping" in "\n".join(stage_feedback(run(manager.load_task("t1")), "n8n"))
    assert client.post(url, headers=ehsan_headers, json={"decision": "approve"}).status_code == 409

    updated = finish("n8n", dws)
    assert updated.id != n8n_review.id
    response = client.post(f"/api/sdlc/tasks/t1/reviews/{updated.id}", headers=ehsan_headers, json={"decision": "approve"})
    assert response.status_code == 200, response.text
    assert launched == ["n8n"]
    transition["force"] = False
    response = client.post("/api/sdlc/tasks/t1/transition", json=transition)
    assert response.status_code == 200, response.text
    assert response.json()["sdlc_status"] == "created"
    assert launched == ["n8n"]
    transition["force"] = True
    assert client.post("/api/sdlc/tasks/t1/transition", json=transition).status_code == 200
    assert launched == ["n8n", "pm"]
    final = finish("pm", dws)
    assert final.final
    assert client.post("/api/sdlc/tasks/t1/approve",
                       headers={"X-Taskloom-Admin-Token": "test-admin"}).status_code == 409
    integration_attempts = []

    async def integrate(task, config):
        assert task.stage_review.id == final.id
        assert config.id == dws.id
        integration_attempts.append(task.base_task.task_id)
        return ["resolve conflict"] if len(integration_attempts) == 1 else []

    monkeypatch.setattr(main, "integrate_sdlc_task", integrate)
    final_url = f"/api/sdlc/tasks/t1/reviews/{final.id}"
    response = client.post(final_url, headers=pm_headers, json={"decision": "approve"})
    assert response.status_code == 200, response.text
    assert response.json()["stage_review"]["decision"] == "pending"
    assert "resolve conflict" in response.json()["transition_reason"]
    response = client.post(final_url, headers=pm_headers, json={"decision": "approve"})
    assert response.status_code == 200, response.text
    assert response.json()["sdlc_status"] == "done"
    assert response.json()["stage_review"] is None
    assert integration_attempts == ["t1", "t1"]


def test_member_answers_stage_review_only_within_project_and_stage_scope(setup, tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from backend.app import accounts, main, services

    manager, project, launched = setup
    projects = services.SDLCProjectManager(manager.data_dir.parent / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    monkeypatch.setattr(main, "sdlc_task_manager", manager)
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    monkeypatch.setenv("TASKLOOM_REVIEW_MEMBERS_PATH", str(tmp_path / "review-members.json"))
    monkeypatch.setenv("TASKLOOM_PROJECTS_PATH", str(tmp_path / "projects"))
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_USERNAME", "root")
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_PASSWORD", "rootpass123")
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin")
    client = TestClient(main.app)

    legacy = client.post(
        "/api/sdlc/review-members",
        headers={"X-Taskloom-Admin-Token": "test-admin"},
        json={"name": "Legacy reviewer"},
    )
    assert legacy.status_code == 201, legacy.text
    legacy_id = legacy.json()["id"]
    reviewed_project = project.model_copy(deep=True)
    reviewed_project.workflow.stages = ["backend"]
    reviewed_project.workflow.stage_review_roles = {"backend": "backend"}
    reviewed_project.workflow.review_role_members = {"backend": legacy_id}
    reviewed_project.workflow.require_final_human_approval = False
    projects.save_project(reviewed_project)

    task = make_task("backend")
    task.base_task.id = "t1"
    task.base_task.task_id = "t1"
    task.project_config_id = "p"
    result = AgentResult(agent="backend", status="completed", summary="API ready")
    run(manager.save_task(task))
    run(manager._route_result(task, "backend", result, reviewed_project))
    pending = run(manager.load_task("t1"))
    assert pending.stage_review and pending.stage_review.decision == "pending"
    assert pending.stage_review.member_id == legacy_id
    review_id = pending.stage_review.id

    root = client.post("/api/auth/login", json={"username": "root", "password": "rootpass123"}).json()
    root_headers = {"Authorization": f"Bearer {root['token']}"}
    team = client.post(
        "/api/admin/teams", headers=root_headers,
        json={"name": "Delivery", "slug": "delivery", "owner_username": "lead", "owner_password": "leadpass123"},
    ).json()
    lead = client.post("/api/auth/login", json={"username": "lead", "password": "leadpass123"}).json()
    lead_headers = {"Authorization": f"Bearer {lead['token']}"}
    assert client.post(
        f"/api/team/{team['id']}/projects", headers=lead_headers, json={"project_id": "p"}
    ).status_code == 201
    role = client.post(
        f"/api/team/{team['id']}/roles", headers=lead_headers,
        json={"name": "backend_reviewer", "description": "Backend stage reviews"},
    ).json()
    assert client.put(
        f"/api/team/{team['id']}/roles/{role['id']}/permissions", headers=lead_headers,
        json={"permissions": ["sdlc.view", "human_review.respond"]},
    ).status_code == 200
    allowed_user = client.post(
        f"/api/team/{team['id']}/members", headers=lead_headers,
        json={"username": "backendreviewer", "password": "reviewpass123", "grant_default_role": False},
    ).json()
    assert client.post(
        f"/api/team/{team['id']}/assignments", headers=lead_headers,
        json={"user_id": allowed_user["id"], "role_id": role["id"], "project_id": "p", "stage_id": "backend"},
    ).status_code == 201
    denied_user = client.post(
        f"/api/team/{team['id']}/members", headers=lead_headers,
        json={"username": "qareviewer", "password": "reviewpass123", "grant_default_role": False},
    ).json()
    assert client.post(
        f"/api/team/{team['id']}/assignments", headers=lead_headers,
        json={"user_id": denied_user["id"], "role_id": role["id"], "project_id": "p", "stage_id": "qa"},
    ).status_code == 201

    allowed = client.post("/api/auth/login", json={"username": "backendreviewer", "password": "reviewpass123"}).json()
    allowed_headers = {"Authorization": f"Bearer {allowed['token']}"}
    session = client.get("/api/auth/me", headers=allowed_headers).json()
    assert any(row["project_id"] == "p" and row["stage_id"] == "backend" for row in session["access"])
    assert session["team_admin_projects"] == []
    queue = client.get("/api/sdlc/reviews", headers=allowed_headers)
    assert queue.status_code == 200, queue.text
    assert [row["id"] for row in queue.json()["tasks"]] == ["t1"]

    denied = client.post("/api/auth/login", json={"username": "qareviewer", "password": "reviewpass123"}).json()
    denied_headers = {"Authorization": f"Bearer {denied['token']}"}
    denied_queue = client.get("/api/sdlc/reviews", headers=denied_headers)
    assert denied_queue.status_code == 200, denied_queue.text
    assert denied_queue.json()["tasks"] == []
    forbidden = client.post(
        f"/api/sdlc/tasks/t1/reviews/{review_id}", headers=denied_headers, json={"decision": "approve"},
    )
    assert forbidden.status_code == 403

    assert accounts.has_permission(allowed["user"], "human_review.respond", project_id="p", stage_id="backend")
    response = client.post(
        f"/api/sdlc/tasks/t1/reviews/{review_id}", headers=allowed_headers, json={"decision": "approve"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["sdlc_status"] == "done"
    assert response.json()["stage_review"] is None
    assert launched == []


def test_explicit_stage_owner_is_the_only_one_who_can_answer_the_analysis_gate(setup, tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from backend.app import accounts, main, services

    manager, project, launched = setup
    projects = services.SDLCProjectManager(manager.data_dir.parent / "projects")
    monkeypatch.setattr(main, "sdlc_project_manager", projects)
    monkeypatch.setattr(main, "sdlc_task_manager", manager)
    monkeypatch.setenv("TASKLOOM_AUTH_PATH", str(tmp_path / "auth.json"))
    monkeypatch.setenv("TASKLOOM_REVIEW_MEMBERS_PATH", str(tmp_path / "review-members.json"))
    monkeypatch.setenv("TASKLOOM_PROJECTS_PATH", str(tmp_path / "projects"))
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_USERNAME", "root")
    monkeypatch.setenv("TASKLOOM_SUPERADMIN_PASSWORD", "rootpass123")
    monkeypatch.setenv("TASKLOOM_ADMIN_TOKEN", "test-admin")
    client = TestClient(main.app)

    task = finish_analysis(manager, project)
    assert task.sdlc_status == SDLCStatus.human_review
    [intervention] = manager.list_pending_interventions()

    def login(username: str, password: str):
        response = client.post("/api/auth/login", json={"username": username, "password": password})
        assert response.status_code == 200, response.text
        session = response.json()
        return {"Authorization": f"Bearer {session['token']}"}, session

    root_headers, root = login("root", "rootpass123")
    team = client.post(
        "/api/admin/teams", headers=root_headers,
        json={"name": "Delivery", "slug": "delivery", "owner_username": "lead", "owner_password": "leadpass123"},
    ).json()
    lead_headers, lead = login("lead", "leadpass123")
    assert client.post(
        f"/api/team/{team['id']}/projects", headers=lead_headers, json={"project_id": "p"}
    ).status_code == 201
    role = client.post(
        f"/api/team/{team['id']}/roles", headers=lead_headers,
        json={"name": "stage_owner", "description": "Owns one stage"},
    ).json()
    assert client.put(
        f"/api/team/{team['id']}/roles/{role['id']}/permissions", headers=lead_headers,
        json={"permissions": ["sdlc.view", "human_intervention.respond", "sdlc.transition_tasks"]},
    ).status_code == 200

    def member_with_stage(username: str, stage: str):
        created = client.post(
            f"/api/team/{team['id']}/members", headers=lead_headers,
            json={"username": username, "password": "memberpass123", "grant_default_role": False},
        )
        assert created.status_code == 201, created.text
        assert client.post(
            f"/api/team/{team['id']}/assignments", headers=lead_headers,
            json={"user_id": created.json()["id"], "role_id": role["id"], "project_id": "p", "stage_id": stage},
        ).status_code == 201
        return login(username, "memberpass123")

    analysis_headers, analysis_owner = member_with_stage("analyst", "analysis")
    other_headers, _ = member_with_stage("backenddev", "backend")

    assert accounts.can_act_on_stage(
        analysis_owner["user"], "human_intervention.respond", project_id="p", stage_id="analysis"
    )
    assert not accounts.can_act_on_stage(
        analysis_owner["user"], "human_intervention.respond", project_id="p", stage_id="backend"
    )
    assert not accounts.can_act_on_stage(lead["user"], "human_intervention.respond", project_id="p", stage_id="analysis")
    assert not accounts.can_act_on_stage(root["user"], "human_intervention.respond", project_id="p", stage_id="analysis")
    assert not accounts.can_act_on_stage(lead["user"], "human_intervention.respond", project_id="p", stage_id="backend")
    assert not accounts.can_act_on_stage(root["user"], "human_intervention.respond", project_id="p", stage_id="backend")
    # A stage nobody owns explicitly keeps the normal permission rules.
    assert accounts.can_act_on_stage(lead["user"], "human_intervention.respond", project_id="p", stage_id="frontend")
    assert accounts.can_act_on_stage(root["user"], "human_intervention.respond", project_id="p", stage_id="frontend")

    listed = client.get("/api/sdlc/stage-owners", headers=lead_headers)
    assert listed.status_code == 200, listed.text
    owners = {(row["stage_id"], row["username"]) for row in listed.json()}
    assert ("analysis", "analyst") in owners and ("backend", "backenddev") in owners

    for headers in (lead_headers, root_headers, other_headers):
        inbox = client.get("/api/sdlc/human-inbox/pending", headers=headers)
        assert inbox.status_code == 200, inbox.text
        assert inbox.json() == []
        denied = client.post(
            f"/api/sdlc/human-intervention/{intervention.id}/respond", headers=headers,
            json={"intervention_id": intervention.id, "response": "approve"},
        )
        assert denied.status_code == 403

    inbox = client.get("/api/sdlc/human-inbox/pending", headers=analysis_headers)
    assert inbox.status_code == 200, inbox.text
    assert [item["id"] for item in inbox.json()] == [intervention.id]
    answered = client.post(
        f"/api/sdlc/human-intervention/{intervention.id}/respond", headers=analysis_headers,
        json={"intervention_id": intervention.id, "response": "approve"},
    )
    assert answered.status_code == 200, answered.text
    assert run(manager.load_task("t1")).sdlc_status == SDLCStatus.stage_completed

    transition = {"task_id": "t1", "stage": "backend", "force": False}
    for headers in (lead_headers, root_headers, other_headers):
        denied = client.post("/api/sdlc/tasks/t1/transition", headers=headers, json=transition)
        assert denied.status_code == 403
    allowed = client.post("/api/sdlc/tasks/t1/transition", headers=analysis_headers, json=transition)
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["current_stage"] == "backend"


def test_analysis_feedback_reruns_analysis_with_the_feedback_in_its_prompt(setup):
    manager, project, launched = setup
    finish_analysis(manager, project)
    [question] = manager.list_pending_interventions()

    run(manager.submit_human_response(question.id, "Also cover discount codes"))

    assert launched == ["analysis"]
    task = run(manager.load_task("t1"))
    feedback = "\n".join(stage_feedback(task, "analysis"))
    assert "Also cover discount codes" in feedback
    assert "Also cover discount codes" in build_stage_prompt("analysis", task, project, AgentConfig(), "/work")


def test_human_answer_remains_recorded_when_stage_restart_fails(setup, monkeypatch):
    manager, project, _ = setup
    finish_analysis(manager, project)
    [question] = manager.list_pending_interventions()

    async def fail_restart(*_args, **_kwargs):
        raise RuntimeError("worker unavailable")

    monkeypatch.setattr(manager, "execute_stage", fail_restart)
    assert run(manager.submit_human_response(question.id, "Please revise the analysis"))

    task = run(manager.load_task("t1"))
    assert task.sdlc_status == SDLCStatus.failed
    assert "Human response recorded" in task.transition_reason
    assert task.human_interventions[0].response == "Please revise the analysis"
    assert manager.list_pending_interventions() == []


def test_stop_answer_fails_the_task(setup):
    manager, project, launched = setup
    finish_analysis(manager, project)
    [question] = manager.list_pending_interventions()

    run(manager.submit_human_response(question.id, "stop"))

    task = run(manager.load_task("t1"))
    assert task.sdlc_status == SDLCStatus.failed
    assert launched == []


def test_answer_to_an_agent_question_reruns_that_stage(setup):
    manager, project, launched = setup
    task = make_task("backend")
    run(manager.save_task(task))
    intervention_id = run(manager._ask_human(task, "backend", "agent_question", "backend needs a decision", "Which DB?", ["stop"]))

    run(manager.submit_human_response(intervention_id, "PostgreSQL"))

    assert launched == ["backend"]
    task = run(manager.load_task("t1"))
    assert "Answer: PostgreSQL" in "\n".join(stage_feedback(task, "backend"))


def test_unknown_or_answered_interventions_are_rejected(setup):
    manager, _, _ = setup
    assert run(manager.submit_human_response("INT-NOPE", "approve")) is False


def test_revision_goes_back_to_target_stage_until_the_limit(setup):
    manager, project, launched = setup
    task = make_task("qa")
    run(manager.save_task(task))
    request = lambda: RevisionRequest(requesting_agent="qa", target_agent="backend", reason="Cart total wrong", description="")

    run(manager._request_revision(task, "qa", request(), project))
    task = run(manager.load_task("t1"))
    assert not launched and task.current_stage == "backend" and task.sdlc_status == SDLCStatus.created
    assert task.revision_count == 1
    assert "Cart total wrong" in "\n".join(stage_feedback(task, "backend"))

    run(manager._request_revision(task, "qa", request(), project))
    task = run(manager.load_task("t1"))
    assert not launched and task.revision_count == 2

    run(manager._request_revision(task, "qa", request(), project))
    task = run(manager.load_task("t1"))
    assert not launched
    assert task.sdlc_status == SDLCStatus.human_review
    [question] = manager.list_pending_interventions()
    assert question.context["kind"] == "revision_limit"

    run(manager.submit_human_response(question.id, "Use Decimal for money"))
    assert launched[-1] == "qa"


def test_revision_of_a_disabled_stage_asks_a_human(setup):
    manager, project, launched = setup
    task = make_task("qa")
    run(manager.save_task(task))

    run(manager._request_revision(task, "qa", RevisionRequest(requesting_agent="qa", target_agent="n8n", reason="x", description=""), project))

    assert launched == []
    assert manager.list_pending_interventions()[0].context["kind"] == "revision_limit"


@pytest.mark.parametrize("final_approval, expected", [(True, SDLCStatus.pending_approval), (False, SDLCStatus.done)])
def test_final_approval_setting_is_respected(setup, final_approval, expected):
    manager, project, _ = setup
    project.workflow.require_final_human_approval = final_approval
    task = make_task("qa")
    task.completed_stages = ["analysis", "backend"]
    run(manager.save_task(task))

    run(manager._advance_or_complete(task, project))

    assert run(manager.load_task("t1")).sdlc_status == expected


def test_running_agent_output_is_visible_on_loaded_task(setup):
    manager, _, _ = setup
    run(manager.save_task(make_task("backend")))
    live = make_task("backend").base_task
    live.live_output = "Editing cart.py"
    manager.live_states["t1"] = live

    task = manager.with_live_output(run(manager.load_task("t1")))

    assert task.base_task.live_output == "Editing cart.py"


def test_invalid_split_report_cannot_start_development(setup):
    manager, project, launched = setup
    task = make_task()
    task.split_task = True
    run(manager.save_task(task))
    result = AgentResult(agent="analysis", status="completed", raw_output='{"parts":[{"title":"  "}]}')
    run(manager._route_result(task, "analysis", result, project))
    saved = run(manager.load_task("t1"))
    assert saved.sdlc_status == SDLCStatus.failed
    assert not saved.parts and not launched


def test_split_final_gate_waits_for_all_pushes(setup, monkeypatch):
    from backend.app import sdlc_git
    from backend.app.models import TaskPart

    manager, project, launched = setup
    project.workflow.require_final_human_approval = True
    task = make_task("qa")
    task.completed_stages = ["analysis", "backend"]
    task.split_task = True
    task.parts = [TaskPart(title=name, description="design") for name in ("button", "header")]
    task.agent_results["analysis"] = AgentResult(agent="analysis", status="completed")
    run(manager.save_task(task))

    async def publish(current, project, token):
        current.parts[current.part_index].commits["repo"] = f"sha{current.part_index}"

    monkeypatch.setattr(sdlc_git, "push_part", publish)
    run(manager._advance_or_complete(task, project))
    task = run(manager.load_task("t1"))
    assert not launched and task.part_index == 1
    assert task.sdlc_status == SDLCStatus.created and task.current_stage == "backend"
    assert task.completed_stages == ["analysis"]
    task.completed_stages.append("backend")
    task.current_stage = "qa"
    run(manager._advance_or_complete(task, project))
    task = run(manager.load_task("t1"))
    assert task.part_index == 2 and task.sdlc_status == SDLCStatus.pending_approval
