# Backend Stage

## راه‌اندازی سرویس

از ریشه با `python main.py --no-browser` سرور را اجرا و پاسخ `GET /api/health` را روی پورت ۸۰۰۳ بررسی کنید. ورودی سرور [app/main.py](app/main.py) است. [اسکریپت‌های داده](scripts/) مسیر فایل تنظیمات و داده‌ها را از ریشهٔ مخزن به دست می‌آورند.

[نمایهٔ HTTP](../docs/knowledge/api.md) · [تنظیمات داده](../docs/knowledge/operations/README.md) · [آزمون‌های سرور](../tests/backend/)

[کتاب دانش فارسی](../docs/knowledge/backend/README.md) · [درخت پروژه](../docs/knowledge/tree.md)

## Overview

The Backend Stage owns the TaskLoom server implementation, including the FastAPI application, SDLC orchestration, agent runners, Git operations, and all backend business logic.

## Responsibility

Backend owns:

- **FastAPI Application**: HTTP API endpoints, request/response handling, CORS configuration
- **SDLC Orchestration**: Task lifecycle management, stage transitions, state machine implementation
- **Agent Runners**: Integration with Ollama, Codex, Claude Code agents
- **Git Operations**: Repository management, branch operations, worktree handling, merge operations
- **Project Management**: Project configuration, model settings, workspace management
- **MCP Server**: Guide MCP server implementation
- **Business Logic**: Task execution, approval workflows, automation policies
- **Backend Testing**: Unit tests, integration tests, API tests for backend implementation

## Directory Structure

```
backend/
├── app/
│   ├── config.py               # Configuration and environment variables
│   ├── file_lock.py            # File locking utilities
│   ├── git_flow.py             # Git operations and workflows
│   ├── guide_mcp.py            # MCP server for guides
│   ├── main.py                 # FastAPI application
│   ├── models.py               # Pydantic models and data structures
│   ├── process_tools.py        # Process execution utilities
│   ├── project_builder.py      # Project creation and builder
│   ├── providers.py            # Agent provider detection
│   ├── releases.py             # Release management
│   ├── run_guides.py           # Guide execution
│   ├── run_processes.py        # Process runners
│   ├── sdlc_git.py             # SDLC Git integration
│   ├── sdlc_policy.py          # SDLC policies and autonomy
│   ├── sdlc_runner.py          # SDLC stage runner
│   ├── secret_store.py         # Secret management
│   ├── services.py             # Core services and managers
│   └── __init__.py
│
├── assets/                     # Application icon
├── scripts/                    # Database tools
├── docs/
│   ├── development-guide.md    # Backend development guide
│   ├── architecture.md         # Backend-specific architecture
│   └── testing-guide.md        # Backend testing guide
│
├── __init__.py
└── README.md                   # This file
```

## Key Components

### Core Modules

- **main.py**: FastAPI application, routes, middleware, startup/shutdown
- **models.py**: All Pydantic models for requests, responses, configuration, state
- **services.py**: Core business logic - `SDLCTaskManager`, `SDLCProjectManager`, agent runners
- **sdlc_runner.py**: Stage execution orchestration, runner selection, file snapshots

### Git Operations

- **git_flow.py**: Low-level Git operations, branch management, worktree handling, merge operations
- **sdlc_git.py**: SDLC-specific Git integration, repository preparation, workspace management

### Agent Integration

- **providers.py**: Agent provider detection (Ollama, Codex, Claude Code)
- **services.py**: Agent runners - `OllamaCodingAgent`, `BackendAgent`, CLI integration

### Project Management

- **project_builder.py**: Project creation, blueprint generation, repository setup
- **run_guides.py**: Guide discovery and MCP integration
- **secret_store.py**: GitHub token and secret management

## For Backend Agents

When working on a Backend task:

1. **Read Documentation First**:
   - Review `docs/development-guide.md` for coding standards and patterns
   - Review `docs/architecture.md` for backend-specific architecture
   - Review relevant Analysis specifications from `../docs/analysis/docs/specifications/`

2. **Write Tests**:
   - Add unit tests for new functionality
   - Add integration tests for API endpoints
   - Ensure tests run successfully with pytest

3. **Follow Existing Patterns**:
   - Use Pydantic models for all data structures
   - Use async/await for I/O operations
   - Follow existing error handling patterns
   - Maintain FastAPI route conventions

4. **Backend-Specific Concerns**:
   - Thread safety for concurrent operations
   - File locking for workspace isolation
   - Proper async context management
   - Error propagation and logging

### Required Reading for Backend Tasks

Before starting any Backend task, read:
- `docs/development-guide.md` - Development practices
- `docs/architecture.md` - Backend architecture details
- `../docs/analysis/docs/specifications/api.md` - API contracts
- `../docs/analysis/docs/architecture/architecture.md` - Overall system architecture

### Testing Instructions

Run all backend tests:
```powershell
# From the repository root
python -m pytest tests/backend/
```

Run specific test file:
```powershell
python -m pytest tests/backend/test_api.py
```

Run with coverage:
```powershell
python -m pytest --cov=backend.app --cov-report=html tests/backend/
```

## Dependencies

Backend depends on:

- **Analysis**: For overall architecture, specifications, and contracts
- **Python 3.10+**: Runtime environment
- **FastAPI**: Web framework
- **Pydantic**: Data validation
- **Git**: Version control operations
- **Ollama** (optional): For AI agent integration
- **Codex/Claude Code** (optional): For CLI agent integration

Backend is depended on by:

- **Frontend**: Consumes backend API
- **All Stages**: Use backend for SDLC orchestration

## Repository Strategy

This is a **logical repository** within TaskLoom's Monorepo structure.

- **Physical Repository**: TaskLoom (single Git repository)
- **Logical Repository Root**: `backend/`
- **Working Directory**: `backend/` for Backend Agent tasks
- **Branch Pattern (Monorepo)**: `{task-id}-backend` (e.g., `STSC-1001-backend`)

In Multi-Repository mode, Backend would be a separate physical Git repository.

## API Documentation

For API endpoint specifications, see:
- `../docs/analysis/docs/specifications/api.md` - API contracts and endpoint documentation

## Architecture

For backend-specific architecture details, see:
- `docs/architecture.md` - Backend architecture (to be created)
- `../docs/analysis/docs/architecture/architecture.md` - Overall system architecture

## Testing Strategy

Backend tests validate:

- **Implementation Correctness**: Business logic, algorithms, data transformations
- **API Contracts**: Endpoint behavior, request/response formats
- **Integration**: Git operations, agent communication, file operations
- **Error Handling**: Exception propagation, error responses, edge cases

Backend tests do NOT validate:
- **User-visible behavior** (QA's responsibility)
- **Business requirements** (QA's responsibility)
- **End-to-end workflows** (QA's responsibility)

Backend tests are white-box tests that have full access to implementation details.

