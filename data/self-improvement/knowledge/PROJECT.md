# TaskLoom Self-Improvement

## Goal

TaskLoom uses its own SDLC platform to develop, test, review, and release itself.
Every improvement to TaskLoom goes through the same pipeline that any user of TaskLoom would use:
analysis → backend → frontend → automation → QA, with human gates at the points that matter.

This project is simultaneously:
1. A real production development workflow for the TaskLoom platform.
2. A reference implementation that demonstrates TaskLoom's full capabilities to new users.

## Scope

All improvements to the TaskLoom platform are managed here:
- Backend: FastAPI app in `c:\taskloom\backend\`
- Frontend: React/Vite SPA in `c:\taskloom\frontend\`
- Automation: n8n workflow integrations
- Tests: `c:\taskloom\tests\` (pytest), `c:\taskloom\frontend\src\*.test.js`
- Documentation: `c:\taskloom\docs\`

## Repository Structure

The main TaskLoom repository is at: https://github.com/ehsanmandegar/taskloom

Each SDLC stage has its own working folder and Git repository for independent context:
- `analysis/`    → task specifications, requirements, open questions
- `backend/`     → TaskLoom backend (FastAPI, Python)
- `frontend/`    → TaskLoom frontend (React, Vite)
- `automation/`  → n8n workflows and integration specs
- `qa/`          → test plans, QA reports, acceptance validation

## Technology Stack

- **Backend**: Python 3.10+, FastAPI, Pydantic v2, Uvicorn, pytest
- **Frontend**: React 18, Vite 5, Radix Themes, Lucide React, Vazirmatn
- **Storage**: JSON files (no database)
- **AI Agents**: Ollama (local), Claude Code CLI, Codex CLI
- **Git**: Branching model: `sandbox` → task branch → `develop` → `release/` → `sandbox`

## Key Principles

1. Every task goes through the full SDLC pipeline — analysis, implementation, review, QA.
2. No task is implemented without a written specification.
3. No implementation ships without tests that pass.
4. Backward compatibility is preserved unless a breaking change is explicitly approved.
5. Documentation is updated as part of every task, not after.
6. Secrets never go in the repository.
7. Changes are small and focused; one task = one concern.
