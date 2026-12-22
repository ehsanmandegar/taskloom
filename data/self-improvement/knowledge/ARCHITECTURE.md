# TaskLoom Architecture

## Overview

TaskLoom is a local-first AI development platform. All state is stored as JSON files; there is no database.
A single FastAPI process serves both the REST API and the built React SPA.

```
Browser (React SPA, port 5173 dev / 8003 prod)
    │  HTTP/JSON + SSE
    ▼
FastAPI (backend/app/main.py, default :8003)
    ├── Classic task routes   → services.py (Codex/Claude Code CLI, session-based)
    ├── SDLC routes           → sdlc_runner.py, services.SDLCTaskManager
    ├── Git/release routes    → git_flow.py, releases.py
    └── MCP server (stdio)    → guide_mcp.py (read-only Markdown knowledge)

Storage (JSON files only)
    data/projects/<id>.json        SDLCProjectConfig
    data/tasks/<id>/task.json      SDLCTask
    data/releases/<id>.json        Release
    data/secrets.json              Encrypted GitHub tokens (DPAPI on Windows)
    ~/.taskloom/sessions.json      Classic task sessions
```

## Key Modules

| File | Purpose |
|------|---------|
| `backend/app/main.py` | FastAPI app, all routes (~100 endpoints), lifespan |
| `backend/app/models.py` | All Pydantic models: TaskState, SDLCTask, SDLCProjectConfig, AgentConfig, etc. |
| `backend/app/services.py` | Classic task execution, Ollama agent, provider resolution, project/task managers |
| `backend/app/sdlc_runner.py` | Multi-stage executor: runner selection, stage prompts, test execution |
| `backend/app/git_flow.py` | Branch creation, task integration, merge to `develop` |
| `backend/app/releases.py` | Release state machine, cherry-pick isolation, sandbox merge |
| `backend/app/project_builder.py` | Auto-build a project from a free-text idea |
| `backend/app/sdlc_policy.py` | Automation policy: auto-approve, auto-retry, risk assessment |
| `backend/app/providers.py` | AI provider registry (Ollama, Claude, Codex) |
| `backend/app/secret_store.py` | DPAPI-encrypted GitHub token storage |
| `frontend/src/main.jsx` | Classic task UI |
| `frontend/src/sdlc_dashboard.jsx` | SDLC kanban dashboard, project/task management |
| `frontend/src/release_management.jsx` | Release management UI |

## SDLC Pipeline State Machine

```
created → analyzing → human_review → analysis_approved
       → backend_running → backend_review
       → frontend_running → frontend_review
       → testing (qa) → qa_review
       → analyst_final_review → pending_approval → done
```

Each transition is controlled by `ProjectWorkflowConfig` flags (see CONVENTIONS.md).

## Git Branching Model

```
sandbox (permanent base)
    └── SDLC-1001 (task branch, created from sandbox)
         └── merged into develop (via --no-ff on approval)
              └── cherry-picked into release/<version>
                   └── merged into sandbox (human-approved)
```

## AI Provider Priority

For each stage, model selection follows:
1. `AgentConfig.provider_override` + `model_override` (agent-level)
2. `ProjectAISettings.stage_providers[stage]` (stage-level)
3. `ProjectAISettings.default_provider` + `default_model` (project-level)
4. `OLLAMA_MODEL` environment variable
5. Hardcoded fallback: `qwen3:4b`

## Concurrency & Safety

- File-level locks (`data/tasks/<id>/.lock`) with optimistic versioning (version field, 409 on conflict)
- `data/tasks/.server.lock` ensures only one active server instance writes task state
- Atomic inbox claim via `os.rename` (prevents double-processing of human interventions)
- No force-push, no branch deletion, no commit on protected branches (sandbox/develop/main/master/release/*)
