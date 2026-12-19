# Backend Architecture

## Overview

The TaskLoom backend is a FastAPI-based application that orchestrates SDLC workflows, manages Git operations, and integrates with multiple AI agent providers (Ollama, Codex, Claude Code).

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      FastAPI Layer                          │
│  (main.py - Routes, Middleware, Request/Response Handling)  │
└───────────────────────┬─────────────────────────────────────┘
                        │
┌───────────────────────▼─────────────────────────────────────┐
│                   Service Layer                             │
│  (services.py - Business Logic, Orchestration)              │
│                                                             │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐ │
│  │ SDLCTaskManager│  │SDLCProjectMgr  │  │ Agent Runners│ │
│  │                │  │                │  │              │ │
│  │ - Task Lifecycle│ │ - Project CRUD │  │ - Ollama    │ │
│  │ - Stage Control│  │ - Config Mgmt  │  │ - Codex     │ │
│  │ - State Machine│  │ - Model Settings│ │ - Claude    │ │
│  └────────────────┘  └────────────────┘  └──────────────┘ │
└───────────────────────┬─────────────────────────────────────┘
                        │
┌───────────────────────▼─────────────────────────────────────┐
│                 Subsystem Layer                             │
│                                                             │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐ │
│  │ SDLC Subsystem │  │  Git Subsystem │  │ Other Utils  │ │
│  │                │  │                │  │              │ │
│  │ - sdlc_runner  │  │ - git_flow     │  │ - providers  │ │
│  │ - sdlc_policy  │  │ - sdlc_git     │  │ - file_lock  │ │
│  │ - sdlc_git     │  │                │  │ - process    │ │
│  └────────────────┘  └────────────────┘  └──────────────┘ │
└───────────────────────┬─────────────────────────────────────┘
                        │
┌───────────────────────▼─────────────────────────────────────┐
│                   External Systems                          │
│                                                             │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐           │
│  │  Ollama    │  │  Git       │  │  Codex/    │           │
│  │  :11434    │  │  Repos     │  │  Claude    │           │
│  └────────────┘  └────────────┘  └────────────┘           │
└─────────────────────────────────────────────────────────────┘
```

## Core Components

### 1. FastAPI Layer (`main.py`)

**Responsibilities:**
- HTTP route definitions
- Request validation (via Pydantic)
- Response serialization
- CORS middleware
- Static file serving (frontend build)
- Server-Sent Events (SSE) for live updates

**Key Routes:**
- `/api/tasks/*` - Classic task management
- `/api/sdlc/*` - SDLC workflow management
- `/api/projects/*` - Project management
- `/api/releases/*` - Release management
- `/api/health` - Health check

### 2. Service Layer (`services.py`)

#### SDLCTaskManager

**Purpose:** Manages SDLC task lifecycle and state transitions.

**Key Methods:**
```python
class SDLCTaskManager:
    def create_task(request, project) -> SDLCTask
    def execute_stage(task, stage) -> None
    def _advance_or_complete(task) -> None
    def submit_human_response(task, response) -> None
    def _run_agent_async(task, stage) -> AgentResult
```

**State Machine:**
```
created → analyzing → (human_review) → analysis_approved → 
backend_running → n8n_running → frontend_running → testing → 
(revision) → pending_approval → done
```

#### SDLCProjectManager

**Purpose:** Manages SDLC projects and their configuration.

**Key Methods:**
```python
class SDLCProjectManager:
    def create_project(request) -> SDLCProjectConfig
    def get_project(project_id) -> SDLCProjectConfig
    def update_project(project_id, updates) -> SDLCProjectConfig
    def delete_project(project_id) -> None
    def list_projects() -> list[SDLCProjectConfig]
```

#### Agent Runners

**OllamaCodingAgent:**
- Integrates with Ollama API
- Implements tool calling for file operations
- Provides real file editing capability
- Validates all file paths and commands

**BackendAgent (CLI):**
- Wraps Codex/Claude Code CLI
- Manages workspace and Git context
- Handles stdin/stdout communication
- Streams output events

### 3. SDLC Subsystem

#### `sdlc_runner.py`

**Purpose:** Orchestrates stage execution.

**Key Functions:**
```python
async def run_cli_stage(stage, task, project, config, runner) -> AgentResult
async def collect_snapshot_files(stage, project) -> list[SnapshotFile]
def stage_feedback(task, stage) -> str
```

**Runner Selection Logic:**
1. Check config.runner
2. If "auto":
   - Try Ollama if available
   - Fall back to CLI if project_path exists
3. Validate runner availability
4. Execute with appropriate runner

#### `sdlc_policy.py`

**Purpose:** Implements SDLC policies and autonomy levels.

**Policies:**
- Approval gates (analysis, final)
- Revision limits
- Risk assessment
- Autonomous execution

#### `sdlc_git.py`

**Purpose:** SDLC-specific Git integration.

**Key Functions:**
```python
async def prepare_task_branch(task, workdir, base_branch, strategy, stage)
async def ensure_monorepo_workspace(project, token)
async def heal_monorepo_structure(path, project, base)
```

### 4. Git Subsystem

#### `git_flow.py`

**Purpose:** Low-level Git operations.

**Key Classes:**
```python
class GitRepo:
    async def create_branch(name, from_branch)
    async def checkout(branch)
    async def commit(message)
    async def push(branch, force)
    async def merge(source, target)
```

**Monorepo Operations:**
```python
async def create_integration_branch(repo, task_id) -> TaskBranch
async def create_stage_branch_from_integration(repo, task_id, stage) -> TaskBranch
async def merge_stage_into_integration(repo, task_id, stage) -> StageIntegrationResult
async def setup_monorepo_task_worktree(repo, task_id, stage, worktree_path)
async def cleanup_task_worktrees(repo, task_id, stages, worktrees_root)
```

**Branch Naming:**
- Multi-repo: `{task_id}` (e.g., "STSC-1001")
- Monorepo: `{task_id}-{stage}` (e.g., "STSC-1001-backend")
- Integration: `{task_id}` (integration branch in monorepo)

## Data Flow

### Task Creation Flow

```
User Request → FastAPI Route → SDLCTaskManager.create_task() →
Create Task Object → Save to Disk → Enqueue for Execution →
Return Task → Start Background Execution
```

### Stage Execution Flow

```
Dequeue Task → Determine Stage → Select Runner →
Prepare Workspace → Load Context → Execute Agent →
Process Result → Update State → Save Task →
Advance to Next Stage or Complete
```

### Human Intervention Flow

```
Agent Returns needs_human → Create HumanIntervention →
Save to data/human-inbox/pending/ → Notify Frontend →
User Responds → submit_human_response() → Re-execute Stage
```

## Concurrency Model

### Async Architecture

- **FastAPI**: Async request handlers
- **Background Tasks**: `asyncio.create_task()`
- **Blocking Operations**: Run in `ThreadPoolExecutor`

### Locking Strategy

- **File Locks**: Prevent concurrent access to task files
- **Repository Locks**: Prevent concurrent Git operations
- **Process Locks**: Prevent multiple agent executions per workspace

**Lock Hierarchy:**
1. Project lock (highest)
2. Task lock
3. File lock (lowest)

Always acquire locks in order to prevent deadlock.

## Repository Strategy Support

### Monorepo Mode

**Structure:**
- Single physical Git repository
- Multiple logical repositories (stage directories)
- Worktree per stage per task
- Integration branch per task
- Stage branches merge into integration

**Branch Pattern:**
```
main
├── STSC-1001 (integration)
│   ├── STSC-1001-analysis
│   ├── STSC-1001-backend
│   ├── STSC-1001-frontend
│   ├── STSC-1001-n8n
│   └── STSC-1001-qa
```

### Multi-Repository Mode

**Structure:**
- Separate physical Git repository per stage
- Independent branches
- Independent PRs

**Branch Pattern:**
```
Analysis Repo:
└── STSC-1001

Backend Repo:
└── STSC-1001

Frontend Repo:
└── STSC-1001
```

## Configuration Management

### Project Configuration

**Stored:** `data/projects/{project_id}.json`

**Key Fields:**
```python
class SDLCProjectConfig:
    id: str
    name: str
    repository_strategy: RepositoryStrategy
    monorepo: MonorepoConfig | None
    workflow: WorkflowConfig
    agents: dict[str, AgentConfig]
    model_settings: ProjectModelSettings
```

### Model Configuration

**Hierarchy:**
1. Task override (highest priority)
2. Stage assignment
3. Project default
4. Environment variable
5. System fallback (lowest priority)

## Error Handling Strategy

### Error Categories

1. **Validation Errors**: Return 400 with details
2. **Not Found**: Return 404
3. **Conflict**: Return 409 (e.g., task already exists)
4. **Git Errors**: Wrap in GitFlowError, return 500
5. **Agent Errors**: Capture in AgentResult, don't fail request
6. **Internal Errors**: Log and return 500

### Error Propagation

```
Agent Error → AgentResult.error → Task.status = failed →
Save Task → Return Success (task created) →
Frontend Shows Error State
```

Agent errors don't fail the HTTP request; they're captured in task state.

## Performance Considerations

### Async I/O

- All Git operations async
- All file operations async
- All HTTP requests async

### Background Execution

- Task execution runs in background
- HTTP request returns immediately
- Frontend polls or uses SSE for updates

### Caching

- Project configurations cached in memory
- Model lists cached with TTL
- Git status cached during operations

## Security

### Path Validation

```python
def validate_workspace_path(path: Path, workspace: Path) -> Path:
    """Ensure path is within workspace."""
    resolved = path.resolve()
    if not resolved.is_relative_to(workspace):
        raise ValueError("Path outside workspace")
    return resolved
```

### Command Sanitization

```python
# Whitelist approach for allowed commands
ALLOWED_COMMANDS = {"npm", "python", "git"}

def validate_command(cmd: list[str]) -> bool:
    return cmd[0] in ALLOWED_COMMANDS
```

### Token Management

- Tokens stored in secret store
- Never logged or included in responses
- Injected into Git operations only when needed

## Testing Strategy

### Unit Tests

- Test individual functions in isolation
- Mock external dependencies (Git, Ollama)
- Fast execution (< 100ms per test)

### Integration Tests

- Test component interactions
- Use real Git operations (temp repos)
- Test agent integration (mocked responses)

### API Tests

- Test HTTP endpoints
- Validate request/response contracts
- Test error handling

**Test Organization:**
- `tests/test_api.py` - API endpoints
- `tests/test_git_flow.py` - Git operations
- `tests/test_sdlc_*.py` - SDLC workflows

## Deployment

### Single-Process Mode

```python
python main.py --port 8003
```

### Multi-Instance Mode

```python
python main.py --port 8003 --data-dir ~/.taskloom/instances/port-8003
python main.py --port 8004 --data-dir ~/.taskloom/instances/port-8004
```

Each instance:
- Separate data directory
- Separate port
- Independent operation
- Shared Git repositories (use locks)

## Monitoring and Logging

### Logging Levels

- **DEBUG**: Detailed operational information
- **INFO**: General flow information
- **WARNING**: Recoverable issues
- **ERROR**: Errors that need attention

### Key Metrics

- Task creation rate
- Stage execution time
- Agent success/failure rate
- Git operation latency
- API response time

## Future Considerations

### Scalability

- Multi-worker deployment (Gunicorn + Uvicorn)
- Distributed task queue (Redis)
- Shared state management

### Observability

- Structured logging (JSON)
- OpenTelemetry tracing
- Prometheus metrics

### Resilience

- Retry strategies for transient failures
- Circuit breakers for external services
- Graceful degradation

## Related Documentation

- **Overall Architecture**: `../../docs/analysis/docs/architecture/architecture.md`
- **API Specifications**: `../../docs/analysis/docs/specifications/api.md`
- **Git Workflows**: `../../docs/analysis/docs/workflows/git-release-flow.md`
- **Development Guide**: `development-guide.md`
- **Testing Guide**: `testing-guide.md`

