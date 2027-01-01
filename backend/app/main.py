import asyncio
import hmac
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
import json
import logging
import mimetypes
import os
import sys
import time
import uuid
from pathlib import Path
from typing import Any, Literal, Optional

from dotenv import load_dotenv

# Load .env file from project root
env_path = Path(__file__).resolve().parents[2] / ".env"
if env_path.exists():
    load_dotenv(env_path)


def _safe_console_streams() -> None:
    """Never let a non-ASCII log line (stage summaries are localized) crash the server.

    On Windows the redirected stdout/stderr default to cp1252; a print() of a Persian
    summary raised UnicodeEncodeError and marked a finished stage as failed.
    """
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError, OSError):
            pass


_safe_console_streams()

from fastapi import Body, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .models import ProjectAISettings, StageRunner
from .review_members import ReviewMemberName, ReviewMembers
from .models import AgentType, BranchSwitchRequest, ChatMessage, ChatRequest, CommitRequest, GitProvider, McpFailureMode, ProjectDefaults, ProjectProfile, RenameTaskRequest, RoleKnowledgeSettings, RunStatus, TaskRequest, TaskRoleRequest, TaskShareRequest, TaskState, TestSetupRequest, TodoItem, TodoRequest, valid_branch_name
from .models import SDLCStatus, SDLCProjectConfig, AgentConfig, ProjectWorkflowConfig, SDLCTask, SDLCTaskRequest, AgentResult, HumanIntervention, RevisionRequest, SDLCTaskContext, StageTransitionRequest, HumanInterventionResponse, StageProviderConfig, RepositoryMode
from .services import agent_account_status, codex_account_status, continue_task, create_merge_request, execute_task, generate_commit_message, git_branches, git_commit, git_push, repository, run_test_setup, switch_git_branch, task_branch_preflight, workspace_changes, workspace_diff, workspace_file, workspace_preview_path, workspace_tree
from .services import SDLCProjectManager, SDLCTaskManager, TaskConflictError, command, OllamaDiscoveryService, ModelResolutionService, ProviderResolutionService, _ollama_coding_agent
from . import run_ports, live, live_socket, accounts, agent_settings_suggestions, db, github_integration, jira_integration, paths, project_builder, run_guides, run_processes, gitlab_integration, task_discovery, workspace_launcher
from .task_discovery import (
    CreateDiscoverySessionRequest,
    DiscoveryConflict,
    DiscoveryDraftRequest,
    DiscoveryError,
    DiscoveryMessageRequest,
    DiscoveryNotFound,
    JiraConnectRequest,
    JiraSelectRequest,
    NewJiraRequest,
    RunnerSelectionRequest,
    TaskDiscoverySession,
)
from .models import FIXED_STAGES
from .stage_catalog import StageCatalog, StageConflictError, StageDefinition
from .services import agent_executable
from .sdlc_git import (
    GitHubError, repo_key, commit_and_push, create_github_repository, create_pull_request, describe_new_repository,
    commit_message, ensure_workspace, git_root, resolve_token, validate_repository,
)
from .git_flow import _worktree_of, SANDBOX, GitBusyError, GitRepo, create_task_branch, GitFlowError, MergeConflictError, commit_task_work, integrate_task, record_failure, record_merge, task_branch_name
from . import sdlc_policy as policy
from .sdlc_policy import compute_metrics, next_release_version
from .releases import HOLDING, ReleaseStatus, IntegratedTask, MergeEntry, ReleaseError, ReleaseInputError, ReleaseManager, ReleaseStore, repository_id_for
from pydantic import BaseModel

from . import personal_credentials, personal_git
from . import codex_gateway
from . import notifications

scheduler_worker: asyncio.Task | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Keep scheduled Todos moving while the Taskloom server is running."""
    global scheduler_worker
    try:
        accounts.ensure_bootstrap()
    except Exception as exc:
        print(f"[AUTH] Could not bootstrap the system administrator: {exc}", flush=True)
    scheduler_worker = asyncio.create_task(todo_scheduler())
    manager = sdlc_task_manager
    if manager.claim_data_dir():
        try:
            await manager.recover_interrupted_tasks()
            await release_manager.recover_interrupted()
        except Exception as exc:  # recovery must never keep the server from starting
            print(f"[SDLC] Recovery after restart failed: {exc}", flush=True)
    else:
        print(f"[SDLC] Another Taskloom server is using {manager.data_dir}; this one will not run SDLC stages.", flush=True)
    live.start()
    try:
        yield
    finally:
        live.stop()
        run_processes.stop_all()
        manager.release_data_dir()
        scheduler_worker.cancel()
        with suppress(asyncio.CancelledError):
            await scheduler_worker
        scheduler_worker = None


async def _credential_owner(request: Request = None):
    # The live WebSocket authenticates its first message and has no HTTP Request.
    if request is None:
        yield
        return
    # Background approvals, releases and stage workers inherit the initiating session's context.
    path = request.scope["route"].path
    if (path.startswith(("/api/integrations/jira", "/api/ai/", "/api/execution/", "/api/agent/", "/api/codex/"))
            or request.method in {"POST", "PUT", "PATCH", "DELETE"} and path.startswith(
                ("/api/tasks", "/api/sdlc/", "/api/releases", "/api/task-discovery/", "/api/todos", "/api/project-creation/"))):
        session = accounts.current_session(request) if accounts.auth_configured() else None
        request.state.credential_session = session
        if session:
            request.state.git_username = session["user"].get("username") or session["user"]["id"]
        with personal_credentials.as_user(sdlc_project_manager.secrets, session["user"]["id"] if session else None):
            yield
    else:
        yield


app = FastAPI(title="Taskloom", version="0.1.0", lifespan=lifespan, dependencies=[Depends(_credential_owner)])
app.include_router(accounts.router)
app.include_router(codex_gateway.router)
app.add_api_websocket_route("/api/live", live_socket.events)


@app.exception_handler(db.StorageError)
async def unavailable_storage(request: Request, exc: db.StorageError):
    logging.getLogger("uvicorn.error").warning(
        "Shared storage unavailable for %s (%s)", getattr(request.scope.get("route"), "path", "request"),
        type(exc.__cause__ or exc).__name__,
    )
    return JSONResponse(status_code=503, headers={"Retry-After": "2"},
                        content={"detail": "Shared storage unavailable. Please retry."})


@app.exception_handler(TaskConflictError)
async def task_conflict_handler(_: Request, exc: TaskConflictError):
    return JSONResponse(status_code=409, content={"detail": str(exc)})
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


def dws_test_defaults(project_path: Path) -> tuple[str, str] | None:
    """Return DWS's backend interpreter and its required test directory."""
    backend = project_path / "backend"
    interpreter = backend / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not interpreter.is_file():
        return None
    command = r".\venv\Scripts\python.exe -m pytest" if os.name == "nt" else ".venv/bin/python -m pytest"
    return command, "backend"


def migrate_legacy_test_settings(project_path: Path, command: str | None, working_directory: str | None) -> tuple[str | None, str | None]:
    """Upgrade Taskloom's former generic DWS pytest setting without touching custom plans."""
    defaults = dws_test_defaults(project_path)
    if defaults and working_directory is None and command in {"python -m pytest", "python -m pytest -q"}:
        return defaults
    return command, working_directory


def sessions_path() -> Path:
    configured = os.getenv("TASKLOOM_SESSIONS_PATH")
    return Path(configured).expanduser() if configured else Path.home() / ".taskloom" / "sessions.json"


_last_task_update: str | None = None


def _resolve_task_paths(state: TaskState) -> None:
    state.project_path = paths.resolve(state.project_path)
    state.role_knowledge_path = paths.resolve(state.role_knowledge_path)
    for todo in state.todos:
        todo.project_path = paths.resolve(todo.project_path)


def _portable_task(state: TaskState) -> TaskState:
    copy = state.model_copy(deep=True)
    copy.project_path = paths.portable(copy.project_path)
    copy.role_knowledge_path = paths.portable(copy.role_knowledge_path)
    for todo in copy.todos:
        todo.project_path = paths.portable(todo.project_path)
    return copy


def load_tasks() -> dict[str, TaskState]:
    global _last_task_update
    if db.is_enabled():
        try:
            rows = db.load_tasks()
        except Exception as exc:
            print(f"[Taskloom] Could not load tasks from the database: {exc}", flush=True)
            return {}
        loaded = {}
        for run_id, payload in rows.items():
            marker = payload.pop("_db_updated_at", None)
            if marker and (_last_task_update is None or marker > _last_task_update):
                _last_task_update = marker
            try:
                loaded[run_id] = TaskState.model_validate(payload)
            except ValueError:
                continue
    else:
        path = sessions_path()
        if not path.exists():
            return {}
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            loaded = {run_id: TaskState.model_validate(state) for run_id, state in data.items()}
        except (OSError, json.JSONDecodeError, ValueError):
            # A damaged history must not prevent the local dashboard from starting.
            return {}

    restarted = migrated = False
    for state in loaded.values():
        _resolve_task_paths(state)
        command, working_directory = migrate_legacy_test_settings(
            Path(state.project_path), state.test_command, state.test_working_directory
        )
        if (command, working_directory) != (state.test_command, state.test_working_directory):
            state.test_command, state.test_working_directory = command, working_directory
            migrated = True
        if state.status in {RunStatus.queued, RunStatus.running, RunStatus.testing}:
            state.status = RunStatus.failed
            state.step = "Interrupted by Taskloom restart"
            agent = "Claude" if state.agent_type == AgentType.claude else "Codex"
            state.error = f"Taskloom was restarted before {agent} finished responding."
            restarted = True
    if restarted or migrated:
        try:
            save_tasks(loaded)
        except HTTPException:
            # Session history is optional at startup: retain the recovered
            # states in memory even when its storage is temporarily unavailable.
            pass
    return loaded


_file_hashes = {}


def save_tasks(states: dict[str, TaskState]) -> None:
    if db.is_enabled():
        try:
            db.save_tasks({run_id: _portable_task(state).model_dump(mode="json") for run_id, state in states.items()})
        except Exception as exc:
            raise HTTPException(500, f"Could not save task sessions: {exc}") from exc
        return
    path = sessions_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + ".tmp")
        temporary.write_text(
            json.dumps({run_id: _portable_task(state).model_dump(mode="json") for run_id, state in states.items()}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        temporary.replace(path)
        for state in states.values():
            fingerprint = db._fingerprint(state.model_dump(mode="json"))
            if _file_hashes.get(state.id) != fingerprint:
                _file_hashes[state.id] = fingerprint
                live.publish("tasks", key=state.id, owner=state.owner_user_id, team=state.shared_team_id)
    except OSError as exc:
        raise HTTPException(500, f"Could not save task sessions: {exc}") from exc


tasks: dict[str, TaskState] = load_tasks()
task_workers: dict[str, asyncio.Task] = {}
TASK_SYNC_SECONDS = 5.0
_last_task_sync = 0.0


def refresh_tasks() -> None:
    """Merge tasks written by other app instances that share the database."""
    global _last_task_sync, _last_task_update
    if not db.is_enabled():
        return
    now = time.monotonic()
    full_sync = live.remote_tasks_changed.is_set()
    if not full_sync and now - _last_task_sync < TASK_SYNC_SECONDS:
        return
    _last_task_sync = now
    try:
        if full_sync:
            live.remote_tasks_changed.clear()
        rows = db.load_tasks(None if full_sync else _last_task_update)
        if full_sync:
            for removed in tasks.keys() - rows.keys() - task_workers.keys():
                tasks.pop(removed, None)
    except Exception as exc:
        if full_sync:
            live.remote_tasks_changed.set()
            raise HTTPException(503, "Shared storage unavailable. Please retry.") from exc
        print(f"[Taskloom] Could not refresh tasks from the database: {exc}", flush=True)
        return
    for run_id, payload in rows.items():
        marker = payload.pop("_db_updated_at", None)
        if marker and (_last_task_update is None or marker > _last_task_update):
            _last_task_update = marker
        try:
            state = TaskState.model_validate(payload)
            _resolve_task_paths(state)
            if run_id not in task_workers:
                tasks[run_id] = state
        except ValueError:
            continue


def track_worker(run_id: str, worker: asyncio.Task | None) -> None:
    """Keep the active task handle so a user can stop its subprocess safely."""
    if worker is None:
        return
    task_workers[run_id] = worker

    def forget(completed: asyncio.Task) -> None:
        if task_workers.get(run_id) is completed:
            task_workers.pop(run_id, None)

    worker.add_done_callback(forget)


DEFAULT_GUIDE_NAME = "04-taskloom-project-contract.md"


def _project_contract(root: Path) -> Path:
    original = root / DEFAULT_GUIDE_NAME
    return original if original.is_file() else root / "docs" / "guides" / DEFAULT_GUIDE_NAME


def _default_project_path() -> Path:
    configured = os.getenv("DWS_PROJECT_PATH")
    if configured:
        candidate = Path(paths.resolve(configured)).expanduser().resolve()
        if candidate.is_dir() and (candidate / ".git").exists():
            return candidate
    configured = os.getenv("TASKLOOM_DEFAULT_PROJECT_PATH")
    if configured:
        return Path(paths.resolve(configured)).expanduser().resolve()
    workspace = paths.workspace_root()
    if _project_contract(workspace).is_file() and (workspace / ".git").exists():
        return workspace
    dws = Path(r"E:\dws")
    if dws.is_dir() and (dws / ".git").exists():
        return dws.resolve()
    source_root = Path(__file__).resolve().parents[2]
    executable_dir = Path(sys.executable).resolve().parent
    candidates = [Path.cwd().resolve(), executable_dir, executable_dir.parent, source_root]
    for candidate in dict.fromkeys(candidates):
        if _project_contract(candidate).is_file() and (candidate / ".git").exists():
            return candidate
    return source_root


def project_defaults() -> ProjectDefaults:
    project_path = _default_project_path()
    configured_dws = os.getenv("DWS_PROJECT_PATH")
    is_dws = project_path.name.casefold() == "dws" or bool(
        configured_dws and Path(paths.resolve(configured_dws)).expanduser().resolve() == project_path
    )
    configured_guides = os.getenv("TASKLOOM_DEFAULT_GUIDE_PATHS")
    if configured_guides is not None:
        guide_paths = [value.strip() for value in configured_guides.split(os.pathsep) if value.strip()]
    else:
        contract = _project_contract(project_path)
        if contract.is_file():
            guide_paths = [str(contract)]
        else:
            guide_candidates = (
                project_path / "README.md",
                project_path / "backend" / "TESTING_GUIDE.md",
                project_path / "backend" / "docs",
            )
            guide_paths = [
                str(path)
                for path in guide_candidates
                if path.is_file() or path.is_dir()
            ]

    configured_test = os.getenv("TASKLOOM_DEFAULT_TEST_COMMAND")
    configured_test_working_directory = os.getenv("TASKLOOM_DEFAULT_TEST_WORKING_DIRECTORY")
    test_working_directory = configured_test_working_directory.strip() if configured_test_working_directory else None
    if configured_test is not None:
        test_command = configured_test.strip() or None
    elif dws_defaults := dws_test_defaults(project_path):
        test_command, test_working_directory = dws_defaults
    elif os.name == "nt" and (project_path / ".venv" / "Scripts" / "python.exe").is_file():
        test_command = r".venv\Scripts\python.exe -m pytest -q"
    elif (project_path / ".venv" / "bin" / "python").is_file():
        test_command = ".venv/bin/python -m pytest -q"
    else:
        test_command = None

    configured_mcp = os.getenv("TASKLOOM_DEFAULT_MCP_SERVER")
    mcp_server_name = configured_mcp.strip() if configured_mcp is not None else (
        "dws_project" if _project_contract(project_path).is_file() or project_path.name.casefold() == "dws" else None
    )
    mcp_server_name = mcp_server_name or None
    configured_mode = os.getenv("TASKLOOM_DEFAULT_MCP_FAILURE_MODE")
    mcp_failure_mode = McpFailureMode(
        configured_mode.strip().lower() if configured_mode else (
            McpFailureMode.blocked if mcp_server_name else McpFailureMode.warning
        )
    )
    configured_base = os.getenv("TASKLOOM_DEFAULT_BASE_BRANCH")
    base_branch = valid_branch_name(configured_base) if configured_base else ("sandbox" if is_dws else "main")
    configured_agent = os.getenv("TASKLOOM_DEFAULT_AGENT_TYPE", AgentType.codex.value)
    agent_type = AgentType(configured_agent.strip().lower())

    return ProjectDefaults(
        project_path=str(project_path),
        workspace_root=str(paths.workspace_root()),
        guide_paths=guide_paths,
        base_branch=base_branch,
        test_command=test_command,
        test_working_directory=test_working_directory,
        test_setup_enabled=False,
        mcp_server_name=mcp_server_name,
        mcp_failure_mode=mcp_failure_mode,
        git_provider=GitProvider.gitlab,
        agent_type=agent_type,
    )


def profiles_path() -> Path:
    configured = os.getenv("TASKLOOM_PROFILES_PATH")
    return Path(configured).expanduser() if configured else Path.home() / ".taskloom" / "profiles.json"


def role_knowledge_path() -> Path:
    configured = os.getenv("TASKLOOM_ROLE_KNOWLEDGE_PATH")
    return Path(configured).expanduser() if configured else Path.home() / ".taskloom" / "role-knowledge.json"


def _portable_role_knowledge(settings: RoleKnowledgeSettings) -> RoleKnowledgeSettings:
    portable = settings.model_copy(deep=True)
    for role in portable.model_dump():
        setattr(portable, role, paths.portable(getattr(portable, role)))
    return portable


def load_role_knowledge() -> RoleKnowledgeSettings:
    settings = _read_role_knowledge()
    for role in settings.model_dump():
        setattr(settings, role, paths.resolve(getattr(settings, role)))
    return settings


def _read_role_knowledge() -> RoleKnowledgeSettings:
    if db.is_enabled():
        try:
            return RoleKnowledgeSettings.model_validate(db.load_role_knowledge())
        except Exception as exc:
            raise HTTPException(500, f"Could not read role knowledge settings: {exc}") from exc
    path = role_knowledge_path()
    if not path.exists():
        return RoleKnowledgeSettings()
    try:
        return RoleKnowledgeSettings.model_validate_json(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise HTTPException(500, f"Could not read role knowledge settings: {exc}") from exc


@app.get("/api/role-knowledge", response_model=RoleKnowledgeSettings)
async def get_role_knowledge():
    return load_role_knowledge()


@app.put("/api/role-knowledge", response_model=RoleKnowledgeSettings)
async def put_role_knowledge(settings: RoleKnowledgeSettings):
    for role, raw in settings.model_dump().items():
        resolved = paths.resolve(raw)
        setattr(settings, role, resolved)
        if resolved and not Path(resolved).expanduser().is_dir():
            raise HTTPException(422, f"Knowledge root for {role} must be an existing directory: {resolved}")
    portable = _portable_role_knowledge(settings)
    if db.is_enabled():
        try:
            db.save_role_knowledge(portable.model_dump())
        except Exception as exc:
            raise HTTPException(500, f"Could not save role knowledge settings: {exc}") from exc
    else:
        path = role_knowledge_path()
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_suffix(path.suffix + ".tmp")
            temporary.write_text(portable.model_dump_json(indent=2), encoding="utf-8")
            temporary.replace(path)
        except OSError as exc:
            raise HTTPException(500, f"Could not save role knowledge settings: {exc}") from exc
    for state in tasks.values():
        state.role_knowledge_path = getattr(settings, state.role.value)
    save_tasks(tasks)
    return settings


def load_profiles() -> dict[str, ProjectProfile]:
    path = profiles_path()
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        profiles = {name: ProjectProfile.model_validate(profile) for name, profile in data.items()}
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(500, f"Could not read project profiles: {exc}") from exc
    for profile in profiles.values():
        profile.project_path = paths.resolve(profile.project_path)
    migrated = False
    for profile in profiles.values():
        command, working_directory = migrate_legacy_test_settings(
            Path(profile.project_path), profile.test_command, profile.test_working_directory
        )
        if (command, working_directory) != (profile.test_command, profile.test_working_directory):
            profile.test_command, profile.test_working_directory = command, working_directory
            migrated = True
    if migrated:
        save_profiles(profiles)
    return profiles


def save_profiles(profiles: dict[str, ProjectProfile]) -> None:
    path = profiles_path()
    portable = {}
    for name, value in profiles.items():
        copy = value.model_copy(deep=True)
        copy.project_path = paths.portable(copy.project_path)
        portable[name] = copy
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + ".tmp")
        temporary.write_text(json.dumps({name: value.model_dump() for name, value in portable.items()}, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(path)
        for state in states.values():
            fingerprint = db._fingerprint(state.model_dump(mode="json"))
            if _file_hashes.get(state.id) != fingerprint:
                _file_hashes[state.id] = fingerprint
                live.publish("tasks", key=state.id, owner=state.owner_user_id, team=state.shared_team_id)
    except OSError as exc:
        raise HTTPException(500, f"Could not save project profiles: {exc}") from exc


@app.get("/api/health")
def health():
    if not db.is_enabled():
        return JSONResponse({"status": "ok"}, headers={"X-Taskloom-Storage": "file"})
    try:
        db.check_storage()
    except Exception:
        return JSONResponse(status_code=503, content={"status": "unavailable", "storage": "postgres"})
    return JSONResponse({"status": "ok"}, headers={"X-Taskloom-Storage": "postgres"})


@app.get("/api/codex/status")
async def codex_status():
    try:
        return await codex_account_status()
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@app.get("/api/agents/{agent_type}/status")
async def selected_agent_status(agent_type: AgentType):
    try:
        return await agent_account_status(agent_type)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@app.get("/api/defaults", response_model=ProjectDefaults)
async def defaults():
    return project_defaults()


class WorkspaceRootSettings(BaseModel):
    workspace_root: str = Field(min_length=1, max_length=2000)


@app.get("/api/workspace-root")
async def get_workspace_root():
    return paths.workspace_root_info()


@app.put("/api/workspace-root")
async def put_workspace_root(settings: WorkspaceRootSettings):
    try:
        paths.save_workspace_root(settings.workspace_root)
    except (OSError, ValueError) as exc:
        raise HTTPException(422, str(exc)) from exc
    return paths.workspace_root_info()


@app.get("/api/tasks", response_model=list[TaskState])
async def list_tasks(http_request: Request = None):
    refresh_tasks()
    return _visible_conversations(_task_session(http_request))


def _visible_conversations(session):
    items = list(reversed(list(tasks.values())))
    if session is None or session["user"].get("is_super_admin"):
        return items
    user_id = session["user"].get("id")
    team_ids = _task_team_ids(session)
    return [
        state for state in items
        if (state.owner_user_id and state.owner_user_id == user_id)
        or (state.shared_team_id and state.shared_team_id in team_ids)
    ]


def _workspace_access(request: Request, project_path: str):
    """Keep standalone repositories usable, protect folders registered with SDLC."""
    session = _task_session(request)
    if not session or session["user"].get("is_super_admin"):
        return
    target = Path(paths.resolve(project_path)).expanduser().resolve()
    for project in sdlc_project_manager.list_projects():
        for stage in set(project.agents) | set(project.workflow.stages):
            folder = project.stage_path(stage)
            if not folder:
                continue
            root = Path(paths.resolve(folder)).expanduser().resolve()
            if target == root or root in target.parents or target in root.parents:
                if not accounts.can_access_project(session["user"], project.id):
                    raise HTTPException(403, "Workspace outside your project scope.")
                break


@app.get("/api/profiles", response_model=list[ProjectProfile])
async def list_profiles(request: Request):
    session = _task_session(request)
    if session and db.is_enabled():
        rows = db.query_all("SELECT payload FROM workspace_profiles WHERE owner_id=%s ORDER BY lower(name)",
                            (session["user"]["id"],))
        profiles = [ProjectProfile.model_validate(row["payload"]) for row in rows]
        for profile in profiles:
            profile.project_path = paths.resolve(profile.project_path)
        return profiles
    return sorted(load_profiles().values(), key=lambda profile: profile.name.casefold())


@app.get("/api/branches", dependencies=[Depends(_workspace_access)])
async def list_branches(project_path: str):
    try:
        return await git_branches(repository(project_path))
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/workspace/tree", dependencies=[Depends(_workspace_access)])
async def project_file_tree(project_path: str):
    try:
        repo = repository(project_path)
        return {"root": repo.name, "tree": await asyncio.to_thread(workspace_tree, repo)}
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/workspace/file", dependencies=[Depends(_workspace_access)])
async def project_file(project_path: str, path: str):
    try:
        return await workspace_file(repository(project_path), path)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/workspace/raw", dependencies=[Depends(_workspace_access)])
async def project_raw_file(project_path: str, path: str):
    try:
        file_path, media_type = workspace_preview_path(repository(project_path), path)
        response = FileResponse(file_path, media_type=media_type, filename=file_path.name, content_disposition_type="inline")
        response.headers["Content-Security-Policy"] = "sandbox"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/workspace/changes", dependencies=[Depends(_workspace_access)])
async def project_git_changes(project_path: str):
    try:
        return {"changes": await workspace_changes(repository(project_path))}
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/workspace/diff", dependencies=[Depends(_workspace_access)])
async def project_file_diff(project_path: str, path: str, previous_path: str | None = None):
    try:
        return await workspace_diff(repository(project_path), path, previous_path)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.post("/api/branches/switch")
async def switch_branch(request: BranchSwitchRequest, http_request: Request):
    _workspace_access(http_request, request.project_path)
    try:
        repo = repository(request.project_path)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    active_states = {RunStatus.queued, RunStatus.running, RunStatus.testing}
    if any(
        state.status in active_states and Path(state.project_path).expanduser().resolve() == repo
        for state in tasks.values()
    ):
        raise HTTPException(409, "Stop the active agent task for this project before switching branches")
    # A task branch that does not exist yet is always created from the latest `sandbox` (the request's
    # base_branch is only validated, not used); a missing sandbox is an error, never a fallback.
    git_repo = GitRepo(repo)
    try:
        created = False
        if not (await git_repo.rev(f"refs/heads/{request.branch}") or await git_repo.rev(f"refs/remotes/origin/{request.branch}")):
            await create_task_branch(git_repo, request.branch, request.branch)
            created = True
        result = await switch_git_branch(repo, request.branch, SANDBOX)
    except (GitFlowError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc
    if created:
        result = {**result, "created": True, "message": f"Created `{request.branch}` from the latest `{SANDBOX}` and checked it out"}
    return result


@app.put("/api/profiles/{name}", response_model=ProjectProfile)
async def put_profile(name: str, profile: ProjectProfile, request: Request):
    session = _task_session(request)
    if name != profile.name:
        raise HTTPException(422, "Profile name in URL and body must match")
    if session and db.is_enabled():
        _workspace_access(request, profile.project_path)
        payload = profile.model_dump(mode="json")
        payload["project_path"] = paths.portable(profile.project_path)
        db.execute("""INSERT INTO workspace_profiles(owner_id,name,payload) VALUES (%s,%s,%s)
                      ON CONFLICT (owner_id,name) DO UPDATE SET payload=EXCLUDED.payload""",
                   (session["user"]["id"], name, db.Json(payload)))
        return profile
    profiles = load_profiles()
    profiles[name] = profile
    save_profiles(profiles)
    return profile


@app.delete("/api/profiles/{name}", status_code=204)
async def delete_profile(name: str, request: Request):
    session = _task_session(request)
    if session and db.is_enabled():
        if not db.query_one("DELETE FROM workspace_profiles WHERE owner_id=%s AND name=%s RETURNING name",
                            (session["user"]["id"], name), write=True):
            raise HTTPException(404, "Project profile not found")
        return
    profiles = load_profiles()
    if name not in profiles:
        raise HTTPException(404, "Project profile not found")
    del profiles[name]
    save_profiles(profiles)


@app.post("/api/tasks", response_model=TaskState, status_code=202)
async def create_task(request: TaskRequest, http_request: Request = None):
    session = _task_session(http_request)
    if session:
        _workspace_access(http_request, request.project_path)
    try:
        repo = repository(request.project_path)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    active_states = {RunStatus.queued, RunStatus.running, RunStatus.testing}
    if any(
        state.status in active_states and Path(state.project_path).expanduser().resolve() == repo
        for state in tasks.values()
    ):
        raise HTTPException(
            409,
            "Another task is already running in this project path. Use a separate Git worktree path for parallel tasks.",
        )
    try:
        task_branch = task_branch_name(request.task_id)
    except GitFlowError as exc:
        raise HTTPException(422, str(exc)) from exc
    try:
        await task_branch_preflight(repo, task_branch, request.confirm_dirty_worktree)
    except RuntimeError as exc:
        message = str(exc)
        detail = (
            {"code": "dirty_worktree_confirmation_required", "message": message}
            if message.startswith("Confirm that you know")
            else message
        )
        raise HTTPException(409, detail) from exc
    run_id = uuid.uuid4().hex[:12]
    state = TaskState(
        id=run_id,
        task_id=request.task_id,
        session_name=request.session_name or request.task_id,
        owner_user_id=session["user"].get("id") if session else None,
        project_path=str(repo),
        branch=task_branch,
        base_branch=SANDBOX,
        guide_paths=request.guide_paths,
        role=request.role,
        role_knowledge_path=getattr(load_role_knowledge(), request.role.value),
        test_command=request.test_command,
        test_working_directory=request.test_working_directory,
        test_setup_enabled=request.test_setup_enabled,
        auto_commit=request.auto_commit,
        auto_generate_commit_message=request.auto_generate_commit_message,
        auto_push=request.auto_push,
        auto_merge_request=request.auto_merge_request,
        mcp_server_name=request.mcp_server_name,
        mcp_failure_mode=request.mcp_failure_mode,
        git_provider=request.git_provider,
        agent_type=request.agent_type,
        status=RunStatus.queued,
        step="Queued",
        messages=[ChatMessage(role="user", content=request.request)],
    )
    tasks[run_id] = state
    save_tasks(tasks)
    track_worker(run_id, asyncio.create_task(run_task(request, state)))
    return state


@app.post("/api/test-setup")
async def run_manual_test_setup(request: TestSetupRequest, http_request: Request):
    _workspace_access(http_request, request.project_path)
    if not request.confirm_test_database:
        raise HTTPException(422, "Confirm that this is a disposable local test database before running setup")
    try:
        output = await run_test_setup(repository(request.project_path))
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc
    return {"output": output}


def get_state(run_id: str) -> TaskState:
    if live.remote_tasks_changed.is_set():
        refresh_tasks()
    if run_id not in tasks:
        raise HTTPException(404, "Task run not found")
    return tasks[run_id]


def _task_session(request: Request | None) -> dict[str, Any] | None:
    """Require a login once accounts exist; keep legacy open mode otherwise."""
    if not accounts.auth_configured():
        return None
    if request is None:
        raise HTTPException(401, "Login is required for this action.")
    session = accounts.current_session(request)
    if not session:
        raise HTTPException(401, "Login is required for this action.")
    return session


def _task_team_ids(session: dict[str, Any]) -> set[str]:
    return {
        row.get("team_id")
        for row in session.get("memberships", [])
        if row.get("team_id") and row.get("is_active", True)
    }


def _ensure_task_access(state: TaskState, session: dict[str, Any] | None, *, owner_only: bool = False) -> None:
    if session is None:
        return
    user = session["user"]
    if user.get("is_super_admin"):
        return
    user_id = user.get("id")
    if not user_id:
        raise HTTPException(403, "You do not have access to this conversation.")
    is_owner = state.owner_user_id == user_id
    if owner_only:
        if not is_owner:
            raise HTTPException(403, "Only the conversation owner can perform this action.")
        return
    if is_owner:
        return
    if state.shared_team_id and state.shared_team_id in _task_team_ids(session):
        return
    raise HTTPException(403, "You do not have access to this conversation.")


def get_authorized_task(run_id: str, http_request: Request | None = None, *, owner_only: bool = False) -> TaskState:
    state = get_state(run_id)
    _ensure_task_access(state, _task_session(http_request), owner_only=owner_only)
    return state


async def run_task(request: TaskRequest, state: TaskState) -> None:
    await execute_task(request, state)
    save_tasks(tasks)
    await advance_todo_queue(state)


async def run_follow_up(message: str, state: TaskState) -> None:
    await continue_task(message, state)
    save_tasks(tasks)
    await advance_todo_queue(state)


async def complete_automatic_delivery(state: TaskState) -> bool:
    """Finish optional delivery steps before allowing the Todo queue to advance."""
    if state.status != RunStatus.passed:
        return False
    if not state.auto_commit:
        return state.committed or not state.changed_files
    try:
        if state.changed_files and not state.committed:
            if state.auto_generate_commit_message and not state.commit_message:
                state.commit_message = await generate_commit_message(state)
            message = state.commit_message or f"feat({state.task_id}): complete task"
            await git_commit(state, message)
        if state.auto_push and state.committed and not state.pushed:
            await git_push(state)
        if state.auto_merge_request and state.pushed and not state.merge_request_url:
            await create_merge_request(state)
        return True
    except (ValueError, RuntimeError) as exc:
        state.status, state.step, state.error = RunStatus.failed, "Automatic delivery failed", str(exc)
        state.logs.append(f"Automatic delivery failed: {exc}")
        return False


def queue_follow_up(state: TaskState, message: str) -> None:
    if state.status in {RunStatus.queued, RunStatus.running, RunStatus.testing}:
        raise HTTPException(409, "Wait for the current agent response before sending another message")
    if not state.codex_thread_id:
        raise HTTPException(409, "This task does not have a resumable agent session")
    state.messages.append(ChatMessage(role="user", content=message))
    state.status, state.step, state.error = RunStatus.queued, "Queued follow-up", None
    save_tasks(tasks)
    track_worker(state.id, asyncio.create_task(run_follow_up(message, state)))


def pending_todos() -> list[tuple[TaskState, TodoItem]]:
    """Return the shared Todo queue in the exact order in which it was recorded."""
    items = [
        (state, todo)
        for state in tasks.values()
        for todo in state.todos
        if todo.status == "pending"
    ]
    return sorted(items, key=lambda item: (item[1].order, item[1].id))


def todo_is_due(todo: TodoItem, now: datetime | None = None) -> bool:
    """Unscheduled Todos are immediate; scheduled ones become eligible at their UTC deadline."""
    if todo.scheduled_for is None:
        return True
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None or current.utcoffset() is None:
        current = current.replace(tzinfo=timezone.utc)
    return todo.scheduled_for <= current.astimezone(timezone.utc)


def due_todos(*, scheduled_only: bool = False) -> list[tuple[TaskState, TodoItem]]:
    return [
        (owner, todo)
        for owner, todo in pending_todos()
        if todo_is_due(todo) and (not scheduled_only or todo.scheduled_for is not None)
    ]


def todo_destination(todo: TodoItem) -> TaskState | None:
    """Resolve a Todo target: current session, then branch, then project."""
    terminal = {RunStatus.passed, RunStatus.failed, RunStatus.blocked, RunStatus.stopped}
    session = tasks.get(todo.session_id)
    if session and session.status in terminal and session.codex_thread_id:
        return session
    branch_matches = [
        state for state in reversed(list(tasks.values()))
        if state.status in terminal and state.codex_thread_id
        and state.project_path == todo.project_path and state.branch == todo.branch
    ]
    if branch_matches:
        return branch_matches[0]
    project_matches = [
        state for state in reversed(list(tasks.values()))
        if state.status in terminal and state.codex_thread_id and state.project_path == todo.project_path
    ]
    return project_matches[0] if project_matches else None


def discard_todo(owner: TaskState, todo: TodoItem) -> None:
    owner.todos = [item for item in owner.todos if item.id != todo.id]


def start_todo_task(owner: TaskState, todo: TodoItem) -> None:
    """Create a normal Taskloom task when no resumable session can accept the Todo."""
    project_path = todo.project_path or owner.project_path
    branch = valid_branch_name(todo.branch or owner.branch)
    branch_task_id = branch.removeprefix("tasks/")
    task_id = branch_task_id if branch.startswith("tasks/") and "/" not in branch_task_id else f"todo-{todo.id}"
    request = TaskRequest(
        project_path=project_path,
        task_id=task_id,
        request=todo.content,
        base_branch=owner.base_branch,
        guide_paths=owner.guide_paths,
        role=owner.role,
        test_command=owner.test_command,
        test_working_directory=owner.test_working_directory,
        test_setup_enabled=owner.test_setup_enabled,
        auto_commit=owner.auto_commit,
        auto_generate_commit_message=owner.auto_generate_commit_message,
        auto_push=owner.auto_push,
        auto_merge_request=owner.auto_merge_request,
        mcp_server_name=owner.mcp_server_name,
        mcp_failure_mode=owner.mcp_failure_mode,
        git_provider=owner.git_provider,
        agent_type=owner.agent_type,
    )
    repo = repository(request.project_path)
    run_id = uuid.uuid4().hex[:12]
    state = TaskState(
        id=run_id,
        task_id=request.task_id,
        session_name=request.task_id,
        owner_user_id=owner.owner_user_id,
        shared_team_id=owner.shared_team_id,
        project_path=str(repo),
        branch=branch,
        base_branch=request.base_branch,
        guide_paths=request.guide_paths,
        role=request.role,
        role_knowledge_path=getattr(load_role_knowledge(), request.role.value),
        test_command=request.test_command,
        test_working_directory=request.test_working_directory,
        test_setup_enabled=request.test_setup_enabled,
        auto_commit=request.auto_commit,
        auto_generate_commit_message=request.auto_generate_commit_message,
        auto_push=request.auto_push,
        auto_merge_request=request.auto_merge_request,
        mcp_server_name=request.mcp_server_name,
        mcp_failure_mode=request.mcp_failure_mode,
        git_provider=request.git_provider,
        agent_type=request.agent_type,
        status=RunStatus.queued,
        step="Queued Todo",
        messages=[ChatMessage(role="user", content=request.request)],
    )
    tasks[run_id] = state
    discard_todo(owner, todo)
    save_tasks(tasks)
    track_worker(run_id, asyncio.create_task(run_task(request, state)))


def start_todo_follow_up(owner: TaskState, todo: TodoItem, destination: TaskState) -> None:
    destination.messages.append(ChatMessage(role="user", content=todo.content))
    destination.status, destination.step, destination.error = RunStatus.queued, "Queued Todo", None
    discard_todo(owner, todo)
    save_tasks(tasks)
    track_worker(destination.id, asyncio.create_task(run_follow_up(todo.content, destination)))


async def advance_todo_queue(state: TaskState) -> None:
    """Finish the session and branch queue before delivery and fresh branches."""
    active = {RunStatus.queued, RunStatus.running, RunStatus.testing}
    if state.status != RunStatus.passed or any(item.status in active for item in tasks.values()):
        return
    pending = due_todos()
    session_items = [(owner, todo) for owner, todo in pending if todo.session_id == state.id]
    branch_items = [
        (owner, todo) for owner, todo in pending
        if todo.session_id != state.id
        and todo.project_path == state.project_path and todo.branch == state.branch
    ]
    if session_items:
        owner, todo = session_items[0]
        start_todo_follow_up(owner, todo, state)
        return
    if branch_items and state.codex_thread_id:
        owner, todo = branch_items[0]
        start_todo_follow_up(owner, todo, state)
        return
    if not await complete_automatic_delivery(state):
        save_tasks(tasks)
        return
    save_tasks(tasks)
    await dispatch_next_todo()


async def dispatch_next_todo(*, scheduled_only: bool = False) -> None:
    """Run only one queued Todo at a time, preserving the user-defined order."""
    active = {RunStatus.queued, RunStatus.running, RunStatus.testing}
    if any(state.status in active for state in tasks.values()):
        return
    for owner, todo in due_todos(scheduled_only=scheduled_only):
        try:
            destination = todo_destination(todo)
            if destination:
                start_todo_follow_up(owner, todo, destination)
                return
            start_todo_task(owner, todo)
            return
        except (ValueError, RuntimeError) as exc:
            todo.status, todo.error = "failed", str(exc)
            save_tasks(tasks)


async def todo_scheduler() -> None:
    """Release due Todos, including persisted deadlines recovered after a restart."""
    while True:
        try:
            await dispatch_next_todo(scheduled_only=True)
        except Exception:
            # A transient persistence or repository error must not permanently
            # stop later deadlines from being checked.
            pass
        await asyncio.sleep(0.5)


@app.get("/api/admin/unowned-conversations")
async def unowned_conversations(_: dict = Depends(accounts.require_super_admin)):
    refresh_tasks()
    return [{"id": t.id, "title": t.session_name or t.task_id} for t in tasks.values()
            if not t.owner_user_id and not t.shared_team_id]


@app.put("/api/admin/unowned-conversations/{run_id}/{user_id}")
async def assign_conversation(run_id: str, user_id: uuid.UUID, actor: dict = Depends(accounts.require_super_admin)):
    owner = accounts.get_user(str(user_id))
    if not owner or not owner.get("is_active") or owner.get("is_super_admin"):
        raise HTTPException(422, "Select an active workspace user.")
    state = get_state(run_id)
    if state.owner_user_id or state.shared_team_id:
        raise HTTPException(409, "Conversation already assigned or shared.")
    if db.is_enabled():
        assigned = db.query_one("""UPDATE tasks SET owner_user_id=%s, updated_at=now()
            WHERE id=%s AND owner_user_id IS NULL AND shared_team_id IS NULL RETURNING id""",
            (str(user_id), run_id), write=True)
        if not assigned:
            raise HTTPException(409, "Conversation already assigned or shared.")
    state.owner_user_id = str(user_id)
    if db.is_enabled():
        live.publish("tasks", owner=str(user_id), key=run_id)
    else:
        save_tasks(tasks)
    accounts._audit(actor["user"]["id"], None, "conversation_assigned", "conversation", run_id,
                    {"owner": str(user_id)})
    return {"ok": True}


class ConversationPreference(BaseModel):
    category: str = Field(default="", max_length=60)
    favorite: bool = False


@app.get("/api/conversation-preferences")
async def list_conversation_preferences(request: Request):
    session = accounts.require_session(request)
    prefs = accounts.conversation_preferences(session["user"]["id"])
    if not prefs:
        return {}
    refresh_tasks()
    return {item.id: prefs[item.id] for item in _visible_conversations(session) if item.id in prefs}


@app.put("/api/conversation-preferences/{run_id}")
async def update_conversation_preference(run_id: str, body: ConversationPreference, request: Request):
    session = accounts.require_session(request)
    refresh_tasks()
    _ensure_task_access(get_state(run_id), session)
    category = body.category.strip()
    accounts.save_conversation_preference(session["user"]["id"], run_id, category, body.favorite)
    live.publish("preferences", owner=session["user"]["id"])
    return {"category": category, "favorite": body.favorite}


@app.get("/api/tasks/{run_id}", response_model=TaskState)
async def task_status(run_id: str, http_request: Request = None):
    return get_authorized_task(run_id, http_request)


@app.patch("/api/tasks/{run_id}", response_model=TaskState)
async def rename_task(run_id: str, request: RenameTaskRequest, http_request: Request = None):
    """Rename the user-facing session label without changing its branch or task ID."""
    state = get_authorized_task(run_id, http_request, owner_only=True)
    state.session_name = request.session_name
    save_tasks(tasks)
    return state


@app.patch("/api/tasks/{run_id}/share", response_model=TaskState)
async def share_task(run_id: str, body: TaskShareRequest, http_request: Request = None):
    """Share a conversation with one team, or make it private again with `team_id: null`."""
    session = _task_session(http_request)
    state = get_state(run_id)
    _ensure_task_access(state, session, owner_only=True)
    if session is None:
        raise HTTPException(401, "Login is required to share a conversation.")
    team_id = body.team_id
    if team_id:
        try:
            uuid.UUID(team_id)
        except ValueError as exc:
            raise HTTPException(404, "Team not found") from exc
        team = accounts.get_team(team_id)
        if not team or not team.get("is_active", True):
            raise HTTPException(404, "Team not found")
        user = session["user"]
        if not user.get("is_super_admin") and not accounts.get_membership(team_id, user.get("id")):
            raise HTTPException(403, "You can only share a conversation with a team you belong to.")
    old_team = state.shared_team_id
    state.shared_team_id = team_id
    save_tasks(tasks)
    if old_team and old_team != team_id:
        live.publish("tasks", team=old_team, key=run_id)
    return state


@app.patch("/api/tasks/{run_id}/role", response_model=TaskState)
async def set_task_role(run_id: str, request: TaskRoleRequest, http_request: Request = None):
    state = get_authorized_task(run_id, http_request, owner_only=True)
    state.role = request.role
    state.role_knowledge_path = getattr(load_role_knowledge(), request.role.value)
    save_tasks(tasks)
    return state


@app.delete("/api/tasks/{run_id}", status_code=204)
async def delete_task(run_id: str, http_request: Request = None):
    """Permanently remove a finished session from memory and saved history."""
    state = get_authorized_task(run_id, http_request, owner_only=True)
    terminal = {RunStatus.passed, RunStatus.failed, RunStatus.blocked, RunStatus.stopped}
    if state.status not in terminal:
        raise HTTPException(409, "Stop or finish the task before deleting its session")

    remaining = {task_id: task for task_id, task in tasks.items() if task_id != run_id}
    save_tasks(remaining)
    if db.is_enabled():
        db.delete_task(run_id)
    tasks.pop(run_id, None)
    task_workers.pop(run_id, None)
    _file_hashes.pop(run_id, None)
    live.publish("tasks", key=run_id, owner=state.owner_user_id, team=state.shared_team_id)


@app.get("/api/tasks/{run_id}/events")
async def task_events(run_id: str, request: Request):
    """Stream changing task snapshots so the UI can render Codex output live."""
    session = _task_session(request)
    _ensure_task_access(get_state(run_id), session)

    async def snapshots():
        previous = ""
        with live.subscribe() as sub:
            while not await request.is_disconnected():
                try:
                    state = get_authorized_task(run_id, request)
                except HTTPException:
                    return
                serialized = state.model_dump_json()
                if serialized != previous:
                    yield f"data: {serialized}\n\n"
                    previous = serialized
                if state.status in {RunStatus.passed, RunStatus.failed, RunStatus.blocked, RunStatus.stopped}:
                    return
                while batch := await sub.receive():
                    if any(c.key == run_id or c.topic in {"sync", "access"} for c in batch):
                        break

    return StreamingResponse(
        snapshots(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/tasks/{run_id}/messages", response_model=TaskState, status_code=202)
async def send_message(run_id: str, request: ChatRequest, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    message = request.message.strip()
    queue_follow_up(state, message)
    return state


@app.post("/api/tasks/{run_id}/todos", response_model=TaskState)
async def add_todo(run_id: str, request: TodoRequest, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    next_order = max((todo.order for _, todo in pending_todos()), default=0) + 1
    state.todos.append(TodoItem(
        id=uuid.uuid4().hex[:12],
        content=request.content,
        project_path=request.project_path or state.project_path,
        branch=request.branch or state.branch,
        session_id=request.session_id or state.id,
        order=next_order,
        scheduled_for=request.scheduled_for,
    ))
    save_tasks(tasks)
    await advance_todo_queue(state)
    return state


@app.delete("/api/tasks/{run_id}/todos/{todo_id}", response_model=TaskState)
async def delete_todo(run_id: str, todo_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    original_count = len(state.todos)
    state.todos = [todo for todo in state.todos if todo.id != todo_id]
    if len(state.todos) == original_count:
        raise HTTPException(404, "Todo not found")
    save_tasks(tasks)
    return state


@app.post("/api/tasks/{run_id}/todos/{todo_id}/send", response_model=TaskState, status_code=202)
async def send_todo(run_id: str, todo_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    todo = next((item for item in state.todos if item.id == todo_id), None)
    if todo is None:
        raise HTTPException(404, "Todo not found")
    queue_follow_up(state, todo.content)
    discard_todo(state, todo)
    save_tasks(tasks)
    return state


@app.post("/api/tasks/{run_id}/stop", response_model=TaskState)
async def stop_task(run_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    if state.status not in {RunStatus.queued, RunStatus.running, RunStatus.testing}:
        raise HTTPException(409, "This task is not currently running")

    state.step = "Stopping agent"
    worker = task_workers.get(run_id)
    if worker is not None and not worker.done():
        worker.cancel()
        try:
            await worker
        except asyncio.CancelledError:
            pass
    if state.status in {RunStatus.queued, RunStatus.running, RunStatus.testing}:
        state.status, state.step, state.error = RunStatus.stopped, "Stopped by user", None
        state.logs.append("Run stopped by user")
    save_tasks(tasks)
    return state


@app.post("/api/tasks/{run_id}/commit")
async def commit(run_id: str, request: CommitRequest, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    try:
        result = {"ok": True, "output": await git_commit(state, request.message.strip()), "task": state}
        save_tasks(tasks)
        await advance_todo_queue(state)
        return result
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/api/tasks/{run_id}/commit-message")
async def suggest_commit_message(run_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    try:
        return {"message": await generate_commit_message(state)}
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/api/tasks/{run_id}/push")
async def push(run_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    try:
        result = {"ok": True, "output": await git_push(state), "task": state}
        save_tasks(tasks)
        return result
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/api/tasks/{run_id}/merge-request")
async def merge_request(run_id: str, http_request: Request = None):
    state = get_authorized_task(run_id, http_request)
    try:
        output = await create_merge_request(state)
        save_tasks(tasks)
        return {"ok": True, "output": output, "url": state.merge_request_url, "task": state}
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(409, str(exc)) from exc


# ===== SDLC PLATFORM API ENDPOINTS =====

# Initialize SDLC managers
sdlc_project_manager = SDLCProjectManager()
sdlc_task_manager = SDLCTaskManager()
task_discovery_service = task_discovery.TaskDiscoveryService(
    sdlc_project_manager, sdlc_task_manager, Path("data/task-discovery"), sdlc_project_manager.secrets
)


def _require_sdlc_session(request: Request) -> dict[str, Any] | None:
    """Require a login once accounts exist; keep legacy open mode otherwise."""
    if not accounts.auth_configured():
        return None
    session = (request.state.credential_session if hasattr(request.state, "credential_session")
               else accounts.current_session(request))
    if not session:
        raise HTTPException(401, "Login is required for this action.")
    return session


def _profile_store(request: Request):
    session = _require_sdlc_session(request)
    if not session:
        raise HTTPException(401, "Personal credentials require a Taskloom account")
    return personal_credentials.UserSecrets(sdlc_project_manager.secrets, session["user"]["id"])


@app.get("/api/me/git")
async def my_git_accounts(request: Request):
    store = _profile_store(request)
    lab = gitlab_integration.status(store)
    if not lab["token_saved"]:
        lab["url"] = gitlab_integration.status(sdlc_project_manager.secrets)["url"]
    return {"github": github_integration.status(store), "gitlab": lab}


@app.get("/api/me/ai-keys")
async def personal_ai_status(request: Request):
    store = _profile_store(request)
    return {name: {"token_saved": store.has("ai:" + name)}
            for name in personal_credentials.AI_KEYS}


class PersonalAIKey(BaseModel):
    token: str


@app.put("/api/me/ai-keys/{provider}")
async def save_personal_ai_key(provider: str, body: PersonalAIKey, request: Request):
    store = _profile_store(request)
    if provider not in personal_credentials.AI_KEYS:
        raise HTTPException(404, "Unknown credential")
    token = body.token.strip()
    if not token or len(token) > 8192 or not token.isascii() or not token.isprintable() or " " in token:
        raise HTTPException(400, "Invalid access token")
    store.set("ai:" + provider, token)
    return {"token_saved": True}


@app.delete("/api/me/ai-keys/{provider}")
async def delete_personal_ai_key(provider: str, request: Request):
    store = _profile_store(request)
    if provider not in personal_credentials.AI_KEYS:
        raise HTTPException(404, "Unknown credential")
    store.delete("ai:" + provider)
    return {"token_saved": False}


class PersonalGitToken(BaseModel):
    token: str
    url: str = ""


@app.put("/api/me/git/{provider}")
async def connect_my_git(provider: Literal["github", "gitlab"], body: PersonalGitToken, request: Request):
    store = _profile_store(request)
    token = body.token.strip()
    if not token or len(token) > 2048 or not token.isascii() or not token.isprintable() or " " in token:
        raise HTTPException(400, "Invalid access token")
    try:
        if provider == "github":
            return await github_integration.connect(store, token)
        base = gitlab_integration.status(sdlc_project_manager.secrets)["url"]
        if gitlab_integration.instance_url(body.url) != base:
            raise HTTPException(400, "Use the configured GitLab server")
        return await gitlab_integration.connect(store, base, token)
    except (GitHubError, gitlab_integration.GitLabError) as exc:
        raise HTTPException(400, str(exc)) from exc


@app.delete("/api/me/git/{provider}")
async def disconnect_my_git(provider: Literal["github", "gitlab"], request: Request):
    store = _profile_store(request)
    integration = github_integration if provider == "github" else gitlab_integration
    store.delete(integration.CONNECTION_KEY)
    return (await my_git_accounts(request))[provider]


async def _cli_account(request: Request):
    # Background stage workers inherit this request's context when created.
    from .cli_accounts import account_scope
    session = _require_sdlc_session(request)
    if os.getenv("TASKLOOM_CLI_USERS_DIR") and not session:
        raise HTTPException(401, "Personal CLI settings require a Taskloom account")
    with account_scope(session["user"]["id"] if session else None):
        yield


def _require_team_admin(request: Request) -> dict[str, Any] | None:
    """Only a team administrator may manage SDLC projects, stages and runs."""
    if not accounts.auth_configured():
        return None
    session = accounts.current_session(request)
    if not session:
        raise HTTPException(401, "Login is required for this action.")
    if not accounts.is_team_admin(session["user"]):
        raise HTTPException(403, "Only team administrators can perform this action.")
    return session


def _project_admin(request: Request, project_id: str):
    session = _require_team_admin(request)
    if session and project_id not in session["team_admin_projects"]:
        raise HTTPException(403, "You do not manage this project.")


def _creation_team(request: Request) -> str | None:
    session = _require_team_admin(request)
    if not session:
        return None
    teams = [m["team_id"] for m in session["memberships"] if m["membership_role"] == "team_admin"]
    selected = request.headers.get("X-Taskloom-Team") or (teams[0] if len(teams) == 1 else None)
    if selected not in teams:
        raise HTTPException(403, "Select a team you manage.")
    return selected


def _stage_catalog():
    return StageCatalog.for_projects(sdlc_project_manager.data_dir)


def _validate_stage_ids(stages, previous=()):
    allowed = {row["id"] for row in _stage_catalog().active()}
    allowed.update(previous)  # Keep legacy and archived stages only in projects already using them.
    if not stages or len(set(stages)) != len(stages) or not set(stages) <= allowed:
        raise HTTPException(422, "Select distinct stages from the active catalog.")


def _validate_stage_selection(project, previous=()):
    _validate_stage_ids(project.workflow.stages, previous)
    if not sdlc_task_manager.enabled_stages(project):
        raise HTTPException(422, "Keep at least one enabled stage.")


def _save_new_project(project: SDLCProjectConfig, team_id: str | None):
    _validate_stage_selection(project)
    if sdlc_project_manager.get_project(project.id):
        raise HTTPException(409, "Project already exists.")
    if team_id and db.is_enabled():
        sdlc_project_manager.save_project(project, new_team=team_id)
        return
    sdlc_project_manager.save_project(project)
    if team_id:
        accounts._link_project(team_id, project.id)


def _require_sdlc_access(request: Request, project_id: str) -> dict[str, Any] | None:
    if not accounts.auth_configured():
        return None
    session = accounts.current_session(request)
    if not session:
        raise HTTPException(401, "Login is required for this action.")
    if not accounts.can_access_project(session["user"], project_id):
        raise HTTPException(403, "You do not have access to this project.")
    return session


async def _task_scope(request: Request, task_id: str):
    session = _require_sdlc_session(request)
    if not session:
        return
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found.")
    project_id = task.project_config_id
    if request.method == "GET":
        allowed = accounts.can_access_project(session["user"], project_id)
    else:
        allowed = (project_id in session["team_admin_projects"]
                   or accounts.can_act_on_stage(session["user"], "sdlc.transition_tasks",
                                                project_id=project_id, stage_id=task.current_stage))
    if not allowed:
        raise HTTPException(403, "Task outside your scope.")


def _require_sdlc_approval(request: Request) -> str:
    """Final SDLC approval: a team administrator session, or the legacy admin token."""
    expected = os.environ.get("TASKLOOM_ADMIN_TOKEN", "").strip()
    token = request.headers.get("X-Taskloom-Admin-Token", "")
    if expected and hmac.compare_digest(token, expected):
        return (request.headers.get("X-Taskloom-User") or "admin").strip()[:80] or "admin"
    if accounts.auth_configured():
        session = accounts.current_session(request)
        if not session:
            raise HTTPException(401, "Login is required for this action.")
        if not accounts.is_team_admin(session["user"]):
            raise HTTPException(403, "Only team administrators can approve tasks.")
        user = session["user"]
        return (user.get("display_name") or user.get("username") or "team-admin").strip()[:80] or "team-admin"
    if expected:
        raise HTTPException(403, "An administrator token is required for this action")
    return (request.headers.get("X-Taskloom-User") or "human").strip()[:80] or "human"


@app.get("/api/sdlc/stages", dependencies=[Depends(_require_sdlc_session)])
async def list_shared_stages():
    return _stage_catalog().list()


@app.get("/api/sdlc/stage-owners", dependencies=[Depends(_require_sdlc_session)])
async def list_stage_owners(request: Request, project_id: Optional[str] = None):
    """Explicit stage owners (Roles & Members -> an assignment scoped to a stage) so the UI mirrors the server."""
    session = _require_sdlc_session(request)
    project_ids = [project.id for project in sdlc_project_manager.list_projects()
                   if not session or accounts.can_access_project(session["user"], project.id)]
    if project_id:
        if session and project_id not in project_ids:
            raise HTTPException(403, "You do not have access to this project.")
        project_ids = [project_id]
    return [owner for pid in project_ids for owner in accounts.project_stage_owners(pid)]


@app.post("/api/sdlc/stages", dependencies=[Depends(accounts.require_super_admin)], status_code=201)
async def create_shared_stage(stage: StageDefinition):
    try:
        return _stage_catalog().create(stage)
    except StageConflictError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.put("/api/sdlc/stages/{stage_id}", dependencies=[Depends(accounts.require_super_admin)])
async def update_shared_stage(stage_id: str, stage: StageDefinition):
    if stage.id != stage_id:
        raise HTTPException(422, "Stage identifiers cannot change.")
    try:
        return _stage_catalog().update(stage)
    except KeyError as exc:
        raise HTTPException(404, "Stage not found.") from exc
    except StageConflictError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/sdlc/projects", response_model=list[SDLCProjectConfig])
async def list_sdlc_projects(request: Request):
    """List the SDLC projects visible to the current user."""
    session = _require_sdlc_session(request)
    projects = sdlc_project_manager.list_projects()
    if session:
        projects = [project for project in projects if accounts.can_access_project(session["user"], project.id)]
    return projects


@app.post("/api/sdlc/project-builder")
async def build_sdlc_project(body: project_builder.BuildRequest, request: Request):
    """From a free-text idea: create the stage folders, system prompts, starter files and Git repositories, and save the
    project so tasks can be given to it right away. `preview: true` only returns the plan (nothing is written)."""
    team_id = _creation_team(request)
    existing = {item.id for item in sdlc_project_manager.list_projects()}
    if body.preview:
        return project_builder.preview(body, existing)
    try:
        return await project_builder.build(body, existing, lambda project: _save_new_project(project, team_id))
    except project_builder.BuildError as exc:
        raise HTTPException(409, str(exc)) from exc
    except (OSError, RuntimeError) as exc:
        raise HTTPException(500, f"Could not build the project: {exc}") from exc


@app.post("/api/sdlc/agent-settings/{stage}/suggestions")
async def suggest_agent_settings(stage: str, project: SDLCProjectConfig, request: Request):
    """Inspect an unsaved stage configuration without preparing or changing its repository."""
    _require_team_admin(request)
    agent = project.agents.get(stage)
    if not agent:
        raise HTTPException(404, "عامل این مرحله پیدا نشد.")
    folder_path = project.stage_path(stage).strip()
    if not folder_path:
        raise HTTPException(400, "مسیر پروژه یا ریپوی این مرحله را مشخص کنید.")
    repo = project.stage_repository(stage)
    try:
        folder = Path(folder_path).expanduser().resolve()
        if repo.mode != RepositoryMode.none and repo.url:
            if repo.provider == GitProvider.gitlab:
                token = gitlab_integration.token_for(sdlc_project_manager.secrets, repo.gitlab_url)
            else:
                token = repo.github_token
                saved = sdlc_project_manager.get_project(project.id)
                if not token and not repo.clear_token and saved:
                    saved_repo = saved.stage_repository(stage)
                    if saved_repo.provider == GitProvider.github and saved_repo.url == repo.url:
                        token = sdlc_project_manager.github_token(project.id, stage)
                token = resolve_token(token or github_integration.token_for(sdlc_project_manager.secrets))
            source = await agent_settings_suggestions.remote_source(repo, token, stage)
        else:
            if not folder.is_dir():
                raise HTTPException(400, "پوشهٔ پروژه پیدا نشد. مسیر محلی یا ریپوی این مرحله را بررسی کنید.")
            source = await agent_settings_suggestions.local_source(folder, stage)
    except (GitHubError, gitlab_integration.GitLabError, agent_settings_suggestions.SuggestionError) as exc:
        raise HTTPException(400, str(exc)) from exc
    except (OSError, ValueError, RuntimeError) as exc:
        raise HTTPException(400, "خواندن فایل‌های پروژه ممکن نبود.") from exc
    return agent_settings_suggestions.suggest(folder, source, stage, agent.stage_name or stage, project.name)


@app.get("/api/sdlc/projects/{project_id}", response_model=SDLCProjectConfig)
async def get_sdlc_project(project_id: str, request: Request):
    """Get SDLC project configuration by ID"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"SDLC project {project_id} not found")
    _require_sdlc_access(request, project_id)
    return project


@app.post("/api/sdlc/projects", response_model=SDLCProjectConfig)
async def create_sdlc_project(project: SDLCProjectConfig, request: Request):
    """Create new SDLC project configuration"""
    team_id = _creation_team(request)
    # Check if project already exists
    existing = sdlc_project_manager.get_project(project.id)
    if existing:
        raise HTTPException(409, f"Project {project.id} already exists. Use PUT to update.")
    validate_review_settings(project, request)
    
    try:
        _save_new_project(project, team_id)
        return project
    except RuntimeError as exc:
        raise HTTPException(500, str(exc)) from exc


@app.put("/api/sdlc/projects/{project_id}", response_model=SDLCProjectConfig)
async def update_sdlc_project(project_id: str, project: SDLCProjectConfig, request: Request):
    """Update existing SDLC project configuration"""
    _project_admin(request, project_id)
    # Verify project exists
    existing = sdlc_project_manager.get_project(project_id)
    if not existing:
        raise HTTPException(404, f"Project {project_id} not found")
    
    # Ensure ID consistency
    if project.id != project_id:
        raise HTTPException(400, "Project ID cannot be changed")
    _validate_stage_selection(project, existing.workflow.stages)
    validate_review_settings(project, request, existing.workflow)
    if sdlc_task_manager.enabled_stages(project) != sdlc_task_manager.enabled_stages(existing):
        enabled = sdlc_task_manager.enabled_stages(project)
        for task in await sdlc_task_manager.list_tasks(project_filter=project_id):
            if task.sdlc_status in (SDLCStatus.done, SDLCStatus.pending_approval):
                continue
            if task.stage_review or task.current_stage and task.current_stage not in enabled:
                raise HTTPException(409, "Finish the current task stage and its review before removing it")
            if task.sdlc_status == SDLCStatus.stage_completed and not sdlc_task_manager.remaining_stages(task, project):
                raise HTTPException(409, "A task awaiting handoff still needs a destination")

    try:
        sdlc_project_manager.save_project(project)
        return project
    except RuntimeError as exc:
        raise HTTPException(500, str(exc)) from exc


@app.get("/api/sdlc/projects/{project_id}/tasks/count")
async def count_sdlc_project_tasks(project_id: str, request: Request):
    """How many tasks a project delete would remove (shown in the confirmation dialog)."""
    _require_sdlc_access(request, project_id)
    return {"count": len(await sdlc_task_manager.project_task_ids(project_id))}


@app.delete("/api/sdlc/projects/{project_id}")
async def delete_sdlc_project(project_id: str, request: Request):
    """Delete an SDLC project together with its tasks and their inbox items.

    Nothing is deleted while one of the project's tasks is running. Git repositories and their
    sdlc/<task-id> branches are left untouched."""
    _project_admin(request, project_id)
    if not sdlc_project_manager.get_project(project_id):
        raise HTTPException(404, f"SDLC project {project_id} not found")
    try:
        deleted = await sdlc_task_manager.delete_project_tasks(project_id)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    run_processes.stop_project(project_id)
    sdlc_project_manager.delete_project(project_id)
    return {"project_id": project_id, "deleted_tasks": deleted}


def _stage_folder(project_id: str, stage: str) -> tuple[SDLCProjectConfig, Path]:
    project = sdlc_project_manager.get_project(project_id)
    if not project or stage not in project.agents:
        raise HTTPException(404, f"Project {project_id} or its agent {stage} not found")
    folder = project.stage_path(stage)
    if not folder or not Path(folder).expanduser().is_dir():
        raise HTTPException(400, f"The {stage} stage's folder does not exist: {folder or '(no project path set)'}")
    return project, Path(folder).expanduser().resolve()


async def _run_target(project_id: str, stage: str, task_id: str = ""):
    project, folder = _stage_folder(project_id, stage)
    if task_id:
        if not task_id[0].isalnum() or any(not c.isalnum() and c not in "-_." for c in task_id):
            raise HTTPException(400, "Invalid task id")
        task = await sdlc_task_manager.load_task(task_id)
        if not task or task.project_config_id != project_id:
            raise HTTPException(404, "Task not found in this project")
        root = await git_root(folder)
        repo = task.repos.get(repo_key(task, root, stage)) if root else None
        if not repo or not repo.worktree_path:
            raise HTTPException(409, "This task has no isolated worktree for this stage")
        tree = Path(repo.worktree_path).resolve()
        registered = await _worktree_of(GitRepo(root), repo.branch)
        if (not registered or registered.resolve() != tree or tree == root or not tree.is_dir()
                or await git_root(tree) != tree):
            raise HTTPException(409, "The selected task worktree is missing or on a different branch")
        folder = (tree / folder.relative_to(root)).resolve()
        if not folder.is_relative_to(tree) or not folder.is_dir():
            raise HTTPException(409, "Stage folder is missing from this worktree")
    branch = await _current_branch(folder)
    code, head = await command(["git", "rev-parse", "--verify", "HEAD"], folder)
    if task_id and (code or branch != repo.branch):
        raise HTTPException(409, "Task branch changed. Refresh the run target.")
    return project, folder, {"task_id": task_id, "branch": branch, "commit": head.strip() if not code else ""}


@app.get("/api/sdlc/projects/{project_id}/agents/{stage}/run/target")
async def stage_run_target(project_id: str, stage: str, request: Request, task_id: str = ""):
    _project_admin(request, project_id)
    _, folder, target = await _run_target(project_id, stage, task_id)
    return {**target, "cwd": str(folder)}


@app.exception_handler(run_ports.RunConflict)
async def run_conflict(_: Request, exc: run_ports.RunConflict):
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.get("/api/sdlc/projects/{project_id}/agents/{stage}/workspace")
async def stage_workspace(project_id: str, stage: str, request: Request):
    _project_admin(request, project_id)
    _, folder = _stage_folder(project_id, stage)
    return {"path": str(folder)}


class WorkspaceOpenRequest(BaseModel):
    target: workspace_launcher.WorkspaceTarget


@app.post("/api/sdlc/projects/{project_id}/agents/{stage}/workspace/open")
async def open_stage_workspace(project_id: str, stage: str, body: WorkspaceOpenRequest, request: Request):
    _project_admin(request, project_id)
    if not request.client or request.client.host not in {"127.0.0.1", "::1"}:
        raise HTTPException(403, "باز کردن پوشه یا ویرایشگر از اتصال محلی Taskloom در دسترس است.")
    _, folder = _stage_folder(project_id, stage)
    try:
        await asyncio.to_thread(workspace_launcher.open_workspace, folder, body.target)
    except FileNotFoundError as exc:
        if editor := workspace_launcher.EDITOR_NAMES.get(body.target):
            raise HTTPException(404, f"{editor} روی این سیستم پیدا نشد.") from exc
        raise HTTPException(404, "پوشه یا برنامهٔ مدیریت فایل پیدا نشد.") from exc
    except OSError as exc:
        raise HTTPException(500, "باز کردن پوشه یا ویرایشگر ممکن نبود.") from exc
    return {"path": str(folder)}


class RunStartRequest(BaseModel):
    task_id: str = Field(default="", max_length=100)
    expected_branch: str | None = None
    expected_commit: str | None = None
    mode: Optional[str] = None  # "test" | "real": let Claude Code follow the guide; None: the plain run command


class RunGuideRequest(BaseModel):
    content: str


@app.get("/api/sdlc/projects/{project_id}/agents/{stage}/run-guide")
async def get_run_guides(project_id: str, stage: str, request: Request):
    """The stage's RUN_TEST.md / RUN_REAL.md (a starter template where the file does not exist yet)."""
    _project_admin(request, project_id)
    _, folder = _stage_folder(project_id, stage)
    return {"folder": str(folder), "guides": run_guides.read_guides(folder, stage)}


@app.put("/api/sdlc/projects/{project_id}/agents/{stage}/run-guide/{mode}")
async def save_run_guide(project_id: str, stage: str, mode: str, body: RunGuideRequest, request: Request):
    _project_admin(request, project_id)
    if mode not in run_guides.GUIDE_FILES:
        raise HTTPException(400, "mode must be 'test' or 'real'")
    _, folder = _stage_folder(project_id, stage)
    run_guides.write_guide(folder, mode, body.content)
    return {"file": run_guides.GUIDE_FILES[mode], "saved": True}


@app.get("/api/sdlc/projects/{project_id}/run")
async def sdlc_run_overview(project_id: str, request: Request, details: bool = False):
    """Which stages of a project are running their run command right now."""
    _project_admin(request, project_id)
    if details:
        return {"stages": run_processes.project_status(project_id)}
    return {"running": run_processes.running_stages(project_id)}


@app.post("/api/sdlc/projects/{project_id}/agents/{stage}/run/start")
async def start_stage_run(project_id: str, stage: str, request: Request, body: Optional[RunStartRequest] = None):
    _project_admin(request, project_id)
    body = body or RunStartRequest()
    mode = body.mode
    if mode in run_guides.GUIDE_FILES and body.task_id:
        raise HTTPException(400, "Run guides use the project workspace")
    if (project_id, stage) in _preparing_repositories:
        raise HTTPException(409, "This stage is being prepared")
    try:
        project, folder, target = await _run_target(project_id, stage, body.task_id)
        if (project_id, stage) in _preparing_repositories:
            raise HTTPException(409, "This stage is being prepared")
        if ((body.expected_branch is not None and body.expected_branch != target["branch"])
                or (body.expected_commit is not None and body.expected_commit != target["commit"])):
            raise HTTPException(409, "Branch or commit changed. Refresh the run target.")
        if mode is None:
            cmd = project.agents[stage].run_command.strip()
            if not cmd:
                raise HTTPException(400, f"The {stage} stage has no run command")
            return run_processes.start(project_id, stage, cmd, str(folder), target)
        if mode == "setup":
            cmd = project.agents[stage].setup_command.strip()
            if not cmd:
                raise HTTPException(400, f"The {stage} stage has no install command; set one in the project settings")
            return run_processes.start_process(project_id, stage, lambda key: run_processes.RunProcess(
                key, cmd, cmd, str(folder), mode="setup", target=target))
        if mode not in run_guides.GUIDE_FILES:
            raise HTTPException(400, "mode must be 'test', 'real' or 'setup'")
        guide = run_guides.guide_path(folder, mode)
        if not guide.is_file() or not guide.read_text(encoding="utf-8", errors="replace").strip():
            raise HTTPException(400, f"Write and save {guide.name} first")
        try:
            executable = agent_executable(AgentType.claude)
        except RuntimeError as exc:
            raise HTTPException(400, str(exc)) from exc
        pid_file = Path("data/run-pids") / f"{project_id}-{stage}.pids"
        prompt = run_guides.build_run_prompt(mode, stage, project.name, folder, pid_file.resolve())
        args = [executable, "--print", "--verbose", "--output-format", "stream-json",
                "--permission-mode", "acceptEdits", "--allowedTools", "Bash", "Read", "Edit", "Write"]
        return run_processes.start_process(project_id, stage, lambda key: run_processes.RunProcess(
            key, f"{guide.name} (Claude Code)", args, str(folder), mode=mode, stdin_text=prompt,
            pid_file=pid_file.resolve(), formatter=run_processes.format_claude_event, target=target))
    except OSError as exc:
        raise HTTPException(400, f"Could not start the command: {exc}") from exc


class ProcessInput(BaseModel):
    started_at: str = Field(min_length=1, max_length=64)
    line: str = Field(max_length=1024, pattern=r"^[^\r\n\x00]*$")


@app.post("/api/sdlc/projects/{project_id}/agents/{stage}/run/input")
async def stage_run_input(project_id: str, stage: str, body: ProcessInput, request: Request):
    _project_admin(request, project_id)
    try:
        await asyncio.to_thread(run_processes.send_line, project_id, stage, body.started_at, body.line)
    except (OSError, ValueError):
        raise HTTPException(409, "این پردازش دیگر ورودی دریافت نمی‌کند.") from None
    return {"ok": True}


@app.post("/api/sdlc/projects/{project_id}/agents/{stage}/run/stop")
async def stop_stage_run(project_id: str, stage: str, request: Request, started_at: str | None = None):
    _project_admin(request, project_id)
    try:
        return await asyncio.to_thread(run_processes.stop, project_id, stage, started_at)
    except ValueError:
        raise HTTPException(409, "پردازش تغییر کرده است.") from None


@app.get("/api/sdlc/projects/{project_id}/agents/{stage}/run")
async def stage_run_status(project_id: str, stage: str, request: Request):
    _project_admin(request, project_id)
    return run_processes.status(project_id, stage)


@app.delete("/api/sdlc/tasks/{task_id}")
async def delete_sdlc_task(task_id: str, request: Request):
    """Delete one SDLC task and its inbox items."""
    session = _require_sdlc_session(request)
    if session:
        task = await sdlc_task_manager.load_task(task_id)
        if not task:
            raise HTTPException(404, f"SDLC task {task_id} not found")
        if not accounts.can_act_on_stage(
            session["user"], "sdlc.transition_tasks", project_id=task.project_config_id, stage_id=task.current_stage
        ):
            raise HTTPException(403, "You do not have permission to delete this task.")
    try:
        if not await sdlc_task_manager.delete_task(task_id):
            raise HTTPException(404, f"SDLC task {task_id} not found")
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    live.publish("sdlc", project=task.project_config_id if session else "")
    return {"task_id": task_id, "deleted": True}


@app.get("/api/sdlc/tasks", response_model=list[SDLCTask])
async def list_sdlc_tasks(
    request: Request,
    status: Optional[str] = None,
    project: Optional[str] = None
):
    """List SDLC tasks with optional filters"""
    session = _require_sdlc_session(request)
    tasks = await sdlc_task_manager.list_tasks(status_filter=status, project_filter=project)
    if session:
        tasks = [task for task in tasks if accounts.can_access_project(session["user"], task.project_config_id)]
    return tasks


@app.get("/api/sdlc/tasks/{task_id}", response_model=SDLCTask)
async def get_sdlc_task(task_id: str, request: Request):
    """Get SDLC task by ID"""
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, f"SDLC task {task_id} not found")
    _require_sdlc_access(request, task.project_config_id)
    return sdlc_task_manager.with_live_output(task)


@app.get("/api/sdlc/tasks/{task_id}/results/{stage}/changes/{index}")
async def get_sdlc_change(task_id: str, stage: str, index: int, request: Request):
    """Serve only a recorded change from a task visible to this user."""
    from .sdlc_diff import comparison

    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    _require_sdlc_access(request, task.project_config_id)
    result = task.agent_results.get(stage)
    if not result or not 0 <= index < len(result.changes):
        raise HTTPException(404, "Change not found")
    change = result.changes[index]
    project = None if change.diff_snapshot else sdlc_task_manager.load_project(task.project_config_id)
    payload = await asyncio.to_thread(comparison, task, stage, change, project)
    return JSONResponse(payload, headers={"Cache-Control": "private, no-store"})


@app.post("/api/sdlc/tasks", response_model=SDLCTask, status_code=202)
async def create_sdlc_task(body: SDLCTaskRequest, request: Request):
    """Create a new SDLC task and enqueue it for analysis"""
    session = _require_sdlc_session(request)
    if session:
        user = session["user"]
        if not accounts.can_access_project(user, body.project_id):
            raise HTTPException(403, "You do not have access to this project.")
        if body.project_id not in accounts.analyst_projects(session):
            raise HTTPException(403, "You do not have permission to create tasks in this project.")
    if sdlc_task_manager.read_only and not sdlc_task_manager.claim_data_dir():
        raise HTTPException(
            503,
            "Another Taskloom server owns data/tasks. Create SDLC tasks from the server that owns this data directory."
        )
    project = sdlc_project_manager.get_project(body.project_id)
    if not project:
        raise HTTPException(404, f"Project {body.project_id} not found")

    if not project.sdlc_enabled:
        raise HTTPException(400, f"Project {body.project_id} does not have SDLC enabled")
    active_stages = sdlc_task_manager.enabled_stages(project)
    if not active_stages:
        raise HTTPException(400, "پروژه هیچ مرحلهٔ اجرایی فعالی ندارد.")

    task_uuid = uuid.uuid4().hex
    sdlc_task_id = sdlc_task_manager.next_task_id("SDLC")  # SDLC-1001, ...: also the task's Git branch
    base_task_state = TaskState(
        id=task_uuid[:12],
        task_id=sdlc_task_id,
        session_name=body.title[:100],
        project_path=project.stage_path(active_stages[0]) or "",
        branch=sdlc_task_id,
        base_branch=SANDBOX,
        guide_paths=[],
        role="analyst",
        role_knowledge_path="",
        test_command=None,
        test_working_directory=None,
        test_setup_enabled=False,
        auto_commit=False,
        auto_generate_commit_message=False,
        auto_push=False,
        auto_merge_request=False,
        test_setup_output="",
        mcp_server_name=None,
        mcp_failure_mode=McpFailureMode.warning,
        mcp_status="not_configured",
        mcp_message="",
        git_provider=GitProvider.auto,
        agent_type=AgentType.codex,
        status=RunStatus.queued,
        step="SDLC task created",
        logs=[],
        live_output="",
        live_response="",
        summary=body.description[:1000],
        diff="",
        changed_files=[],
        test_output="",
        commit_message="",
        error=None,
        committed=False,
        pushed=False,
        merge_request_url="",
        codex_thread_id="",
        messages=[ChatMessage(role="user", content=body.description)],
        todos=[]
    )

    try:
        task = await sdlc_task_manager.create_task(body, project, base_task_state)
        return task
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(500, f"Failed to create SDLC task: {exc}") from exc


class StageCommentRequest(BaseModel):
    stage: str
    body: str = Field(min_length=1, max_length=8000)
    jira: bool = False


@app.post("/api/sdlc/tasks/{task_id}/comments", response_model=SDLCTask)
async def comment_on_stage(task_id: str, body: StageCommentRequest, request: Request):
    from .models import StageComment

    session = _require_sdlc_session(request)
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found.")
    if session and not accounts.can_act_on_stage(session["user"], "sdlc.view",
                                                 project_id=task.project_config_id, stage_id=body.stage):
        raise HTTPException(403, "You cannot comment for this stage.")
    result = task.agent_results.get(body.stage)
    if not body.body.strip() or not result or result.status != "completed" or body.stage == "analysis_consult":
        raise HTTPException(422, "Choose a completed stage and enter a comment.")
    author = session["user"]["username"] if session else require_admin(request)
    comment = StageComment(stage=body.stage, author=author, body=body.body.strip(), jira=body.jira)
    if body.jira:
        try:
            await jira_integration.add_comment(personal_credentials.active() or sdlc_project_manager.secrets,
                                               task.jira_issue_key, task.jira_issue_url,
                                               f"[{body.stage}] {author}\n{comment.body}")
        except jira_integration.JiraError as exc:
            raise discovery_http_error(exc) from exc

    def append(latest):
        latest.stage_comments.append(comment)
        latest.updated_at = comment.created_at

    updated = await sdlc_task_manager.update_task(task_id, append)
    if updated is None:
        raise HTTPException(404, "Task not found.")
    return updated


@app.post("/api/sdlc/tasks/{task_id}/transition", response_model=SDLCTask, dependencies=[Depends(_cli_account)])
async def transition_sdlc_task(task_id: str, transition: StageTransitionRequest, request: Request):
    """Transition SDLC task to next stage"""
    if task_id != transition.task_id:
        raise HTTPException(422, "Task ID in URL and body must match")
    
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, f"SDLC task {task_id} not found")
    session = _require_sdlc_session(request)
    if session and not accounts.can_act_on_stage(
        session["user"], "sdlc.transition_tasks", project_id=task.project_config_id, stage_id=task.current_stage
    ):
        raise HTTPException(403, "You do not have permission to move this task.")
    
    if transition.model_override and not transition.force:
        raise HTTPException(422, "Model selection is only valid when starting the current stage")
    try:
        if transition.force:
            if (task.stage_review or task.part_push_failed or transition.stage != task.current_stage
                    or task.sdlc_status not in (SDLCStatus.created, SDLCStatus.failed)):
                raise HTTPException(409, "Only the current new or failed stage can be started")
            project = sdlc_task_manager.load_project(task.project_config_id)
            if project and transition.stage not in sdlc_task_manager.enabled_stages(project):
                raise HTTPException(422, "The requested stage is not enabled for this project")
            choice = transition.model_override
            if choice and not choice.inherit_from_project:
                from .providers import provider_registry, ProviderError
                try:
                    models = await provider_registry.get_provider_models(choice.provider)
                except ProviderError as exc:
                    raise HTTPException(422, "Provider is unavailable") from exc
                if not any(row.name == choice.model and getattr(row, "available", True)
                           and getattr(row, "codex_profile", "") == choice.codex_profile
                           and (not choice.reasoning_effort or choice.reasoning_effort in getattr(row, "reasoning_efforts", ()))
                           for row in models):
                    raise HTTPException(422, "Model, profile or reasoning effort is unavailable")
            if choice is None:
                await sdlc_task_manager.execute_stage(task_id, transition.stage)
            else:
                await sdlc_task_manager.execute_stage(task_id, transition.stage, model_override=choice)
        elif task.sdlc_status == SDLCStatus.stage_completed:
            actor = session["user"]["id"] if session else "human"
            return await sdlc_task_manager.handoff(task_id, task.current_stage, transition.stage, actor)
        else:
            success = await sdlc_task_manager.transition_to_next_stage(task_id)
            if not success:
                raise HTTPException(400, "Cannot transition task to next stage")
        
        # Return updated task
        updated_task = await sdlc_task_manager.load_task(task_id)
        return updated_task
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(500, f"Failed to transition task: {exc}") from exc


class SendBackRequest(BaseModel):
    feedback: str


@app.post("/api/sdlc/tasks/{task_id}/send-back", response_model=SDLCTask)
async def send_back_sdlc_task(task_id: str, body: SendBackRequest, request: Request):
    """A human wrote that something is wrong: the analyst runs again with that opinion and the human re-approves."""
    actor = (request.headers.get("X-Taskloom-User") or "human").strip()[:80] or "human"
    session = _require_sdlc_session(request)
    if session:
        task = await sdlc_task_manager.load_task(task_id)
        if not task:
            raise HTTPException(404, f"SDLC task {task_id} not found")
        if not accounts.can_act_on_stage(
            session["user"], "sdlc.transition_tasks", project_id=task.project_config_id, stage_id=task.current_stage
        ):
            raise HTTPException(403, "You do not have permission to send this task back.")
    try:
        return await sdlc_task_manager.send_back_to_analysis(task_id, body.feedback, actor)
    except ValueError as exc:
        raise HTTPException(404 if "not found" in str(exc) else 409, str(exc)) from exc


def require_admin(request: Request) -> str:
    """Check the optional legacy token in addition to account permissions."""
    expected = os.environ.get("TASKLOOM_ADMIN_TOKEN", "").strip()
    if expected and not hmac.compare_digest(request.headers.get("X-Taskloom-Admin-Token", ""), expected):
        raise HTTPException(403, "An administrator token is required for this action")
    if username := getattr(request.state, "git_username", None):
        return str(username)
    return (request.headers.get("X-Taskloom-User") or "admin").strip()[:80] or "admin"


def review_members() -> ReviewMembers:
    configured = os.getenv("TASKLOOM_REVIEW_MEMBERS_PATH")
    path = Path(configured).expanduser() if configured else sdlc_project_manager.data_dir.parent / "review-members.json"
    return ReviewMembers(path)


def validate_review_settings(project: SDLCProjectConfig, request: Request,
                             previous: ProjectWorkflowConfig | None = None) -> None:
    previous = previous or ProjectWorkflowConfig()
    workflow = project.workflow
    for stage, role in workflow.stage_review_roles.items():
        if stage not in sdlc_task_manager.enabled_stages(project) or role not in workflow.review_role_members:
            raise HTTPException(422, f"Stage {stage} must be enabled and have a reviewer assigned to role {role}")
    if (workflow.stage_review_roles == previous.stage_review_roles
            and workflow.review_role_members == previous.review_role_members):
        return
    require_admin(request)
    active_roles = {row["id"] for row in _stage_catalog().active()}
    roles = active_roles.union(previous.review_role_members)
    for stage, role in workflow.stage_review_roles.items():
        if role not in active_roles and previous.stage_review_roles.get(stage) != role:
            raise HTTPException(422, "Select an active reviewer role.")
    session = _require_team_admin(request)
    reviewers = review_members().list()
    if session:
        team = accounts._project_team(project.id) or _creation_team(request)
        users = {u["user_id"] for u in accounts._team_members(team) if u.get("is_active")}
        reviewers = [r for r in reviewers if r.get("user_id") in users]
    members = {row["id"] for row in reviewers}
    for role, member in workflow.review_role_members.items():
        if role not in roles or member not in members:
            raise HTTPException(422, "Each reviewer role must refer to an existing role and member")


@app.get("/api/sdlc/review-members")
async def list_review_members(request: Request):
    session = _require_team_admin(request)
    members = review_members().list()
    if not session:
        return members
    users = {u["user_id"] for m in session["memberships"] if m["membership_role"] == "team_admin"
             for u in accounts._team_members(m["team_id"]) if u.get("is_active")}
    return [m for m in members if m.get("user_id") in users]


@app.post("/api/sdlc/review-members", status_code=201)
async def create_review_member(request: Request, body: ReviewMemberName, _: str = Depends(require_admin)):
    if _require_team_admin(request):
        raise HTTPException(403, "Use team accounts for reviewers.")
    try:
        return review_members().create(body.name)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


def _token_reviewer(request: Request) -> dict | None:
    reviewer_token = request.headers.get("X-Taskloom-Reviewer-Token", "")
    return review_members().authenticate(reviewer_token) if reviewer_token else None


def _session_review_member(session: dict) -> dict:
    return accounts.review_member_for_user(session["user"]["id"]) or accounts.ensure_review_identity(session["user"])


def _can_answer_review(session: dict | None, project_id: str, stage_id: str) -> bool:
    return bool(session and accounts.can_act_on_stage(
        session["user"], "human_review.respond", project_id=project_id, stage_id=stage_id,
    ))


def require_reviewer(request: Request) -> dict:
    session = accounts.current_session(request)
    if session and accounts.has_permission(session["user"], "human_review.respond", any_scope=True):
        return _session_review_member(session)
    member = _token_reviewer(request)
    if member:
        return member
    if session:
        raise HTTPException(403, "شما مجوز پاسخ به بازبینی مراحل را ندارید.")
    raise HTTPException(401, "برای مشاهدهٔ بازبینی‌ها باید وارد شوید یا کلید بازبینی معتبر وارد کنید.")


@app.get("/api/sdlc/reviews")
async def list_stage_reviews(request: Request, member: dict = Depends(require_reviewer)):
    session = accounts.current_session(request)
    token_member = _token_reviewer(request)
    tasks = await sdlc_task_manager.list_tasks("human_review")
    rows = []
    for task in tasks:
        review = task.stage_review
        if not review or review.decision != "pending":
            continue
        assigned_to_token = token_member is not None and review.member_id == token_member["id"]
        if not assigned_to_token and not _can_answer_review(session, task.project_config_id, review.stage):
            continue
        rows.append({
            "id": task.base_task.task_id, "project_id": task.project_config_id, "title": task.title,
            "review": review,
        })
    return {"member": member, "tasks": rows}


class StageReviewDecision(BaseModel):
    decision: Literal["approve", "revise"]
    feedback: str = ""


@app.post("/api/sdlc/tasks/{task_id}/reviews/{review_id}", response_model=SDLCTask)
async def decide_stage_review(task_id: str, review_id: str, body: StageReviewDecision,
                              request: Request, member: dict = Depends(require_reviewer)):
    feedback = body.feedback.strip()
    session = accounts.current_session(request)
    token_member = _token_reviewer(request)
    latest = await sdlc_task_manager.load_task(task_id)
    if not latest:
        raise HTTPException(404, "Task not found")
    review = latest.stage_review
    pending = bool(review and review.id == review_id and review.decision == "pending")
    identity_allowed = bool(pending and token_member is not None and review.member_id == token_member["id"])
    session_allowed = bool(pending and _can_answer_review(session, latest.project_config_id, review.stage))
    if pending and not identity_allowed and not session_allowed:
        raise HTTPException(403, "شما به بازبینی این مرحله دسترسی ندارید.")
    decision_member = token_member if identity_allowed else member
    actor = decision_member["name"]
    if session_allowed and session:
        actor = session["user"].get("display_name") or session["user"].get("username") or actor
    if len(feedback) > sdlc_task_manager.MAX_FEEDBACK_CHARS or (body.decision == "revise" and not feedback):
        raise HTTPException(422, "A request for changes requires feedback of 1–4000 characters")
    try:
        task = await sdlc_task_manager.decide_stage_review(
            task_id, review_id, decision_member["id"], actor, body.decision, feedback,
            allow_any_member=session_allowed,
        )
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    if not task:
        raise HTTPException(404, "Task not found")
    return task


@app.exception_handler(gitlab_integration.GitLabError)
async def gitlab_error_handler(request: Request, exc: gitlab_integration.GitLabError):
    status = 503 if isinstance(exc, gitlab_integration.GitLabStorageError) else 400
    return JSONResponse(status_code=status, content={"detail": str(exc)})


class GitLabConnectionRequest(BaseModel):
    url: str = gitlab_integration.DEFAULT_URL
    token: str = ""


@app.get("/api/integrations/gitlab", dependencies=[Depends(_require_team_admin)])
async def gitlab_connection_status():
    return gitlab_integration.status(sdlc_project_manager.secrets)


@app.put("/api/integrations/gitlab", dependencies=[Depends(_require_team_admin)])
async def save_gitlab_connection(body: GitLabConnectionRequest, _: str = Depends(require_admin)):
    return await gitlab_integration.connect(sdlc_project_manager.secrets, body.url, body.token)


@app.delete("/api/integrations/gitlab", dependencies=[Depends(_require_team_admin)])
async def delete_gitlab_connection(_: str = Depends(require_admin)):
    sdlc_project_manager.secrets.delete(gitlab_integration.CONNECTION_KEY)
    return gitlab_integration.status(sdlc_project_manager.secrets)


class GitHubConnectionRequest(BaseModel):
    token: str = ""


@app.get("/api/integrations/github", dependencies=[Depends(_require_team_admin)])
async def github_connection_status():
    return github_integration.status(sdlc_project_manager.secrets)


@app.put("/api/integrations/github", dependencies=[Depends(_require_team_admin)])
async def save_github_connection(body: GitHubConnectionRequest, _: str = Depends(require_admin)):
    try:
        return await github_integration.connect(sdlc_project_manager.secrets, body.token)
    except GitHubError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.delete("/api/integrations/github", dependencies=[Depends(_require_team_admin)])
async def delete_github_connection(_: str = Depends(require_admin)):
    sdlc_project_manager.secrets.delete(github_integration.CONNECTION_KEY)
    return github_integration.status(sdlc_project_manager.secrets)


@app.get("/api/integrations/gitlab/projects", dependencies=[Depends(_require_team_admin)])
async def gitlab_projects(search: str = Query("", max_length=200), page: int = Query(1, ge=1)):
    return await gitlab_integration.projects(sdlc_project_manager.secrets, search, page)


@app.get("/api/integrations/gitlab/projects/{project_id}/branches", dependencies=[Depends(_require_team_admin)])
async def gitlab_branches(project_id: int, search: str = Query("", max_length=200), page: int = Query(1, ge=1)):
    if project_id < 1:
        raise HTTPException(400, "Invalid GitLab project ID")
    return await gitlab_integration.branches(sdlc_project_manager.secrets, project_id, search, page)


def discovery_http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, DiscoveryNotFound):
        return HTTPException(404, str(exc))
    if isinstance(exc, DiscoveryConflict):
        return HTTPException(409, str(exc))
    return HTTPException(400, str(exc))


@app.get("/api/integrations/jira", dependencies=[Depends(_require_sdlc_session)])
async def jira_connection_status(verify: bool = Query(False)):
    if verify:
        return await task_discovery_service.jira_status_verified()
    return task_discovery_service.jira_status()


def _jira_writer(request: Request):
    # Only the legacy single-user connection is shared and subject to the legacy admin token.
    if not _require_sdlc_session(request):
        require_admin(request)


@app.put("/api/integrations/jira", dependencies=[Depends(_jira_writer)])
async def save_jira_connection(body: JiraConnectRequest):
    try:
        username = body.username or body.email
        secret = body.secret or body.token
        return await task_discovery_service.save_jira_connection(body.url, username, secret, body.auth_mode)
    except jira_integration.JiraError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.delete("/api/integrations/jira", dependencies=[Depends(_jira_writer)])
async def delete_jira_connection():
    return task_discovery_service.clear_jira_connection()


@app.get("/api/integrations/jira/projects", dependencies=[Depends(_require_sdlc_session)])
async def jira_projects(search: str = Query("", max_length=200)):
    try:
        return await task_discovery_service.jira_projects(search)
    except jira_integration.JiraError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/api/integrations/jira/projects/{project_key}/issue-types", dependencies=[Depends(_require_sdlc_session)])
async def jira_issue_types(project_key: str):
    try:
        return await task_discovery_service.jira_issue_types(project_key)
    except jira_integration.JiraError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/api/integrations/jira/issues", dependencies=[Depends(_require_sdlc_session)])
async def jira_issues(
    query: str = Query("", max_length=500),
    jql: str = Query("", max_length=4000),
    start_at: int = Query(0, ge=0),
    max_results: int = Query(25, ge=1, le=50),
):
    try:
        return await task_discovery_service.jira_search(query, jql, start_at, max_results)
    except jira_integration.JiraError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/api/integrations/jira/issues/{key}", dependencies=[Depends(_require_sdlc_session)])
async def jira_issue(key: str):
    try:
        return await task_discovery_service.jira_issue(key)
    except jira_integration.JiraError as exc:
        raise HTTPException(400, str(exc)) from exc


def _discovery_owner(request: Request, project_id: str) -> str:
    session = _require_sdlc_access(request, project_id)
    if not session:
        return ""
    return session["user"]["id"]


@app.get("/api/task-discovery/projects")
async def discovery_projects(request: Request):
    projects = await list_sdlc_projects(request)
    session = _require_sdlc_session(request)
    allowed = accounts.analyst_projects(session) if session else None
    return [{**project.model_dump(), "can_create_task": allowed is None or project.id in allowed}
            for project in projects]


def _check_discovery(request: Request, session_id: str):
    _require_sdlc_session(request)
    try:
        draft = task_discovery_service.load(session_id)
    except task_discovery.DiscoveryError as exc:
        raise discovery_http_error(exc) from exc
    if draft.owner_user_id != _discovery_owner(request, draft.project_id):
        raise HTTPException(403, "Private draft.")
    return draft


def _require_analyst(request: Request, draft=Depends(_check_discovery)):
    session = _require_sdlc_session(request)
    if session and draft.project_id not in accounts.analyst_projects(session):
        raise HTTPException(403, "Only an analyst assigned to this project can create tasks.")


@app.get("/api/task-discovery/sessions")
async def discovery_history(request: Request, project_id: str, archived: bool = False):
    owner = _discovery_owner(request, project_id)
    return task_discovery_service.store.history(owner, project_id, archived=archived)


@app.post("/api/task-discovery/sessions", response_model=TaskDiscoverySession, status_code=201)
async def create_discovery_session(request: Request, body: CreateDiscoverySessionRequest):
    owner = _discovery_owner(request, body.project_id)
    try:
        return task_discovery_service.create_session(body, owner=owner)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.get("/api/task-discovery/projects/{project_id}/sources")
async def get_discovery_project_sources(request: Request, project_id: str):
    _discovery_owner(request, project_id)
    try:
        return task_discovery_service.project_sources(project_id)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.get("/api/task-discovery/sessions/{session_id}", dependencies=[Depends(_check_discovery), Depends(_cli_account)], response_model=TaskDiscoverySession)
async def get_discovery_session(session_id: str):
    try:
        return task_discovery_service.load(session_id)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.put("/api/task-discovery/sessions/{session_id}/archive", dependencies=[Depends(_check_discovery)])
async def set_discovery_archive(session_id: str, body: task_discovery.DiscoveryArchiveRequest):
    try:
        draft = await task_discovery_service.set_archived(session_id, body.archived)
        return {"archived": draft.archived}
    except DiscoveryError as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/jira/select", dependencies=[Depends(_require_analyst)], response_model=TaskDiscoverySession)
async def select_discovery_jira_issue(session_id: str, body: JiraSelectRequest, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.select_jira_issue(session_id, body.key)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict, jira_integration.JiraError) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/jira/new", dependencies=[Depends(_require_analyst)], response_model=TaskDiscoverySession)
async def create_discovery_jira_issue(session_id: str, body: NewJiraRequest, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.use_new_jira_issue(session_id, body)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/jira/skip", dependencies=[Depends(_check_discovery), Depends(_cli_account)], response_model=TaskDiscoverySession)
async def skip_discovery_jira(session_id: str, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.skip_jira(session_id)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/runner", dependencies=[Depends(_check_discovery), Depends(_cli_account)], response_model=TaskDiscoverySession)
async def select_discovery_runner(session_id: str, body: RunnerSelectionRequest, _: str = Depends(require_admin)):
    try:
        return task_discovery_service.select_runner(session_id, body)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/chat/start", dependencies=[Depends(_check_discovery), Depends(_cli_account)], response_model=TaskDiscoverySession)
async def start_discovery_chat(session_id: str, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.start_chat(session_id)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/transcribe",
          dependencies=[Depends(_check_discovery), Depends(require_admin)])
async def transcribe_discovery_audio(request: Request):
    from .voice_input import transcribe
    return await transcribe(request)


@app.post("/api/task-discovery/sessions/{session_id}/speech",
          dependencies=[Depends(_check_discovery), Depends(require_admin)])
async def speak_discovery_reply(text: str = Body(embed=True, min_length=1, max_length=500)):
    from .voice_input import speak
    return await speak(text)


@app.post("/api/task-discovery/sessions/{session_id}/chat", dependencies=[Depends(_check_discovery), Depends(_cli_account)], response_model=TaskDiscoverySession)
async def chat_with_discovery_analyst(session_id: str, body: DiscoveryMessageRequest, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.chat(session_id, body.message)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/final", dependencies=[Depends(_require_analyst)], response_model=TaskDiscoverySession)
async def finalize_discovery_task(session_id: str, _: str = Depends(require_admin)):
    try:
        return await task_discovery_service.finalize(session_id)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.put("/api/task-discovery/sessions/{session_id}/draft", dependencies=[Depends(_require_analyst)], response_model=TaskDiscoverySession)
async def update_discovery_draft(session_id: str, body: DiscoveryDraftRequest, _: str = Depends(require_admin)):
    try:
        return task_discovery_service.update_draft(session_id, body)
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict) as exc:
        raise discovery_http_error(exc) from exc


@app.post("/api/task-discovery/sessions/{session_id}/approve", dependencies=[Depends(_require_analyst)], response_model=TaskDiscoverySession)
async def approve_discovery_task(session_id: str, _: str = Depends(require_admin),
                                 split_task: bool = Body(False, embed=True),
                                 jira_prompt_target: str = Body("", embed=True),
                                 create_jira_issue: bool = Body(False, embed=True),
                                 jira_project_key: str = Body("", embed=True),
                                 jira_issue_type: str = Body("", embed=True)):
    try:
        return await task_discovery_service.approve(
            session_id, split_task=split_task, jira_prompt_target=jira_prompt_target,
            create_jira_issue=create_jira_issue, jira_project_key=jira_project_key,
            jira_issue_type=jira_issue_type,
        )
    except (DiscoveryError, DiscoveryNotFound, DiscoveryConflict, jira_integration.JiraError) as exc:
        raise discovery_http_error(exc) from exc


_integrating: set[str] = set()  # task ids whose final approval is running right now (no duplicate merges)


async def stage_for_repository(project, root_text: str) -> str | None:
    """The stage whose configured repository lives at `root_text` (None when no stage manages it)."""
    for name, config in project.agents.items():
        folder = project.stage_path(name)
        if config.enabled and project.stage_repository(name).mode.value != "none" and folder:
            root = await git_root(Path(folder).expanduser())
            if root is not None and str(root) == root_text:
                return name
    return None


async def integrate_sdlc_task(task: SDLCTask, project: SDLCProjectConfig | None) -> list[str]:
    """Commit the task's work and merge its branch into `develop` in every repository it touched.

    Returns the problems found (empty when everything merged). Each repository's result is written to the
    task as soon as Git has confirmed it; a failure never marks anything as merged."""
    problems: list[str] = []
    for key, repo in list(task.repos.items()):
        root = Path(repo.path)
        stage = repo.stage or (await stage_for_repository(project, repo.path) if project else None)
        try:
            token = sdlc_project_manager.github_token(project.id, stage) if project and stage else None
            if personal_git.required() and await GitRepo(root).has_origin():
                token = personal_git.for_remote(await personal_git.origin_url(root, push=True))
            await commit_task_work(Path(repo.worktree_path or repo.path), repo.branch, commit_message(task))
            result = await integrate_task(root, task.base_task.task_id, repo.branch, token)
            def record(latest, key=key, result=result):
                record_merge(latest.repos[key].integration, Path(repo.path), result)
                policy.record_event(latest, "merged", f"{Path(repo.path).name}: `{latest.repos[key].branch}` merged into develop "
                                    f"({result.merge_commit_sha[:10] or 'already merged'})")
        except (GitFlowError, RuntimeError) as exc:
            problems.append(f"{root.name}: {exc}")
            record = lambda latest, key=key, exc=exc: record_failure(latest.repos[key].integration, Path(repo.path), exc)
        await sdlc_task_manager.update_task(task.base_task.task_id, record)
    return problems


async def finalize_approval(task_id: str, actor: str = "human", reason: str = "",
                            *, review_id: str | None = None) -> SDLCTask:
    """Integrate after administrator, automatic, or assigned reviewer approval.

    Complete the task after Git confirms every merge. On failure, return the problem to the caller
    so it can leave the task awaiting approval.
    """
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, f"SDLC task {task_id} not found")
    def check_approval(latest: SDLCTask) -> None:
        if review_id is None:
            if latest.stage_review or latest.sdlc_status != SDLCStatus.pending_approval:
                raise HTTPException(409, "Task is not waiting for administrator approval")
            return
        review = latest.stage_review
        if (latest.sdlc_status != SDLCStatus.human_review or not review
                or review.id != review_id or not review.final or review.decision != "approve"):
            raise HTTPException(409, "The assigned final review must be approved before integration")

    check_approval(task)
    if task_id in _integrating:
        raise HTTPException(409, f"Task {task_id} is already being integrated into develop")
    _integrating.add(task_id)
    try:
        project = sdlc_project_manager.get_project(task.project_config_id)
        problems = await integrate_sdlc_task(task, project)
        if problems:
            message = "Final approval did not complete; the task is still waiting for approval. " + " ".join(problems)
            await sdlc_task_manager.update_task(task_id, lambda latest: (
                setattr(latest, "transition_reason", message[:1000]), latest.base_task.logs.append(message[:2000]),
                policy.record_event(latest, "escalated", "Merge into develop failed: " + " ".join(problems)[:300], actor=actor)))
            raise HTTPException(409, message)

        def approve(latest: SDLCTask) -> None:
            check_approval(latest)
            if review_id is not None:
                latest.risk = policy.assess_risk(latest)
                policy.record_event(latest, "all_stages_completed",
                                    f"All stages finished; risk {latest.risk.level} (score {latest.risk.score})")
                latest.stage_review = None
            latest.previous_status = latest.sdlc_status
            latest.sdlc_status = SDLCStatus.done
            latest.transition_reason = "Approved by human; merged into develop" if latest.repos else "Approved by human"
            if actor != "human":
                latest.transition_reason = latest.transition_reason.replace("Approved by human", "Approved automatically")
            policy.record_event(latest, "approved" if actor == "human" else "auto_approved",
                                reason or "Final approval", actor=actor)
            latest.updated_at = datetime.now(timezone.utc)

        try:
            task = await sdlc_task_manager.update_task(task_id, approve)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc
        if not task:
            raise HTTPException(404, f"SDLC task {task_id} not found")
        notes = await publish_approved_task(task_id)
        if notes:
            task = await sdlc_task_manager.update_task(task_id, lambda latest: (
                setattr(latest, "transition_reason", latest.transition_reason + ". " + " ".join(notes)),
                latest.base_task.logs.extend(notes),
            )) or task
    finally:
        _integrating.discard(task_id)
    if project:
        await maybe_auto_release(project)
    return task


@app.post("/api/sdlc/tasks/{task_id}/approve", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def approve_sdlc_task(task_id: str, _: str = Depends(_require_sdlc_approval)):
    """Final human approval (see finalize_approval)."""
    return await finalize_approval(task_id, actor="human", reason="Approved by the administrator")


async def auto_approve_task(task_id: str, reason: str) -> bool:
    """The policy hook of SDLCTaskManager: approve a low-risk task without a human. False = a human must decide."""
    try:
        await finalize_approval(task_id, actor="taskloom", reason=reason)
    except HTTPException as exc:
        print(f"[SDLC] Automatic approval of {task_id} did not complete: {exc.detail}", flush=True)
        return False
    return True


sdlc_task_manager.auto_approver = auto_approve_task


async def approve_assigned_final_review(task_id: str, review_id: str) -> SDLCTask:
    return await finalize_approval(task_id, reason="Approved by the assigned final reviewer", review_id=review_id)


sdlc_task_manager.assigned_final_approver = approve_assigned_final_review


async def maybe_auto_release(project: SDLCProjectConfig) -> str | None:
    """Policy `auto_release`: when enough of this project's tasks sit unreleased in develop, build and validate a release.
    The release then waits for a human approval like any other: Taskloom never merges into sandbox by itself."""
    workflow = project.workflow
    if not workflow.auto_release:
        return None
    try:
        rows = [row for row in await release_manager.eligible_tasks()
                if row["eligible"] and row["workflow"] == "SDLC" and row["project_id"] == project.id]
        by_repository: dict[str, list[dict]] = {}
        for row in rows:
            by_repository.setdefault(row["repository_id"], []).append(row)
        for repository_id, items in by_repository.items():
            if len(items) < max(1, workflow.auto_release_min_tasks):
                continue
            releases = [r for r in release_manager.store.list() if r.repository_id == repository_id]
            if any(r.status in (ReleaseStatus.draft, ReleaseStatus.preparing, ReleaseStatus.testing, ReleaseStatus.waiting_approval,
                                ReleaseStatus.approved, ReleaseStatus.merging) for r in releases):
                continue  # one release at a time per repository: finish (or cancel) the open one first
            version = next_release_version([r.version for r in releases if r.status in HOLDING])
            items.sort(key=lambda item: min((m.get("merged_at") or "") for m in item["pending_merges"]))  # oldest merge first
            release = await release_manager.create(version, repository_id, [item["task_id"] for item in items], "taskloom-auto")
            release_manager.store.update(release.id, lambda r: r.logs.append(
                f"Created automatically: {len(items)} tasks reached develop (policy auto_release). A human approves the merge into sandbox."))
            return release.id
    except Exception as exc:  # a release draft is a convenience: never let it break the task's approval
        print(f"[SDLC] Automatic release draft failed: {exc}", flush=True)
    return None


@app.get("/api/sdlc/metrics")
async def sdlc_metrics(request: Request, project: str = ""):
    """Delivery metrics: throughput, cycle time, first-pass and automation rates, stage timings, risk mix."""
    tasks_ = await list_sdlc_tasks(request, project=project or None)
    return compute_metrics(tasks_)


async def publish_approved_task(task_id: str) -> list[str]:
    """After the final approval and the merge into develop: push the task branch of every repository the task
    worked in so the work is on GitHub. Never opens a pull request into sandbox: sandbox only receives
    releases. Never raises: what could not be published is reported in the returned notes."""
    task = await sdlc_task_manager.load_task(task_id)
    project = sdlc_project_manager.get_project(task.project_config_id) if task else None
    if not task or not project:
        return []
    notes: list[str] = []
    for root_text, repo in list(task.repos.items()):
        stage = repo.stage or await stage_for_repository(project, repo.path)
        if stage is None:
            notes.append(f"{Path(root_text).name}: no GitHub repository is configured for it, so the task branch was not pushed.")
            continue
        repository = project.stage_repository(stage)
        try:
            token = sdlc_project_manager.github_token(project.id, stage)
            repo_url = repository.url
            if not repo_url and repository.mode.value == "create":
                repo_url = await create_github_repository(project, stage, token, allow_rename=True)
                repository.url = repo_url
                sdlc_project_manager.save_project(project)
            if not repo_url:
                raise GitHubError("Repository URL is required")
            await commit_and_push(task, repo, repo_url, token)
            notes.append(f"{stage}: pushed `{repo.branch}`.")
        except (GitHubError, RuntimeError) as exc:
            notes.append(f"{stage}: could not push `{repo.branch}` ({exc}).")
        await sdlc_task_manager.update_task(task_id, lambda latest, key=root_text, value=repo: (
            setattr(latest.repos[key], "pushed", value.pushed), setattr(latest.repos[key], "commit_sha", value.commit_sha)))
    return notes


@app.post("/api/tasks/{run_id}/approve", response_model=TaskState)
async def approve_task(run_id: str, request: Request, _: str = Depends(require_admin)):
    """Final human approval of a classic (DWS) task: merge its branch into `develop`; `done` only after Git confirmed it."""
    state = tasks.get(run_id)
    if not state:
        raise HTTPException(404, "Task not found")
    _ensure_task_access(state, _task_session(request))
    if state.status != RunStatus.passed:
        raise HTTPException(409, f"Task status is {state.status.value}; only a task whose run passed can be approved")
    if run_id in _integrating:
        raise HTTPException(409, "This task is already being integrated into develop")
    _integrating.add(run_id)
    try:
        root = Path(state.project_path)
        try:
            if state.branch == await _current_branch(root):  # work lives in the checked-out branch: commit it first
                await commit_task_work(root, state.branch, state.commit_message or f"feat({state.task_id}): implement requested changes")
            result = await integrate_task(root, state.task_id, state.branch)
        except (GitFlowError, RuntimeError) as exc:
            record_failure(state.git_integration, root, exc)
            state.logs.append(f"Final approval failed: {exc}")
            save_tasks(tasks)
            raise HTTPException(409, str(exc)) from exc
        record_merge(state.git_integration, root, result)
        state.committed = True
        state.status, state.step = RunStatus.done, "Approved and merged into develop"
        state.logs.append(f"Merged `{state.branch}` into develop ({result.merge_commit_sha[:10] or 'already merged'})")
        save_tasks(tasks)
        return state
    finally:
        _integrating.discard(run_id)


async def _current_branch(root: Path) -> str:
    code, output = await command(["git", "branch", "--show-current"], root)
    return output.strip() if code == 0 else ""


class GitHubActionRequest(BaseModel):
    """Body of the dashboard's GitHub buttons. `agent` selects the stage whose repository is used;
    signed-in users always use their own connection."""
    agent: str = ""
    repo_url: str = ""
    github_token: str = ""
    title: str | None = None
    description: str | None = None


async def _github_context(task_id: str, request: GitHubActionRequest, need_repo: bool = True):
    """Resolve the task, project, the stage's repository record and the repo URL/token to use."""
    task = await sdlc_task_manager.load_task(task_id)
    if not task:
        raise HTTPException(404, f"SDLC task {task_id} not found")
    project = sdlc_project_manager.get_project(task.project_config_id)
    if not project:
        raise HTTPException(404, f"Project {task.project_config_id} not found")
    config = project.agents.get(request.agent) if request.agent else None
    if config:
        repository = project.stage_repository(request.agent)
        managed = repository.mode.value != "none"
        saved_url = repository.url if managed else str(config.github_config.get("repository_url") or "")
        repo_url = request.repo_url.strip() or saved_url
        if repository.provider == GitProvider.gitlab:
            repo_url = gitlab_integration.repository_url(repo_url, repository.gitlab_url)
        if personal_git.required():
            try:
                token = (personal_git.gitlab(repository.gitlab_url)
                         if repository.provider == GitProvider.gitlab else personal_git.github())
            except GitFlowError as exc:
                raise HTTPException(409, str(exc)) from exc
        else:
            token = request.github_token.strip() or sdlc_project_manager.github_token(project.id, request.agent)
        folder = project.stage_path(request.agent)
    elif not need_repo:  # validating a URL/token typed into the dashboard
        managed, repo_url, token, folder = False, request.repo_url.strip(), request.github_token.strip(), ""
    else:
        raise HTTPException(400, "agent is required")
    repo = None
    if need_repo:
        if not folder:
            raise HTTPException(400, f"Agent {request.agent} has no folder or repository")
        root = await git_root(Path(folder))
        if root is None:
            raise HTTPException(400, f"Not a Git repository: {folder}")
        repo = task.repos.get(repo_key(task, root, request.agent))
        if repo is None:
            raise HTTPException(400, f"The {request.agent} stage of this task has not worked in {root} yet")
    return task, project, repo, repo_url, token, managed


@app.post("/api/sdlc/tasks/{task_id}/github/validate", dependencies=[Depends(_task_scope)])
async def validate_github(task_id: str, request: GitHubActionRequest):
    """Check that the repository exists and the token can access it (or, before a stage's new repo
    is created, that the token works and which account will own it)."""
    _, project, _, repo_url, token, managed = await _github_context(task_id, request, need_repo=False)
    try:
        if managed and not repo_url:
            return await describe_new_repository(project, request.agent, token)
        if not repo_url:
            return {"status": "invalid", "message": "Repository URL is required"}
        if request.agent and project.stage_repository(request.agent).provider == GitProvider.gitlab:
            return await gitlab_integration.validate(project.stage_repository(request.agent).gitlab_url, token, repo_url)
        return await validate_repository(repo_url, token)
    except GitHubError as exc:
        return {"status": "invalid", "message": str(exc)}


@app.post("/api/sdlc/tasks/{task_id}/github/commit-push", dependencies=[Depends(_task_scope)])
async def github_commit_push(task_id: str, request: GitHubActionRequest):
    """Commit the stage's changes on the task branch and push it; creates the stage's GitHub repo
    first when it is a new (from-scratch) repository without a URL yet."""
    task, project, repo, repo_url, token, managed = await _github_context(task_id, request)
    try:
        repository = project.stage_repository(request.agent)
        if not repo_url and managed and repository.mode.value == "create":
            repo_url = await create_github_repository(project, request.agent, token)
            repository.url = repo_url
            sdlc_project_manager.save_project(project)
        if not repo_url:
            raise GitHubError("Repository URL is required")
        result = await commit_and_push(task, repo, repo_url, token)
    except (GitHubError, RuntimeError) as exc:
        raise HTTPException(400, str(exc)) from exc
    # Git/GitHub took a while; merge only the repository record into the latest task.
    await sdlc_task_manager.update_task(task_id, lambda latest: latest.repos.__setitem__(repo_key(latest, Path(repo.path), request.agent), repo))
    return {**result, "repository_url": repo_url}


@app.post("/api/sdlc/tasks/{task_id}/github/create-pr", dependencies=[Depends(_task_scope)])
async def github_create_pr(task_id: str, request: GitHubActionRequest):
    """Open (or find) the pull request for the task branch in the stage's repository."""
    task, project, repo, repo_url, token, _ = await _github_context(task_id, request)
    try:
        if not repo_url:
            raise GitHubError("Push the task first: the repository does not exist on GitHub yet")
        repository = project.stage_repository(request.agent)
        if repository.provider == GitProvider.gitlab:
            from .sdlc_git import pull_request_body
            result = await gitlab_integration.merge_request(
                repository.gitlab_url, token, repo_url, repo.branch, SANDBOX,
                request.title or f"{task.base_task.task_id}: {task.title}", request.description or pull_request_body(task))
            repo.pr_number, repo.pr_url = result["pr_number"], result["pr_url"]
        else:
            result = await create_pull_request(task, repo, repo_url, token, request.title, None)
    except (GitHubError, gitlab_integration.GitLabError) as exc:
        raise HTTPException(400, str(exc)) from exc
    # Git/GitHub took a while; merge only the repository record into the latest task.
    await sdlc_task_manager.update_task(task_id, lambda latest: latest.repos.__setitem__(repo_key(latest, Path(repo.path), request.agent), repo))
    return result


def _repository_install_command(path: Path) -> str:
    if (path / "package.json").is_file():
        for lock, manager in (("pnpm-lock.yaml", "pnpm"), ("yarn.lock", "yarn"),
                              ("bun.lock", "bun"), ("bun.lockb", "bun")):
            if (path / lock).is_file():
                return f"{manager} install"
        return "npm install"
    if (path / "requirements.txt").is_file():
        return "python -m pip install -r requirements.txt"
    if any(path.glob("*.sln")) or any(path.glob("*.csproj")):
        return "dotnet restore"
    return ""


class RepositoryPrepareRequest(BaseModel):
    detect_install: bool = False
    install: bool = False
    start: bool = False


_preparing_repositories: set[tuple[str, str]] = set()


@app.post("/api/sdlc/projects/{project_id}/agents/{agent}/repository/prepare")
async def prepare_stage_repository(project_id: str, agent: str, request: Request, body: Optional[RepositoryPrepareRequest] = None):
    """Clone (existing repo) or initialise (new repo) a stage's local repository now."""
    _project_admin(request, project_id)
    project = sdlc_project_manager.get_project(project_id)
    if not project or agent not in project.agents:
        raise HTTPException(404, f"Project {project_id} or its agent {agent} not found")
    if project.stage_repository(agent).mode.value == "none":
        raise HTTPException(400, f"The {agent} stage has no repository configured")
    options = body or RepositoryPrepareRequest()
    config = project.agents[agent]
    if options.install and not options.detect_install and not config.setup_command.strip():
        raise HTTPException(400, "دستور نصب وابستگی‌ها را برای این مرحله وارد کنید.")
    if options.start and not config.run_command.strip():
        raise HTTPException(400, "دستور اجرا را برای این مرحله وارد کنید.")
    key = (project_id, agent)
    if key in _preparing_repositories or run_processes.status(project_id, agent).get("running"):
        raise HTTPException(409, "آماده‌سازی یا اجرای این مرحله در حال انجام است؛ ابتدا آن را متوقف کنید.")
    _preparing_repositories.add(key)
    try:
        path = await ensure_workspace(project, agent, sdlc_project_manager.github_token(project_id, agent))
        process = None
        setup = config.setup_command.strip() if options.install else ""
        if options.install and options.detect_install and not setup:
            setup = _repository_install_command(path)
        if setup or (options.start and not options.install):
            run = config.run_command.strip() if options.start else ""
            cmd = f"({setup}) && ({run})" if setup and run else setup or run
            _, _, target = await _run_target(project_id, agent)
            process = run_processes.start_process(project_id, agent, lambda key: run_processes.RunProcess(
                key, cmd, setup or run, str(path), mode="bootstrap" if run else "setup",
                **({"target": target} if run else {}), **({"then_run": run} if setup and run else {})))
        code, branch = await command(["git", "branch", "--show-current"], path)
        return {"path": str(path), "url": project.stage_repository(agent).url,
                "branch": branch.strip() if code == 0 else "", "process": process,
                "install_missing": options.install and not setup}
    except (GitHubError, RuntimeError) as exc:
        raise HTTPException(400, str(exc)) from exc
    except OSError:
        raise HTTPException(400, "راه‌اندازی پردازش این مرحله ناموفق بود؛ مسیر و دستور را بررسی کنید.") from None
    finally:
        _preparing_repositories.discard(key)


@app.post("/api/sdlc/human-intervention", response_model=dict, dependencies=[Depends(_task_scope)])
async def create_human_intervention_request(
    task_id: str,
    agent: str,
    reason: str,
    description: str,
    context: dict = {},
    response_options: list[str] = []
):
    """Create a human intervention request"""
    try:
        intervention_id = await sdlc_task_manager.create_human_intervention(
            task_id, agent, reason, description, context, response_options
        )
        return {"intervention_id": intervention_id, "task_id": task_id}
    except Exception as exc:
        raise HTTPException(500, f"Failed to create human intervention: {exc}") from exc


@app.post("/api/sdlc/human-intervention/{intervention_id}/respond", response_model=dict, dependencies=[Depends(_cli_account)])
async def respond_to_human_intervention(
    intervention_id: str,
    request: Request,
    response: HumanInterventionResponse
):
    """Submit response to human intervention"""
    if intervention_id != response.intervention_id:
        raise HTTPException(422, "Intervention ID in URL and body must match")
    session = _require_sdlc_session(request)
    if session:
        project_id, stage_id = None, None
        pending = next((item for item in sdlc_task_manager.list_pending_interventions()
                        if item.id == intervention_id), None)
        if not pending:
            raise HTTPException(404, "Intervention not found or already answered.")
        stage_id = pending.context.get("stage") or pending.requesting_agent
        task = await sdlc_task_manager.load_task(pending.task_id)
        if task:
            project_id = task.project_config_id
        allowed = (
            accounts.can_act_on_stage(session["user"], "human_intervention.respond",
                                      project_id=project_id, stage_id=stage_id)
            if project_id
            else session["user"].get("is_super_admin")
        )
        if not allowed:
            raise HTTPException(403, "You do not have permission to answer human interventions")
    if sdlc_task_manager.read_only and not sdlc_task_manager.claim_data_dir():
        raise HTTPException(503, "Another Taskloom server owns data/tasks; answer from the server that owns this data directory")

    success = await sdlc_task_manager.submit_human_response(intervention_id, response.response)
    if not success:
        raise HTTPException(404, f"Human intervention {intervention_id} not found or already resolved")
    
    return {"success": True, "intervention_id": intervention_id}


@app.get("/api/sdlc/human-inbox/pending", response_model=list[HumanIntervention])
async def list_pending_human_interventions(request: Request):
    """List pending human intervention requests (oldest first) that the current user may answer."""
    session = _require_sdlc_session(request)
    items = sdlc_task_manager.list_pending_interventions()
    if session:
        projects_by_task = {task.base_task.task_id: task.project_config_id
                            for task in await sdlc_task_manager.list_tasks()}
        items = [
            item for item in items
            if projects_by_task.get(item.task_id) and accounts.can_act_on_stage(
                session["user"], "human_intervention.respond",
                project_id=projects_by_task[item.task_id],
                stage_id=item.context.get("stage") or item.requesting_agent,
            )
        ]
    return items


# ===== TEAM WORKFLOW EXTENSION API ENDPOINTS =====

@app.post("/api/sdlc/tasks/{task_id}/backend-review", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def submit_backend_review(task_id: str, request: Request):
    """Submit backend result for analyst review."""
    from .services import SDLCTask
    from .models import StageTransitionRequest
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    try:
        # Transition to backend review stage
        transition = StageTransitionRequest(task_id=task_id, stage="backend_review", force=False)
        return await transition_sdlc_task(task_id, transition)
    except Exception as exc:
        raise HTTPException(400, f"Failed to submit backend review: {exc}") from exc


@app.post("/api/sdlc/tasks/{task_id}/frontend-review", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def submit_frontend_review(task_id: str, request: Request):
    """Submit frontend result for analyst review."""
    from .services import SDLCTask
    from .models import StageTransitionRequest
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    try:
        # Transition to frontend review stage
        transition = StageTransitionRequest(task_id=task_id, stage="frontend_review", force=False)
        return await transition_sdlc_task(task_id, transition)
    except Exception as exc:
        raise HTTPException(400, f"Failed to submit frontend review: {exc}") from exc


@app.post("/api/sdlc/tasks/{task_id}/qa-review", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def submit_qa_review(task_id: str, request: Request):
    """Submit QA test results for review."""
    from .services import SDLCTask
    from .models import StageTransitionRequest, QAReport
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    body = await request.json()
    qa_report_data = body.get("qa_report", {})
    
    try:
        # Create QA report
        qa_report = QAReport(
            id=f"qa-{task_id}",
            test_strategy=qa_report_data.get("test_strategy", "requirements-led, implementation-independent"),
            test_cases=[],
            coverage_gaps=qa_report_data.get("coverage_gaps", []),
            residual_risks=qa_report_data.get("residual_risks", []),
            overall_recommendation=qa_report_data.get("overall_recommendation", "pending")
        )
        
        # Update task with QA report
        await sdlc_task_manager.update_task(task_id, lambda t: setattr(t, "qa_report", qa_report))
        
        # Transition to QA review stage
        transition = StageTransitionRequest(task_id=task_id, stage="qa_review", force=False)
        return await transition_sdlc_task(task_id, transition)
    except Exception as exc:
        raise HTTPException(400, f"Failed to submit QA review: {exc}") from exc


@app.post("/api/sdlc/tasks/{task_id}/analyst-final-review", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def submit_analyst_final_review(task_id: str, request: Request):
    """Submit analyst's final assessment before PO approval."""
    from .models import StageTransitionRequest
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    body = await request.json()
    final_summary = body.get("final_summary", "")
    
    try:
        # Update task with analyst final review
        await sdlc_task_manager.update_task(task_id, lambda t: setattr(t, "analyst_final_summary", final_summary))
        
        # Transition to analyst final review stage
        transition = StageTransitionRequest(task_id=task_id, stage="analyst_final_review", force=False)
        return await transition_sdlc_task(task_id, transition)
    except Exception as exc:
        raise HTTPException(400, f"Failed to submit analyst final review: {exc}") from exc


@app.post("/api/sdlc/tasks/{task_id}/po-approval", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def submit_po_decision(task_id: str, request: Request):
    """Submit Product Owner's decision on release readiness."""
    from .models import StageTransitionRequest, PODecision
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    body = await request.json()
    decision_data = body.get("decision", {})
    
    try:
        # Create PO decision
        po_decision = PODecision(
            id=f"po-{task_id}",
            decision=decision_data.get("decision", "pending"),
            rationale=decision_data.get("rationale", ""),
            affected_requirements=decision_data.get("affected_requirements", []),
            revision_required=decision_data.get("revision_required", False),
            return_to_stage=decision_data.get("return_to_stage", "")
        )
        
        # Update task with PO decision
        await sdlc_task_manager.update_task(task_id, lambda t: setattr(t, "po_decision", po_decision))
        
        # Determine next stage based on decision
        if po_decision.decision == "approve":
            # Transition to release ready
            return await transition_sdlc_task(task_id, StageTransitionRequest(task_id=task_id, stage="release_ready", force=True))
        elif po_decision.decision == "changes_requested":
            # Return to appropriate stage
            return_to = po_decision.return_to_stage or "analyst_final_review"
            return await transition_sdlc_task(task_id, StageTransitionRequest(task_id=task_id, stage=return_to, force=True))
        else:  # reject
            return await transition_sdlc_task(task_id, StageTransitionRequest(task_id=task_id, stage="failed", force=True))
    except Exception as exc:
        raise HTTPException(400, f"Failed to submit PO decision: {exc}") from exc


@app.post("/api/sdlc/tasks/{task_id}/release-ready", response_model=SDLCTask, dependencies=[Depends(_task_scope)])
async def mark_task_release_ready(task_id: str, request: Request):
    """Mark task as release-ready after PO approval."""
    from .models import StageTransitionRequest
    
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    try:
        # Transition to release ready stage
        return await transition_sdlc_task(task_id, StageTransitionRequest(task_id=task_id, stage="release_ready", force=True))
    except Exception as exc:
        raise HTTPException(400, f"Failed to mark task as release-ready: {exc}") from exc


@app.get("/api/sdlc/tasks/{task_id}/workflow-status", response_model=dict, dependencies=[Depends(_task_scope)])
async def get_workflow_status(task_id: str):
    """Get detailed workflow status for a task."""
    task = sdlc_task_manager.get_task(task_id)
    if not task:
        raise HTTPException(404, f"Task {task_id} not found")
    
    return {
        "current_stage": task.current_stage,
        "workflow_status": task.workflow_status,
        "current_review_stage": task.current_review_stage,
        "backend_review_status": task.backend_review_status,
        "frontend_review_status": task.frontend_review_status,
        "qa_review_status": task.qa_review_status,
        "analyst_final_review_status": task.analyst_final_review_status,
        "po_decision": task.po_decision.model_dump() if task.po_decision else None,
        "qa_report": task.qa_report.model_dump() if task.qa_report else None,
        "can_transition": task.current_stage in ["backend_running", "frontend_running", "qa_running", "analyst_final_review", "po_pending_approval"]
    }


@app.get("/api/sdlc/projects/{project_id}/default-workflow", response_model=list[str], dependencies=[Depends(_require_sdlc_access)])
async def get_default_workflow(project_id: str):
    """Get the default workflow stages for a new project."""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        # Return default workflow
        return list(FIXED_STAGES)
    
    return project.workflow.stages


# ===== OLLAMA MODEL MANAGEMENT API =====

@app.get("/api/ollama/models")
async def get_ollama_models():
    """Get list of available Ollama models"""
    try:
        discovery = OllamaDiscoveryService()
        models = await discovery.list_models()
        return [model.model_dump() for model in models]
    except Exception as exc:
        raise HTTPException(500, f"Failed to fetch Ollama models: {exc}")


@app.get("/api/ollama/connection")
async def check_ollama_connection():
    """Check if Ollama is reachable"""
    try:
        discovery = OllamaDiscoveryService()
        connected = await discovery.check_connection()
        return {"connected": connected}
    except Exception as exc:
        return {"connected": False, "error": str(exc)}


@app.get("/api/ollama/models/{model_name}")
async def get_ollama_model_info(model_name: str):
    """Get detailed information about a specific Ollama model"""
    try:
        discovery = OllamaDiscoveryService()
        model_info = await discovery.get_model_info(model_name)
        if not model_info:
            raise HTTPException(404, f"Model '{model_name}' not found")
        return model_info.model_dump()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Failed to get model info: {exc}")


@app.get("/api/sdlc/projects/{project_id}/model-settings")
async def get_project_model_settings(project_id: str, request: Request):
    """Get AI model settings for a project (legacy endpoint)"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    _require_sdlc_access(request, project_id)
    
    # Return legacy model settings or convert from AI settings
    if project.model_settings:
        return project.model_settings.model_dump()
    else:
        # Convert from new AI settings to legacy format
        legacy_settings = {
            "default_model": project.ai_settings.default_model,
            "stage_assignments": {},
            "ollama_endpoint": project.ai_settings.ollama_endpoint
        }
        
        # Convert stage providers to stage assignments (only for Ollama)
        for stage, config in project.ai_settings.stage_providers.items():
            if config.provider == "ollama":
                legacy_settings["stage_assignments"][stage] = config.model
        
        return legacy_settings


@app.put("/api/sdlc/projects/{project_id}/model-settings")
async def update_project_model_settings(project_id: str, settings: dict, request: Request):
    """Update AI model settings for a project (legacy endpoint)"""
    from .models import ProjectModelSettings
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    _require_sdlc_access(request, project_id)
    
    try:
        # Ensure legacy model_settings exists
        if project.model_settings is None:
            project.model_settings = ProjectModelSettings()
        
        # Update legacy model settings
        if "default_model" in settings:
            project.model_settings.default_model = settings["default_model"]
        if "stage_assignments" in settings:
            project.model_settings.stage_assignments = settings["stage_assignments"]
        if "ollama_endpoint" in settings:
            project.model_settings.ollama_endpoint = settings["ollama_endpoint"]
        
        # Also update AI settings for backward compatibility
        project.ai_settings.default_model = settings.get("default_model", project.ai_settings.default_model)
        project.ai_settings.ollama_endpoint = settings.get("ollama_endpoint", project.ai_settings.ollama_endpoint)
        
        # Convert stage assignments to stage providers
        stage_assignments = settings.get("stage_assignments", {})
        for stage, model in stage_assignments.items():
            project.ai_settings.stage_providers[stage] = StageProviderConfig(
                provider="ollama",
                model=model,
                inherit_from_project=False
            )
        
        # Save the project
        sdlc_project_manager.save_project(project)
        return project.model_settings.model_dump()
    except Exception as exc:
        raise HTTPException(400, f"Invalid model settings: {exc}")


@app.get("/api/sdlc/projects/{project_id}/stage-model/{stage}", dependencies=[Depends(_require_sdlc_access)])
async def get_stage_model(project_id: str, stage: str):
    """Get the resolved model for a specific stage (legacy endpoint)"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    
    # Use new provider resolution
    agent_config = project.agents.get(stage)
    provider_info = await ProviderResolutionService().get_provider_info_for_stage(stage, project, agent_config)
    
    # For backward compatibility, only return model info for Ollama
    if provider_info["provider"] == "ollama":
        model_name = provider_info["model"]
        try:
            discovery = OllamaDiscoveryService()
            model_info = await discovery.get_model_info(model_name)
            return {
                "model": model_name,
                "info": model_info.model_dump() if model_info else None,
                "source": "project_default" if model_name == project.ai_settings.default_model else "stage_assignment",
                "provider": "ollama"
            }
        except Exception:
            return {
                "model": model_name,
                "info": None,
                "source": "project_default" if model_name == project.ai_settings.default_model else "stage_assignment",
                "provider": "ollama"
            }
    else:
        # For non-Ollama providers, return provider info
        return {
            "model": provider_info["model"],
            "info": None,
            "source": "provider_override" if provider_info["overridden"] else "project_default",
            "provider": provider_info["provider"],
            "provider_name": provider_info["provider_name"]
        }


# ===== MULTI-PROVIDER AI API ENDPOINTS =====

@app.get("/api/ai/providers")
async def get_ai_providers():
    """Get list of all available AI providers with their status"""
    try:
        from .providers import provider_registry
        providers = await provider_registry.get_available_providers()
        return providers
    except Exception as exc:
        raise HTTPException(500, f"Failed to fetch providers: {exc}")


@app.get("/api/ai/providers/{provider_id}/status", dependencies=[Depends(_cli_account)])
async def get_provider_status(provider_id: str):
    """Get status and information for a specific provider"""
    try:
        from .providers import provider_registry, ProviderError
        provider = provider_registry.get_provider(provider_id)
        if not provider:
            raise HTTPException(404, f"Provider '{provider_id}' not found")
        
        available = await provider.check_availability()
        result = {
            "id": provider.get_provider_id(),
            "name": provider.get_display_name(),
            "available": available,
            "agent_type": provider.get_agent_type().value,
            "runner_type": provider.get_runner_type().value,
        }
        
        if available:
            try:
                models = await provider.get_available_models()
                result["models"] = [model.model_dump() for model in models]
                result["model_count"] = len(models)
            except Exception as exc:
                result["models"] = []
                result["model_count"] = 0
                result["model_error"] = str(exc)
        
        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Failed to get provider status: {exc}")


@app.get("/api/ai/providers/{provider_id}/models", dependencies=[Depends(_cli_account)])
async def get_provider_models(provider_id: str):
    """Get available models for a specific provider"""
    try:
        from .providers import provider_registry, ProviderError
        models = await provider_registry.get_provider_models(provider_id)
        return [model.model_dump() for model in models]
    except ProviderError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to fetch models: {exc}")


@app.post("/api/ai/providers/{provider_id}/refresh", dependencies=[Depends(_cli_account)])
async def refresh_provider_models(provider_id: str):
    """Refresh the model list for a provider"""
    try:
        from .providers import provider_registry, ProviderError
        # This will force a re-fetch of models
        models = await provider_registry.get_provider_models(provider_id)
        return {
            "provider": provider_id,
            "model_count": len(models),
            "refreshed": True
        }
    except ProviderError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to refresh models: {exc}")


# ===== Runtime Management API Endpoints =====

@app.get("/api/execution/runtimes")
async def get_runtimes():
    """
    Get list of all registered runtimes with their status.
    
    Returns information about available runtimes (Codex, Claude, Ollama, etc.)
    including availability status, version, and capabilities.
    """
    from .runtime_registry import runtime_registry
    
    try:
        infos = await runtime_registry.get_all_info()
        
        return {
            "runtimes": [
                {
                    "id": info.runtime_id,
                    "name": info.display_name,
                    "status": info.status.value,
                    "version": info.version,
                    "executable": info.executable_path,
                    "supported_providers": info.supported_providers,
                    "capabilities": info.capabilities,
                    "error": info.error_message if info.error_message else None,
                }
                for info in infos
            ]
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get runtimes: {exc}")


@app.get("/api/execution/combo-models", dependencies=[Depends(_cli_account)])
async def get_execution_combos(force: bool = False):
    """
    Get the catalog of runtime+model combinations ("who writes the code").

    Each combo pairs a runtime (codex, claude, opencode, hermes, native)
    with a concrete model, including local Ollama models and gateway
    (AvalAI) models. `force=1` bypasses the short cache.
    """
    from .execution_combos import list_execution_combos

    try:
        return await list_execution_combos(force_refresh=force)
    except Exception as exc:
        raise HTTPException(500, f"Failed to build execution combos: {exc}")


@app.post("/api/execution/combos/{combo_id}/apply")
async def apply_execution_combo(request: Request, combo_id: str, body: dict = None):
    """
    Apply an execution combo to a project.

    Body: {"project_id": "..."} - all agents of the project are switched to
    the combo's runtime, provider and model.
    """
    from .execution_combos import list_execution_combos

    body = body or {}
    project_id = body.get("project_id")
    if not project_id:
        raise HTTPException(422, "project_id is required")

    _require_sdlc_access(request, project_id)
    catalog = await list_execution_combos()
    combo = next((c for c in catalog["combos"] if c["id"] == combo_id), None)
    if not combo:
        raise HTTPException(404, f"Combo '{combo_id}' not found")
    if not combo.get("available"):
        requires = combo.get("requires") or "configuration"
        raise HTTPException(409, f"Combo is not usable yet, missing: {requires}")

    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project '{project_id}' not found")

    from .models import StageRunner

    runner_map = {
        "codex": StageRunner.codex,
        "claude": StageRunner.claude,
        "opencode": StageRunner.opencode,
        "hermes": StageRunner.hermes,
        "native": StageRunner.ollama,
    }
    provider_map = {
        "openai_compatible": "ollama",
    }
    provider = "codex" if combo["runtime"] == "codex" else provider_map.get(combo["provider"], combo["provider"])

    for agent in project.agents.values():
        agent.runner = runner_map[combo["runtime"]]
        agent.provider_override = provider
        agent.model_override = combo["model"]
        agent.codex_profile = combo.get("codex_profile") or ""

    sdlc_project_manager.save_project(project)
    return {
        "applied": True,
        "combo": combo,
        "project_id": project_id,
    }



@app.get("/api/execution/runtimes/{runtime_id}")
async def get_runtime_info(runtime_id: str):
    """
    Get detailed information about a specific runtime.
    
    Args:
        runtime_id: Runtime identifier (codex, claude, ollama, etc.)
    
    Returns:
        Runtime information including status, version, and capabilities
    """
    from .runtime_registry import runtime_registry
    
    adapter = runtime_registry.get(runtime_id)
    if not adapter:
        raise HTTPException(404, f"Runtime '{runtime_id}' not found")
    
    try:
        info = await adapter.get_info()
        
        return {
            "id": info.runtime_id,
            "name": info.display_name,
            "status": info.status.value,
            "version": info.version,
            "executable": info.executable_path,
            "supported_providers": info.supported_providers,
            "capabilities": info.capabilities,
            "error": info.error_message if info.error_message else None,
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get runtime info: {exc}")


@app.get("/api/execution/runtimes/{runtime_id}/validate")
async def validate_runtime(runtime_id: str):
    """
    Validate that a runtime is available and working.
    
    Args:
        runtime_id: Runtime identifier
    
    Returns:
        Validation result with any error messages
    """
    from .runtime_registry import runtime_registry
    
    try:
        valid, error = await runtime_registry.validate_runtime(runtime_id)
        
        return {
            "runtime_id": runtime_id,
            "valid": valid,
            "error": error if not valid else None,
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to validate runtime: {exc}")


@app.get("/api/execution/providers/{provider_id}/runtimes")
async def get_runtimes_for_provider(provider_id: str):
    """
    Get all runtimes that support a specific provider.
    
    Args:
        provider_id: Provider identifier (openai, anthropic, ollama, etc.)
    
    Returns:
        List of compatible runtimes
    """
    from .runtime_registry import runtime_registry
    
    try:
        runtime_ids = runtime_registry.find_runtimes_for_provider(provider_id)
        
        # Get info for each runtime
        runtimes = []
        for rid in runtime_ids:
            adapter = runtime_registry.get(rid)
            if adapter:
                info = await adapter.get_info()
                runtimes.append({
                    "id": info.runtime_id,
                    "name": info.display_name,
                    "status": info.status.value,
                    "available": info.status.value == "available",
                })
        
        return {
            "provider": provider_id,
            "runtimes": runtimes,
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get runtimes for provider: {exc}")


@app.post("/api/execution/resolve")
async def resolve_execution_config(request: dict):
    """
    Resolve execution configuration for a stage.
    
    Given a project, stage, and optional overrides, determines which
    runtime, provider, and model to use based on configuration hierarchy.
    
    Request body:
        {
            "project_id": "string",
            "stage": "string",
            "task_provider": "string" (optional),
            "task_model": "string" (optional),
            "task_runtime": "string" (optional)
        }
    
    Returns:
        Resolved configuration or error
    """
    from .config_resolver import config_resolver
    
    try:
        project_id = request.get("project_id")
        stage = request.get("stage")
        
        if not project_id or not stage:
            raise HTTPException(400, "project_id and stage are required")
        
        # Load project
        project = sdlc_project_manager.load_project(project_id)
        if not project:
            raise HTTPException(404, f"Project '{project_id}' not found")
        
        # Resolve configuration
        summary = await config_resolver.get_resolution_summary(
            stage=stage,
            project=project,
            task_provider=request.get("task_provider"),
            task_model=request.get("task_model"),
            task_runtime=request.get("task_runtime")
        )
        
        return summary
        
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Failed to resolve configuration: {exc}")


class ExecutionPreviewRequest(BaseModel):
    stages: list[str]
    agents: dict[str, AgentConfig] = Field(default_factory=dict)
    ai_settings: ProjectAISettings = Field(default_factory=ProjectAISettings)


@app.post("/api/execution/preview")
async def preview_execution_config(request: ExecutionPreviewRequest):
    """Resolve the current form's stages without loading or saving a project."""
    from .sdlc_runner import resolve_project_runner
    from .services import _ollama_runner

    project = SDLCProjectConfig(id="preview", name="", ai_settings=request.ai_settings, agents=request.agents)
    rows = []
    for stage in request.stages:
        agent = project.agents.get(stage, AgentConfig())
        if not agent.enabled:
            rows.append({"stage": stage, "source": "disabled"})
            continue

        try:
            runner, model = resolve_project_runner(agent, project, stage)
        except ValueError:
            rows.append({"stage": stage, "source": "invalid"})
            continue
        if agent.provider_override:
            source = "agent"
        elif agent.runner != StageRunner.auto:
            source = "runner"
        elif not project.ai_settings.get_provider_for_stage(stage)[2]:
            source = "stage"
        else:
            source = "project"

        if runner == StageRunner.ollama:
            runtime, runtime_model = runner.value, model or _ollama_runner.model
        else:
            # The SDLC CLI stage uses Claude for its runner and Codex for the other CLI runners.
            runtime = "claude" if runner == StageRunner.claude else "codex"
            runtime_model = model if model != runtime else None

        rows.append({
            "stage": stage,
            "source": source,
            "runner": runtime,
            "configured_model": model,
            **({"reasoning_effort": effort} if runtime in ("codex", "claude") and
               (effort := project.ai_settings.effort_for_stage(stage, agent)) else {}),
            "model": runtime_model,
            **({"codex_profile": profile} if runtime == "codex" and
               (profile := project.ai_settings.profile_for_stage(stage, agent)) else {}),
        })
    return {"stages": rows}


@app.get("/api/execution/profiles")
async def get_execution_profiles():
    """
    Get list of available execution profiles.
    
    Profiles provide pre-configured settings for common execution scenarios
    (fast, accurate, local-only, cost-effective, etc.)
    """
    from .execution_profiles import profile_manager
    
    try:
        profiles = profile_manager.list_all()
        
        return {
            "profiles": [
                {
                    "id": profile.id,
                    "name": profile.name,
                    "description": profile.description,
                    "provider": profile.preferred_provider,
                    "model": profile.preferred_model,
                    "timeout_seconds": profile.timeout_seconds,
                    "stages": profile.stage_overrides,
                }
                for profile in profiles
            ]
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get profiles: {exc}")


@app.get("/api/execution/profiles/{profile_id}")
async def get_execution_profile(profile_id: str):
    """
    Get detailed information about an execution profile.
    
    Args:
        profile_id: Profile identifier
    
    Returns:
        Profile details including all settings and stage overrides
    """
    from .execution_profiles import profile_manager
    
    try:
        summary = profile_manager.get_profile_summary(profile_id)
        
        if "error" in summary:
            raise HTTPException(404, summary["error"])
        
        return summary
        
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Failed to get profile: {exc}")


@app.post("/api/execution/profiles/{profile_id}/apply")
async def apply_execution_profile(profile_id: str, request: dict, http_request: Request):
    """
    Apply an execution profile to a project.
    
    Args:
        profile_id: Profile to apply
        request: { "project_id": "string", "project": {...},
                   "persist": true, "replace_overrides": false }
        With persist=false, transform the supplied form without saving it.
    
    Returns:
        Updated project configuration
    """
    from .execution_profiles import profile_manager
    
    try:
        project_id = request.get("project_id")
        project_body = request.get("project") if isinstance(request.get("project"), dict) else {}
        if not project_id:
            project_id = project_body.get("id")

        # Draft application uses the form body and never loads or saves a project.
        persist = request.get("persist", True) is not False
        if persist and project_id:
            _require_sdlc_access(http_request, project_id)
        else:
            _require_sdlc_session(http_request)
        project = sdlc_project_manager.get_project(project_id) if persist and project_id else None
        if project is not None:
            project_dict = project.model_dump()
        elif project_body:
            project_dict = project_body
        else:
            raise HTTPException(400, "project_id is required")

        # Apply profile
        updated = profile_manager.apply_to_project(
            profile_id, project_dict,
            replace_overrides=request.get("replace_overrides") is True,
        )

        # Persist only when we loaded a saved project
        if project is not None:
            updated_project = SDLCProjectConfig.model_validate(updated)
            sdlc_project_manager.save_project(updated_project)
        
        return {
            "success": True,
            "project_id": project_id,
            "profile": profile_id,
            "message": f"Profile '{profile_id}' applied successfully",
            "project": updated
        }
        
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to apply profile: {exc}")


@app.get("/api/ai/providers")
async def get_ai_providers():
    """Get list of available AI providers"""
    providers = [
        {
            "id": "ollama",
            "name": "Ollama (محلی)",
            "available": True,  # TODO: Check if ollama is actually running
            "description": "Local LLM server"
        },
        {
            "id": "codex",
            "name": "Codex CLI",
            "available": False,  # TODO: Check if codex CLI is available
            "description": "Kiro Codex CLI"
        },
        {
            "id": "claude",
            "name": "Claude CLI",
            "available": False,  # TODO: Check if claude CLI is available
            "description": "Anthropic Claude CLI"
        }
    ]
    return providers


@app.get("/api/ai/providers/{provider_id}/status", dependencies=[Depends(_cli_account)])
async def get_provider_status(provider_id: str):
    """Get status of a specific AI provider"""
    # TODO: Implement actual status checks
    return {"provider": provider_id, "available": provider_id == "ollama", "message": ""}


# ============================================================================
# Project Creation API Endpoints
# ============================================================================

from .project_creation_models import (
    StartConversationRequest,
    ConversationMessageRequest,
    UpdateSpecificationRequest,
    FinalizeConfigurationRequest,
    ConversationResponse,
    CreationProgressResponse,
    ProjectSpecification,
)
from .project_conversation import ConversationService, ConversationError
from .technology_registry import get_registry, get_technologies_for_stage
from .project_orchestration import ProjectOrchestrationService, OrchestrationError

# Initialize conversation service
_conversation_service: ConversationService | None = None
_orchestration_service: ProjectOrchestrationService | None = None

def get_conversation_service() -> ConversationService:
    """Get or create conversation service"""
    global _conversation_service
    if _conversation_service is None:
        storage_path = Path("data/conversations")
        _conversation_service = ConversationService(storage_path, catalog=_stage_catalog())
    return _conversation_service

def _register_created_project(job):
    spec = job.config.specification
    root = Path(job.created_root_path)
    if job.team_id:
        user = accounts.get_user(job.owner_user_id)
        if not user or not user.get("is_active") or not any(
            row["team_id"] == job.team_id and row["membership_role"] == "team_admin"
            for row in accounts.list_team_memberships(job.owner_user_id)
        ):
            raise RuntimeError("Project administrator no longer active.")
    mono = spec.repository_strategy == "monorepo"
    project = SDLCProjectConfig(
        id=spec.project_id, name=spec.project_name, description=spec.description,
        repository_strategy="monorepo" if mono else "multi_repository",
        workflow=ProjectWorkflowConfig(stages=spec.enabled_stages),
        agents={stage: AgentConfig(enabled=True, project_path=str(
            root / stage if mono else root.parent / f"{spec.project_id}-{stage}"
        )) for stage in spec.enabled_stages},
    )
    if mono:
        project.monorepo.workspace_root = str(root)
    _save_new_project(project, job.team_id or None)


def _check_creation(request: Request, session_id: str):
    session = _require_team_admin(request)
    if session:
        try:
            job = get_orchestration_service().get_orchestration(session_id)
        except OrchestrationError as exc:
            raise HTTPException(404, "Creation not found.") from exc
        if job.owner_user_id != session["user"]["id"] or not any(
            m["team_id"] == job.team_id and m["membership_role"] == "team_admin" for m in session["memberships"]
        ):
            raise HTTPException(403, "Private creation.")


def get_orchestration_service() -> ProjectOrchestrationService:
    """Get or create orchestration service"""
    global _orchestration_service
    if _orchestration_service is None:
        storage_path = Path("data/orchestrations")
        _orchestration_service = ProjectOrchestrationService(storage_path, _register_created_project)
    return _orchestration_service


def _check_project_draft(request: Request, session_id: str):
    session = _require_team_admin(request)
    if session:
        try:
            draft = get_conversation_service().get_conversation(session_id)
        except ConversationError as exc:
            raise HTTPException(404, "Conversation not found.") from exc
        if draft.owner_user_id != session["user"]["id"]:
            raise HTTPException(403, "Private draft.")


@app.post("/api/project-creation/conversations", response_model=ConversationResponse)
async def start_conversation(body: StartConversationRequest, request: Request):
    """Start a new project creation conversation"""
    session = _require_team_admin(request)
    try:
        service = get_conversation_service()
        conversation = service.create_conversation(
            initial_idea=body.initial_idea,
            owner=session["user"]["id"] if session else "",
            language=body.language
        )
        
        # Generate initial AI response
        try:
            conversation, ai_response = service.add_user_message(
                session_id=conversation.session_id,
                message=body.initial_idea,
                provider_id="ollama",
                model_name="qwen3.5:0.8b"
            )
        except Exception as exc:
            # If AI fails, still return conversation
            print(f"AI response failed: {exc}")
            ai_response = "I understand you want to create a project. Could you tell me more about what features you need?"
        
        return ConversationResponse(
            session_id=conversation.session_id,
            state=conversation.state,
            messages=conversation.messages,
            specification=conversation.specification,
            suggestions=[ai_response] if ai_response else []
        )
    except Exception as exc:
        raise HTTPException(500, f"Failed to start conversation: {exc}")


@app.post("/api/project-creation/conversations/{session_id}/messages", response_model=ConversationResponse)
async def send_message(session_id: str, body: ConversationMessageRequest, request: Request):
    """Send a message in the conversation and get AI response"""
    _check_project_draft(request, session_id)
    try:
        service = get_conversation_service()
        
        # Get provider from query params (default to ollama)
        provider_id = "ollama"
        model_name = "qwen3.5:0.8b"
        
        conversation, ai_response = service.add_user_message(
            session_id=session_id,
            message=body.message,
            provider_id=provider_id,
            model_name=model_name
        )
        
        return ConversationResponse(
            session_id=conversation.session_id,
            state=conversation.state,
            messages=conversation.messages,
            specification=conversation.specification,
            suggestions=[ai_response] if ai_response else []
        )
    except ConversationError as exc:
        raise HTTPException(404, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to send message: {exc}")


@app.get("/api/project-creation/conversations/{session_id}", response_model=ConversationResponse)
async def get_conversation(session_id: str, request: Request):
    """Get current conversation state"""
    _check_project_draft(request, session_id)
    try:
        service = get_conversation_service()
        conversation = service.get_conversation(session_id)
        
        return ConversationResponse(
            session_id=conversation.session_id,
            state=conversation.state,
            messages=conversation.messages,
            specification=conversation.specification,
            suggestions=[]
        )
    except ConversationError as exc:
        raise HTTPException(404, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to get conversation: {exc}")


@app.put("/api/project-creation/conversations/{session_id}/specification")
async def update_specification(session_id: str, body: UpdateSpecificationRequest, request: Request):
    """Manually update project specification"""
    _check_project_draft(request, session_id)
    try:
        service = get_conversation_service()
        conversation = service.update_specification(
            session_id=session_id,
            specification=body.specification
        )
        
        return {
            "success": True,
            "session_id": session_id,
            "specification": conversation.specification
        }
    except ConversationError as exc:
        raise HTTPException(404, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to update specification: {exc}")


@app.get("/api/project-creation/technologies")
async def get_technologies():
    """Get all available technologies"""
    try:
        registry = get_registry()
        return {
            "technologies": [tech.model_dump() for tech in registry.technologies],
            "total": len(registry.technologies)
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get technologies: {exc}")


@app.get("/api/project-creation/technologies/{stage}")
async def get_stage_technologies(stage: str):
    """Get technologies compatible with a specific stage"""
    try:
        technologies = get_technologies_for_stage(stage)
        return {
            "stage": stage,
            "technologies": [tech.model_dump() for tech in technologies],
            "total": len(technologies)
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get stage technologies: {exc}")


@app.post("/api/project-creation/create")
async def create_project_from_conversation(body: FinalizeConfigurationRequest, request: Request):
    """Create project from finalized configuration with orchestration"""
    session = _require_team_admin(request)
    team_id = _creation_team(request)
    try:
        config = body.config
        spec = config.specification
        
        # Validate specification
        if not spec.project_name:
            raise HTTPException(400, "Project name is required")
        if not spec.enabled_stages:
            raise HTTPException(400, "At least one stage must be enabled")
        
        _validate_stage_ids(spec.enabled_stages)

        # Create orchestration
        service = get_orchestration_service()
        await get_orchestration_service()._validate(config)
        if sdlc_project_manager.get_project(spec.project_id):
            raise HTTPException(409, "Project already exists.")
        orchestration = service.create_orchestration(
            config, owner=session["user"]["id"] if session else "", team_id=team_id or ""
        )
        
        # Start execution in background
        asyncio.create_task(service.execute_orchestration(orchestration.session_id))
        
        return {
            "success": True,
            "session_id": orchestration.session_id,
            "status": "executing",
            "message": "Project creation started"
        }
        
    except HTTPException:
        raise
    except OrchestrationError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(500, f"Failed to create project: {exc}")


@app.get("/api/project-creation/progress/{session_id}")
async def get_creation_progress(session_id: str, request: Request):
    """Get project creation progress"""
    _check_creation(request, session_id)
    try:
        service = get_orchestration_service()
        orchestration = service.get_orchestration(session_id)
        
        # Calculate progress
        total_steps = len(orchestration.steps)
        completed_steps = sum(
            1 for step in orchestration.steps
            if step.status in ("completed", "skipped")
        )
        progress_percentage = (completed_steps / total_steps * 100) if total_steps > 0 else 0
        
        # Get current step
        current_step = ""
        for step in orchestration.steps:
            if step.status == "running":
                current_step = step.description
                break
        
        return {
            "session_id": session_id,
            "status": orchestration.status,
            "current_step": current_step,
            "progress_percentage": progress_percentage,
            "steps": [
                {
                    "step_id": step.step_id,
                    "description": step.description,
                    "status": step.status,
                    "error": step.error
                }
                for step in orchestration.steps
            ],
            "error": orchestration.error,
            "created_project_id": orchestration.created_project_id,
            "created_root_path": orchestration.created_root_path,
            "created_repositories": orchestration.created_repositories
        }
    except OrchestrationError as exc:
        raise HTTPException(404, str(exc))
    except Exception as exc:
        raise HTTPException(500, f"Failed to get progress: {exc}")


@app.get("/api/project-creation/progress/{session_id}/stream")
async def stream_creation_progress(session_id: str, request: Request):
    """Stream project creation progress via SSE"""
    _check_creation(request, session_id)
    try:
        service = get_orchestration_service()
        
        async def event_generator():
            async for data in service.stream_progress(session_id):
                yield data
        
        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
            }
        )
    except Exception as exc:
        raise HTTPException(500, f"Failed to stream progress: {exc}")


@app.post("/api/project-creation/cancel/{session_id}")
async def cancel_creation(session_id: str, request: Request):
    """Cancel an ongoing project creation"""
    _check_creation(request, session_id)
    try:
        service = get_orchestration_service()
        cancelled = service.cancel_orchestration(session_id)
        
        return {
            "session_id": session_id,
            "cancelled": cancelled,
            "message": "Cancellation requested" if cancelled else "Orchestration not running"
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to cancel: {exc}")


@app.get("/api/project-creation/templates")
async def get_scaffolding_templates():
    """Get all available scaffolding templates"""
    try:
        from .scaffolding import Scaffolder
        scaffolder = Scaffolder()
        
        templates_by_stage = {}
        for stage in ["frontend", "backend", "testing", "deployment", "analysis"]:
            technologies = scaffolder.get_available_technologies(stage)
            templates_by_stage[stage] = technologies
        
        return {
            "templates": templates_by_stage,
            "total": sum(len(techs) for techs in templates_by_stage.values())
        }
    except Exception as exc:
        raise HTTPException(500, f"Failed to get templates: {exc}")


@app.get("/api/project-creation/templates/{technology}/{stage}")
async def get_template_info(technology: str, stage: str):
    """Get detailed information about a specific template"""
    try:
        from .scaffolding import Scaffolder
        scaffolder = Scaffolder()
        
        info = scaffolder.get_template_info(technology, stage)
        
        if not info:
            raise HTTPException(404, f"Template not found: {technology} for {stage}")
        
        return info
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Failed to get template info: {exc}")


@app.get("/api/ai/providers/{provider_id}/models", dependencies=[Depends(_cli_account)])
async def get_provider_models(provider_id: str):
    """Get available models for a specific provider"""
    if provider_id == "ollama":
        try:
            models = await get_ollama_models()
            return models
        except Exception as e:
            return []
    elif provider_id == "codex":
        # Codex uses whatever models are configured in the CLI
        return []
    elif provider_id == "claude":
        # Claude CLI models
        return [
            {"name": "claude-sonnet-4-20250514", "family": "claude-4", "parameters": "", "quantization": ""},
            {"name": "claude-3-5-sonnet-20241022", "family": "claude-3.5", "parameters": "", "quantization": ""},
        ]
    return []


@app.post("/api/ai/providers/{provider_id}/refresh", dependencies=[Depends(_cli_account)])
async def refresh_provider_models(provider_id: str):
    """Refresh model list for a specific provider"""
    # For ollama, trigger a refresh
    if provider_id == "ollama":
        try:
            await get_ollama_models()
            return {"status": "success"}
        except Exception as e:
            raise HTTPException(500, f"Failed to refresh models: {e}")
    return {"status": "success"}


# ===== AGENT CHAT ENDPOINT =====

@app.post("/api/agent/chat")
async def agent_chat(request: dict):
    """
    Run a coding agent (Ollama or OpenAI-compatible) with tool calling.
    
    Request body:
    {
        "provider": "ollama" | "avalai" | "openai",
        "model": "qwen3:4b",
        "messages": [{"role": "user", "content": "..."}],
        "workdir": "frontend",  // relative to project root
        "extra_read_dirs": ["backend"]  // optional
    }
    """
    from .services import OllamaCodingAgent, OpenAICodingAgent
    from dotenv import load_dotenv
    
    load_dotenv()
    
    provider = request.get("provider", "ollama")
    model = request.get("model")
    messages = request.get("messages", [])
    workdir_rel = request.get("workdir", ".")
    extra_read_dirs_rel = request.get("extra_read_dirs", [])
    
    if not model:
        raise HTTPException(400, "model is required")
    if not messages:
        raise HTTPException(400, "messages is required")
    
    # Resolve paths
    project_root = Path(__file__).parent.parent.parent
    workdir = (project_root / workdir_rel).resolve()
    if not workdir.is_dir():
        raise HTTPException(400, f"workdir '{workdir_rel}' does not exist")
    
    extra_read_dirs = []
    for extra_rel in extra_read_dirs_rel:
        extra_path = (project_root / extra_rel).resolve()
        if extra_path.is_dir():
            extra_read_dirs.append(extra_path)
    
    try:
        if provider == "ollama":
            base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
            agent = OllamaCodingAgent(base_url=base_url, model=model)
        elif provider in ("avalai", "openai"):
            if provider == "avalai":
                api_key = personal_credentials.ai_key("avalai") or os.getenv("AVALAI_API_KEY")
                base_url = os.getenv("AVALAI_BASE_URL", "https://api.avalai.ir/v1")
            else:  # openai
                api_key = personal_credentials.ai_key("openai") or os.getenv("OPENAI_API_KEY")
                base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
            
            if not api_key:
                raise HTTPException(400, f"{provider.upper()}_API_KEY not set in .env")
            
            agent = OpenAICodingAgent(api_key=api_key, base_url=base_url, model=model)
        else:
            raise HTTPException(400, f"Unsupported provider: {provider}")
        
        response, changes = await agent.run(
            messages=messages,
            workdir=workdir,
            extra_read_dirs=extra_read_dirs if extra_read_dirs else None,
        )
        
        return {
            "response": response,
            "changes": [{"file": c.file, "kind": c.kind, "description": c.description} for c in changes],
        }
    except RuntimeError as exc:
        raise HTTPException(500, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(500, f"Agent execution failed: {exc}") from exc


@app.get("/api/sdlc/projects/{project_id}/ai-settings")
async def get_project_ai_settings(project_id: str, request: Request):
    """Get AI provider and model settings for a project"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    _require_sdlc_access(request, project_id)
    return project.ai_settings.model_dump()


@app.put("/api/sdlc/projects/{project_id}/ai-settings")
async def update_project_ai_settings(project_id: str, settings: dict, request: Request):
    """Update AI provider and model settings for a project"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    _require_sdlc_access(request, project_id)
    
    try:
        previous = project.ai_settings
        updated = ProjectAISettings.model_validate({**previous.model_dump(), **settings})
        for stage, agent in project.agents.items():
            old = previous.stage_providers.get(stage)
            new = updated.stage_providers.get(stage)
            if (old != new or previous.get_provider_for_stage(stage) != updated.get_provider_for_stage(stage)
                    or (updated.get_provider_for_stage(stage)[2] and
                        (previous.codex_profile, previous.reasoning_effort) !=
                        (updated.codex_profile, updated.reasoning_effort))):
                agent.runner = StageRunner.auto
                agent.provider_override = agent.model_override = None
                agent.codex_profile = agent.reasoning_effort = ""
        project.ai_settings = updated
        # Save the project
        sdlc_project_manager.save_project(project)
        return project.ai_settings.model_dump()
    except Exception as exc:
        raise HTTPException(400, f"Invalid AI settings: {exc}")


@app.get("/api/sdlc/projects/{project_id}/stage-config/{stage}", dependencies=[Depends(_require_sdlc_access)])
async def get_stage_provider_config(project_id: str, stage: str):
    """Get the resolved provider and model configuration for a specific stage"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    
    agent_config = project.agents.get(stage)
    provider_info = await ProviderResolutionService().get_provider_info_for_stage(stage, project, agent_config)
    
    return {
        **provider_info,
        "effective_config": project.ai_settings.get_effective_config_for_stage(stage),
        "agent_has_override": bool(agent_config and (agent_config.provider_override or agent_config.model_override)),
    }


# ===== END SDLC API ENDPOINTS =====

# ===== RELEASE MANAGEMENT API =====

async def collect_integrated_tasks() -> list[IntegratedTask]:
    """Every DWS and SDLC task whose branch was merged into develop, one entry per (task, repository)."""
    found: list[IntegratedTask] = []
    for task in await sdlc_task_manager.list_tasks():
        for key, repo in task.repos.items():
            integration = repo.integration
            if integration.merged_into_develop and integration.history:
                found.append(IntegratedTask(
                    task_id=task.base_task.task_id, workflow="SDLC", title=task.title, status=task.sdlc_status.value,
                    project_id=task.project_config_id, repository_id=repository_id_for(repo.path), repository_path=repo.path,
                    repository_name=Path(repo.path).name, branch=repo.branch,
                    merges=[MergeEntry.model_validate(entry) for entry in integration.history]))
    for state in tasks.values():
        integration = state.git_integration
        if integration.merged_into_develop and integration.history and integration.repo_root:
            found.append(IntegratedTask(
                task_id=state.task_id, workflow="DWS", title=state.session_name or state.task_id, status=state.status.value,
                repository_id=repository_id_for(integration.repo_root), repository_path=integration.repo_root,
                repository_name=Path(integration.repo_root).name, branch=state.branch,
                merges=[MergeEntry.model_validate(entry) for entry in integration.history]))
    return found


async def validation_plan_for(repository_path: str, task_ids: list[str]) -> list[dict]:
    """The project's own setup/test commands for this repository, as paths relative to the repository root."""
    root = Path(repository_path)
    plan: list[dict] = []

    def add(kind: str, command_text: str, folder: Path) -> None:
        try:
            relative = folder.resolve().relative_to(root.resolve()).as_posix()
        except ValueError:
            relative = ""
        step = {"kind": kind, "command": command_text.strip(), "working_directory": "" if relative == "." else relative}
        if step["command"] and step not in plan:
            plan.append(step)

    for task_id in task_ids:
        sdlc = await sdlc_task_manager.load_task(task_id)
        if sdlc:
            project = sdlc_project_manager.get_project(sdlc.project_config_id)
            for stage, config in (project.agents.items() if project else []):
                folder_text = project.stage_path(stage)
                if not config.enabled or not folder_text:
                    continue
                folder = Path(folder_text).expanduser()
                stage_root = await git_root(folder)
                if stage_root is None or str(stage_root) != repository_path:
                    continue
                add("setup", config.setup_command or "", folder)
                configured = (config.test_instructions or {}).get("working_directory") or ""
                add("test", (config.test_instructions or {}).get("command") or "", folder / configured)
            continue
        for state in tasks.values():
            if state.task_id == task_id and state.test_command:
                add("test", state.test_command, root / (state.test_working_directory or ""))
    return plan


def release_token(repository_path: str) -> str | None:
    """Resolve the fetch credential. GitRepo.push independently verifies the current actor."""
    target = str(Path(repository_path).expanduser().resolve())
    for project in sdlc_project_manager.list_projects():
        for stage in project.agents:
            folder = project.stage_path(stage)
            repository = project.stage_repository(stage)
            if repository.mode.value == "none" or not folder:
                continue
            if str(Path(folder).expanduser().resolve()) == target:
                return sdlc_project_manager.github_token(project.id, stage) or None
    return None


release_manager = ReleaseManager(ReleaseStore(Path("data/releases")), collect_integrated_tasks, validation_plan_for, release_token)


class ReleaseCreateRequest(BaseModel):
    version: str
    repository_id: str
    task_ids: list[str]
    start: bool = True


def _release_or_404(release_id: str):
    release = release_manager.store.get(release_id)
    if release is None:
        raise HTTPException(404, f"Release {release_id} not found")
    return release


def _release_action(action):
    try:
        return action()
    except ReleaseInputError as exc:
        raise HTTPException(422, str(exc)) from exc
    except ReleaseError as exc:
        raise HTTPException(409, str(exc)) from exc


async def _release_scope(request: Request):
    """Only expose a release when every included task is in scope."""
    session = _require_sdlc_session(request)
    if not session or session["user"].get("is_super_admin"):
        return None
    ids = set()
    for task in await sdlc_task_manager.list_tasks():
        if accounts.has_permission(session["user"], "release.manage", project_id=task.project_config_id):
            ids.add(task.base_task.task_id)
    return ids


def _release_visible(release, scope):
    return scope is None or bool(release.tasks and all(
        item.workflow == "SDLC" and item.task_id in scope for item in release.tasks
    ))


async def _check_release(request: Request, release_id: str):
    scope = await _release_scope(request)
    if not _release_visible(_release_or_404(release_id), scope):
        raise HTTPException(403, "Release outside your scope.")


@app.get("/api/releases/repositories")
async def list_release_repositories(request: Request):
    """Repositories that have at least one task merged into develop."""
    scope = await _release_scope(request)
    if scope is None:
        return await release_manager.repositories()
    counts = {}
    for task in await release_manager.integrated_tasks():
        if task.workflow == "SDLC" and task.task_id in scope:
            counts[task.repository_id] = counts.get(task.repository_id, 0) + 1
    return [{**repo, "tasks": counts[repo["id"]]} for repo in await release_manager.repositories()
            if repo["id"] in counts]


@app.get("/api/releases/eligible-tasks")
async def list_release_tasks(request: Request, repository_id: str = "", q: str = "", workflow: str = "", status: str = "", eligible_only: bool = False):
    """Tasks merged into develop, with their unreleased changes; searchable by id/title, workflow and task status."""
    scope = await _release_scope(request)
    rows = await release_manager.eligible_tasks()
    if scope is not None:
        rows = [r for r in rows if r["workflow"] == "SDLC" and r["task_id"] in scope]
        visible = {r.id for r in release_manager.store.list() if _release_visible(r, scope)}
        for row in rows:
            if any(r["id"] not in visible for r in row["releases"]):
                row["releases"] = [r for r in row["releases"] if r["id"] in visible]
                row["reason"] = ""
    needle = q.strip().lower()
    return [row for row in rows
            if (not repository_id or row["repository_id"] == repository_id)
            and (not workflow or row["workflow"].lower() == workflow.lower())
            and (not status or row["status"] == status)
            and (not eligible_only or row["eligible"])
            and (not needle or needle in row["task_id"].lower() or needle in row["title"].lower() or needle in row["branch"].lower())]


@app.get("/api/releases/by-task/{task_id}")
async def releases_of_task(request: Request, task_id: str):
    """Release versions a task participates in (any status except cancelled)."""
    scope = await _release_scope(request)
    return [row for row in release_manager.releases_for_task(task_id)
            if scope is None or _release_visible(_release_or_404(row["id"]), scope)]


@app.get("/api/releases")
async def list_releases(request: Request, status: str = "", repository_id: str = "", q: str = ""):
    needle = q.strip().lower()
    scope = await _release_scope(request)
    return [release for release in release_manager.store.list()
            if _release_visible(release, scope) and (not status or release.status.value == status)
            and (not repository_id or release.repository_id == repository_id)
            and (not needle or needle in release.version.lower() or any(needle in task.task_id.lower() for task in release.tasks))]


@app.post("/api/releases", status_code=202)
async def create_release(request: Request, body: ReleaseCreateRequest, user: str = Depends(require_admin)):
    """Create a release from selected tasks and start building/validating its branch in the background."""
    scope = await _release_scope(request)
    if scope is not None:
        matching = [task for task in await release_manager.integrated_tasks()
                    if task.repository_id == body.repository_id and task.task_id in body.task_ids]
        if not set(body.task_ids) <= scope or any(t.workflow != "SDLC" for t in matching):
            raise HTTPException(403, "Task outside your release scope.")
    try:
        return await release_manager.create(body.version, body.repository_id, body.task_ids, user, body.start)
    except ReleaseInputError as exc:
        raise HTTPException(422, str(exc)) from exc
    except ReleaseError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/releases/{release_id}", dependencies=[Depends(_check_release)])
async def get_release(release_id: str):
    return _release_or_404(release_id)


@app.post("/api/releases/{release_id}/start", dependencies=[Depends(_check_release)], status_code=202)
async def start_release(release_id: str, _: str = Depends(require_admin)):
    _release_or_404(release_id)
    try:
        return await release_manager.start(release_id)
    except ReleaseError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/api/releases/{release_id}/approve", dependencies=[Depends(_check_release)], status_code=202)
async def approve_release(release_id: str, user: str = Depends(require_admin)):
    """The human release approval: only now is the release branch merged into sandbox (in the background)."""
    _release_or_404(release_id)
    return _release_action(lambda: release_manager.approve(release_id, user))


@app.post("/api/releases/{release_id}/retry", dependencies=[Depends(_check_release)], status_code=202)
async def retry_release(release_id: str, _: str = Depends(require_admin)):
    _release_or_404(release_id)
    return _release_action(lambda: release_manager.retry(release_id))


@app.post("/api/releases/{release_id}/rebuild", dependencies=[Depends(_check_release)], status_code=202)
async def rebuild_release(release_id: str, _: str = Depends(require_admin)):
    _release_or_404(release_id)
    return _release_action(lambda: release_manager.rebuild(release_id))


@app.post("/api/releases/{release_id}/cancel", dependencies=[Depends(_check_release)])
async def cancel_release(release_id: str, _: str = Depends(require_admin)):
    _release_or_404(release_id)
    return _release_action(lambda: release_manager.cancel(release_id))


# ===== END RELEASE MANAGEMENT API =====


# The Windows registry often maps .js to text/plain, which browsers refuse to run as a module script.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")

# ============================================================================
# Stage-specific MCP Configuration API
# ============================================================================

from .stage_mcp_manager import mcp_registry, StageMCPManager

@app.get("/api/mcp/servers", dependencies=[Depends(_require_sdlc_session)])
async def list_available_mcp_servers():
    """List all available MCP servers"""
    return {"servers": mcp_registry.list_servers()}

@app.get("/api/mcp/servers/{server_name}", dependencies=[Depends(_require_sdlc_session)])
async def get_mcp_server_info(server_name: str):
    """Get information about a specific MCP server"""
    info = mcp_registry.get_server_info(server_name)
    if not info:
        raise HTTPException(404, f"MCP server {server_name} not found")
    return {"server": server_name, **info}

@app.get("/api/sdlc/projects/{project_id}/stages/{stage}/mcp", dependencies=[Depends(_require_sdlc_access)])
async def get_stage_mcp_config(project_id: str, stage: str):
    """Get MCP configuration for a specific stage"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
        
    agent_config = project.agents.get(stage)
    if not agent_config:
        raise HTTPException(404, f"Stage {stage} not found in project")
        
    return {
        "stage": stage,
        "mcp_servers": agent_config.mcp_servers,
        "mcp_failure_mode": agent_config.mcp_failure_mode,
        "mcp_config": agent_config.mcp_config
    }

@app.put("/api/sdlc/projects/{project_id}/stages/{stage}/mcp", dependencies=[Depends(_project_admin)])
async def update_stage_mcp_config(project_id: str, stage: str, config: dict):
    """Update MCP configuration for a specific stage"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
        
    agent_config = project.agents.get(stage)
    if not agent_config:
        raise HTTPException(404, f"Stage {stage} not found in project")
        
    # Update MCP configuration
    if "mcp_servers" in config:
        agent_config.mcp_servers = config["mcp_servers"]
    if "mcp_failure_mode" in config:
        agent_config.mcp_failure_mode = config["mcp_failure_mode"]
    if "mcp_config" in config:
        agent_config.mcp_config = config["mcp_config"]
        
    # Save updated project
    sdlc_project_manager.save_project(project)
    
    return {
        "success": True,
        "stage": stage,
        "mcp_servers": agent_config.mcp_servers,
        "mcp_config": agent_config.mcp_config
    }

@app.post("/api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}", dependencies=[Depends(_project_admin)])
async def add_mcp_server_to_stage(
    project_id: str, 
    stage: str, 
    server_name: str,
    config: dict = None
):
    """Add an MCP server to a stage"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
        
    agent_config = project.agents.get(stage)
    if not agent_config:
        raise HTTPException(404, f"Stage {stage} not found in project")
        
    # Check if server exists in registry
    server_info = mcp_registry.get_server_info(server_name)
    if not server_info:
        raise HTTPException(404, f"MCP server {server_name} not found in registry")
        
    # Add server to stage
    if server_name not in agent_config.mcp_servers:
        agent_config.mcp_servers.append(server_name)
        
    # Set configuration
    if config:
        agent_config.mcp_config[server_name] = config
    else:
        # Use defaults
        agent_config.mcp_config[server_name] = {
            "enabled": True,
            "trigger": server_info.get("default_trigger", "on_completion"),
            "timeout": 30,
            "retry_count": 3,
            "custom_params": {}
        }
        
    # Save updated project
    sdlc_project_manager.save_project(project)
    
    return {
        "success": True,
        "stage": stage,
        "server": server_name,
        "config": agent_config.mcp_config[server_name]
    }

@app.delete("/api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}", dependencies=[Depends(_project_admin)])
async def remove_mcp_server_from_stage(project_id: str, stage: str, server_name: str):
    """Remove an MCP server from a stage"""
    project = sdlc_project_manager.get_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
        
    agent_config = project.agents.get(stage)
    if not agent_config:
        raise HTTPException(404, f"Stage {stage} not found in project")
        
    # Remove server
    if server_name in agent_config.mcp_servers:
        agent_config.mcp_servers.remove(server_name)
        
    # Remove config
    if server_name in agent_config.mcp_config:
        del agent_config.mcp_config[server_name]
        
    # Save updated project
    sdlc_project_manager.save_project(project)
    
    return {
        "success": True,
        "stage": stage,
        "removed": server_name
    }


# ------------------------------------------------------------------ notifications
def _notification_user(request: Request) -> dict[str, Any]:
    """Authenticated account for the bell menu, or 401 when auth is enabled."""
    session = _require_sdlc_session(request)
    if session is None:
        raise HTTPException(401, "Login is required for notifications.")
    return session["user"]


@app.get("/api/notifications")
async def get_notifications(request: Request, page: int = Query(1, ge=1),
                             page_size: int = Query(5, ge=1, le=50)):
    user = _notification_user(request)
    tasks = [task.model_dump() for task in await sdlc_task_manager.list_tasks()]
    try:
        await asyncio.to_thread(notifications.sync_for_tasks, tasks)
    except Exception as exc:  # the list still works if the sync write fails
        logging.getLogger("taskloom.notifications").warning("sync failed: %s", exc)
    return await asyncio.to_thread(notifications.list_for_user, user, page=page, page_size=page_size)


@app.post("/api/notifications/{notification_id}/read")
async def read_notification(notification_id: str, request: Request):
    user = _notification_user(request)
    await asyncio.to_thread(notifications.mark_read, str(user["id"]), notification_id)
    return {"ok": True}


@app.post("/api/notifications/read-all")
async def read_all_notifications(request: Request):
    user = _notification_user(request)
    await asyncio.to_thread(notifications.mark_all_read, str(user["id"]))
    return {"ok": True}


@app.delete("/api/notifications/{notification_id}")
async def remove_notification(notification_id: str, request: Request):
    user = _notification_user(request)
    await asyncio.to_thread(notifications.delete_one, str(user["id"]), notification_id)
    return {"ok": True}


@app.delete("/api/notifications")
async def remove_all_notifications(request: Request):
    user = _notification_user(request)
    await asyncio.to_thread(notifications.delete_all, str(user["id"]))
    return {"ok": True}

# Register the frontend fallback after every API route.
dist = Path(__file__).parents[2] / "frontend" / "dist"
if dist.exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "API route not found")
        return FileResponse(dist / "index.html")
