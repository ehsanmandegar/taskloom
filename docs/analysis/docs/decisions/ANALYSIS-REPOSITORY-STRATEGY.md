# Repository Strategy Implementation - Analysis

## Executive Summary

This document analyzes TaskLoom's current architecture to implement configurable repository strategies (Monorepo vs Multi-Repository) for SDLC projects.

## Current Architecture Assessment

### 1. Project Configuration Model (`models.py`)

**Current State:**
- `SDLCProjectConfig` has a legacy `repository: RepositoryConfig` field that is migrated to agent-level configs on load
- Each `AgentConfig` contains its own `repository: RepositoryConfig`
- `RepositoryConfig` supports three modes: `none`, `create`, `existing`
- Stage paths are resolved via `stage_path()` and `stage_repository()` methods

**Key Finding:** The infrastructure for per-stage repositories already exists. We need to add:
1. A project-level `repository_strategy` field
2. Stage directory path configuration for monorepo mode
3. Enhanced branch naming logic

### 2. Git Operations (`sdlc_git.py`)

**Current State:**
- `prepare_task_branch()` creates task branches using `task_branch_name(task_id)`
- `task_branch_name()` currently returns just the task ID (e.g., "STSC-1001")
- `ensure_workspace()` handles repository cloning and initialization
- `TaskRepo` model tracks per-repository branch, commit, and PR metadata

**Key Finding:** 
- Branch naming needs to be strategy-aware (append stage suffix in monorepo mode)
- Worktree management already exists but needs enhancement for concurrent stage isolation
- Repository initialization logic is robust and extensible

### 3. Task Repository Tracking (`models.py` - `SDLCTask`)

**Current State:**
- `SDLCTask.repos: dict[str, TaskRepo]` - keyed by repository root path
- Each `TaskRepo` tracks: branch, commit SHA, push status, PR URL
- Already supports multiple repositories per task

**Key Finding:** The task model already supports tracking multiple repositories. Perfect for multi-repo strategy.

### 4. Project Builder (`project_builder.py`)

**Current State:**
- Creates stages with individual folders
- Each stage gets its own `RepositoryConfig`
- Sets up initial commits and sandbox branches
- Supports both mode `create` (new repos) and `existing` (clone existing)

**Key Finding:** The builder already creates stage-specific folders and repositories. We need to:
1. Add repository strategy selection to the form
2. For monorepo: use one shared repository with stage subfolders
3. For multi-repo: keep existing behavior but ensure consistent branch naming

### 5. Stage Execution (`sdlc_runner.py`)

**Current State:**
- `run_cli_stage()` calls `ensure_workspace()` and `prepare_task_branch()`
- Snapshots folder changes before/after agent execution
- Already handles per-stage working directories

**Key Finding:** Stage execution is already workspace-agnostic. Changes needed:
1. Pass repository strategy to branch naming logic
2. Ensure worktree isolation for monorepo concurrent stages

### 6. Frontend Project Configuration (`project_builder.jsx`)

**Current State:**
- Form collects: idea, name, stack, autonomy, baseDir, useAi
- Preview shows stage folders and files
- Build creates project via `/api/sdlc/project-builder`

**Key Finding:** Frontend needs new fields for repository strategy selection.

## Recommended Implementation Approach

### Phase 1: Backend Models (Low Risk)

**Files to Modify:**
1. `models.py` - Add `RepositoryStrategy` enum and project config field
2. `models.py` - Add stage path configuration for monorepo

**Changes:**
```python
class RepositoryStrategy(str, Enum):
    monorepo = "monorepo"
    multi_repository = "multi_repository"

class StageConfig(BaseModel):
    """Stage-specific configuration within a project"""
    path: str = ""  # Relative path within monorepo, or empty for multi-repo

class SDLCProjectConfig(BaseModel):
    # ... existing fields ...
    repository_strategy: RepositoryStrategy = RepositoryStrategy.multi_repository
    stages_config: dict[str, StageConfig] = Field(default_factory=dict)
```

### Phase 2: Git Branch Naming (Medium Risk)

**Files to Modify:**
1. `git_flow.py` - Make `task_branch_name()` strategy-aware
2. `sdlc_git.py` - Update `prepare_task_branch()` to accept stage parameter

**Strategy:**
- Monorepo: `{task_id}-{stage}` (e.g., "STSC-1001-backend")
- Multi-repo: `{task_id}` (e.g., "STSC-1001")

**New Function:**
```python
def task_stage_branch_name(task_id: str, stage: str | None, strategy: RepositoryStrategy) -> str:
    """Generate branch name based on repository strategy"""
    base = task_branch_name(task_id)
    if strategy == RepositoryStrategy.monorepo and stage:
        return f"{base}-{stage}"
    return base
```

### Phase 3: Monorepo Integration Branch (Medium Risk)

**New Functionality:**
- Create `{task_id}` integration branch from base branch
- Stage branches (`{task_id}-{stage}`) are created from integration branch
- Merge completed stage branches into integration branch
- Final PR from integration branch to base branch

**Files to Modify:**
1. `git_flow.py` - Add integration branch creation and merge functions
2. `models.py` - Track integration branch in `TaskRepo` or new model

### Phase 4: Worktree Isolation for Monorepo (High Risk)

**Goal:** Multiple stages working concurrently in same repository need isolated worktrees.

**Files to Modify:**
1. `sdlc_git.py` - Enhance worktree creation per task/stage combination
2. `sdlc_runner.py` - Ensure stage uses correct worktree path

**Directory Structure:**
```
workspaces/
└── {project_id}/
    ├── repository/          # Main .git directory
    └── tasks/
        └── {task_id}/
            ├── analysis/    # Worktree for analysis stage
            ├── backend/     # Worktree for backend stage
            └── frontend/    # Worktree for frontend stage
```

### Phase 5: Project Builder Updates (Low Risk)

**Files to Modify:**
1. `project_builder.py` - Accept repository_strategy parameter
2. `project_builder.py` - Conditionally create shared vs separate repos

**Logic:**
```python
if request.repository_strategy == "monorepo":
    # Create single repository at project root
    # Create stage subfolders
    # Configure stages with paths relative to root
else:
    # Create separate repository per stage (existing behavior)
```

### Phase 6: Frontend UI (Low Risk)

**Files to Modify:**
1. `project_builder.jsx` - Add repository strategy selector
2. `project_builder.js` - Add field to form model and request body
3. `sdlc_dashboard.jsx` - Display repository strategy and integration status

**UI Changes:**
- Radio button group: "Single Repository (Monorepo)" vs "Separate Repositories"
- In dashboard: show repository list and branch mapping

### Phase 7: API Endpoints (Low Risk)

**Files to Modify:**
1. `main.py` - Update project creation endpoint to accept strategy
2. `main.py` - Add endpoint for strategy migration (future enhancement)

## Backward Compatibility Strategy

### Existing Projects

**Approach:**
1. Add `repository_strategy` field with default `multi_repository`
2. Existing projects load with multi-repo strategy
3. Existing `TaskRepo.branch` values are preserved
4. No automatic migration

**Migration Path (Manual):**
If a user wants to convert an existing project:
1. Requires explicit migration workflow (not in initial implementation)
2. Would need to:
   - Create new monorepo structure
   - Move stage folders
   - Rename branches
   - Update all configuration

**Decision:** Do NOT implement automatic migration in initial release.

## Risk Assessment

### Low Risk Changes
- Adding configuration fields
- Frontend UI additions
- Read-only logic changes

### Medium Risk Changes
- Branch naming logic (affects Git operations)
- Integration branch creation
- Project builder repository mode selection

### High Risk Changes
- Worktree isolation for concurrent stages
- Merge operations in monorepo mode
- Conflict resolution across stages

## Testing Strategy

### Unit Tests
1. Test repository strategy field validation
2. Test branch naming for both strategies
3. Test stage path resolution

### Integration Tests
1. Create monorepo project - verify folder structure
2. Create multi-repo project - verify separate repositories
3. Run task in monorepo - verify branch isolation
4. Run task in multi-repo - verify independent operations

### Manual Testing Scenarios
1. Create monorepo project → run multi-stage task → verify branch per stage
2. Create multi-repo project → run multi-stage task → verify separate repos
3. Concurrent stage execution in monorepo → verify worktree isolation
4. Integration branch merging in monorepo → verify stage branch consolidation

## Implementation Order

1. **Backend Models** - Add RepositoryStrategy enum and config fields
2. **Branch Naming** - Implement strategy-aware branch naming
3. **Project Builder** - Support both strategies in project creation
4. **Frontend UI** - Add repository strategy selection
5. **Stage Path Resolution** - Implement monorepo stage paths
6. **Worktree Isolation** - Add concurrent stage support for monorepo
7. **Integration Branch** - Implement monorepo integration workflow
8. **Dashboard Updates** - Display repository strategy and status
9. **Testing** - Comprehensive test coverage for both strategies
10. **Documentation** - Update user docs and architectural docs

## Deferred Features

The following features are out of scope for the initial implementation:

1. **Automatic Migration** - Converting existing projects between strategies
2. **Mixed Strategy** - Some stages in monorepo, some separate (not requested)
3. **Dynamic Strategy Switching** - Changing strategy on existing project
4. **Advanced Worktree Management** - Automatic cleanup policies beyond basic safety

## Open Questions for User Confirmation

1. **Integration Branch Workflow:** Should completed stage branches be automatically merged into the task integration branch, or require explicit approval?
   
2. **PR Strategy in Monorepo:** Default behavior should be:
   - [ ] One PR from integration branch to base (recommended)
   - [ ] Individual PRs per stage + one integration PR
   
3. **Worktree Cleanup:** When should worktrees be removed?
   - [ ] After task completion
   - [ ] After PR merged
   - [ ] Manual cleanup only
   - [ ] Configurable retention period

4. **Stage Folder Names in Monorepo:** Should they be configurable or follow convention?
   - Proposal: Configurable via `stages_config` but default to stage name

5. **Base Branch for Monorepo:** All stages share one base branch setting?
   - Proposal: Yes, one `default_branch` per project

## Success Criteria

The implementation is complete when:

✅ A project can be created with repository_strategy = "monorepo"  
✅ A project can be created with repository_strategy = "multi_repository"  
✅ Monorepo stages have unique branches (`{task_id}-{stage}`)  
✅ Multi-repo stages have identical branches (`{task_id}`)  
✅ One `SDLCTask` tracks all repository operations across strategies  
✅ Dashboard displays repository configuration clearly  
✅ Existing projects continue working (backward compatibility)  
✅ Both strategies work with existing SDLC workflow  
✅ No duplicate code or configuration models  

## Next Steps

1. Review this analysis with stakeholders
2. Get answers to open questions
3. Create detailed task breakdown for each phase
4. Begin implementation with Phase 1 (Backend Models)
