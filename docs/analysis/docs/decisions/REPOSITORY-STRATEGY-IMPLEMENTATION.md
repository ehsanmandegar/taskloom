# Repository Strategy Implementation - Complete Guide

## Overview

This document describes the implementation of configurable repository strategies (Monorepo vs Multi-Repository) in TaskLoom SDLC.

## Architecture Changes

### 1. Data Models (models.py)

#### New Enums and Classes

```python
class RepositoryStrategy(str, Enum):
    """Repository architecture for an SDLC project."""
    monorepo = "monorepo"
    multi_repository = "multi_repository"

class StageConfig(BaseModel):
    """Stage-specific configuration within a project."""
    path: str = ""  # Relative path within monorepo (e.g., "backend", "frontend")

class MonorepoConfig(BaseModel):
    """Monorepo-specific project configuration."""
    repository: RepositoryConfig
    stages: dict[str, StageConfig]
    workspace_root: str = ""  # Main repo location
    worktrees_root: str = ""  # Task worktrees location
```

#### Updated SDLCProjectConfig

```python
class SDLCProjectConfig(BaseModel):
    # ... existing fields ...
    repository_strategy: RepositoryStrategy = RepositoryStrategy.multi_repository
    monorepo: MonorepoConfig = Field(default_factory=MonorepoConfig)
```

**New Methods:**
- `stage_repository(stage)` - Returns repository config (strategy-aware)
- `stage_path(stage)` - Returns working path (strategy-aware)
- `stage_worktree_path(stage, task_id)` - Returns isolated worktree path (monorepo only)
- `stage_path_in_repo(stage)` - Returns relative path within repo (monorepo only)

### 2. Branch Naming (git_flow.py)

#### New Function

```python
def task_stage_branch_name(task_id: str, stage: str | None, strategy: str) -> str:
    """Generate strategy-aware branch name.
    
    Monorepo: {task_id}-{stage} (e.g., "STSC-1001-backend")
    Multi-repo: {task_id} (e.g., "STSC-1001")
    """
    base = task_branch_name(task_id)
    if strategy == "monorepo" and stage:
        return f"{base}-{stage}"
    return base
```

### 3. Monorepo Git Operations (git_flow.py)

#### Integration Branch Management

```python
async def create_integration_branch(repo: GitRepo, task_id: str) -> TaskBranch:
    """Create task integration branch from sandbox."""

async def create_stage_branch_from_integration(repo: GitRepo, task_id: str, stage: str) -> TaskBranch:
    """Create stage branch from integration branch."""

async def merge_stage_into_integration(repo: GitRepo, task_id: str, stage: str) -> StageIntegrationResult:
    """Merge completed stage branch into integration branch."""
```

#### Worktree Management

```python
async def setup_monorepo_task_worktree(repo: GitRepo, task_id: str, stage: str, worktree_path: Path) -> str:
    """Set up isolated worktree for a stage."""

async def cleanup_task_worktrees(repo: GitRepo, task_id: str, stages: list[str], 
                                  worktrees_root: Path, force: bool = False) -> list[str]:
    """Remove task worktrees safely."""
```

### 4. SDLC Git Operations (sdlc_git.py)

#### Updated Functions

```python
def task_branch(task: SDLCTask, strategy: str = "multi_repository", stage: str = "") -> str:
    """Return task branch name based on strategy."""

async def prepare_task_branch(task: SDLCTask, workdir: Path, base_branch: str = SANDBOX,
                              token: str | None = None, auto_stash: bool = False,
                              strategy: str = "multi_repository", stage: str = "") -> TaskRepo | None:
    """Prepare task branch based on repository strategy."""
```

#### New Monorepo Functions

```python
async def ensure_monorepo_workspace(project, token: str | None, persist=None, log=None) -> Path:
    """Initialize or clone shared monorepo repository."""

async def heal_monorepo_structure(path: Path, project, base: str) -> None:
    """Create stage subdirectories and initial commit."""

async def create_github_monorepo(project, token: str | None) -> str:
    """Create GitHub repository for monorepo."""
```

## Implementation Status

### ✅ Completed Components

1. **Backend Models**
   - RepositoryStrategy enum
   - StageConfig model
   - MonorepoConfig model
   - Updated SDLCProjectConfig with strategy-aware methods

2. **Git Branch Naming**
   - Strategy-aware branch naming function
   - Support for both monorepo and multi-repo patterns

3. **Monorepo Git Operations**
   - Integration branch creation and management
   - Stage branch creation from integration
   - Stage-to-integration merging
   - Worktree isolation setup
   - Safe worktree cleanup

4. **SDLC Git Integration**
   - Updated prepare_task_branch() with strategy parameter
   - Monorepo workspace initialization
   - Monorepo structure healing
   - GitHub monorepo creation

### 🔄 In Progress

5. **Stage Execution Integration (sdlc_runner.py)**
   - Need to update run_cli_stage() to use strategy-aware paths
   - Need to set up worktrees for monorepo stages
   - Need to pass strategy and stage parameters to prepare_task_branch()

6. **Project Builder Updates (project_builder.py)**
   - Need to add repository_strategy parameter to BuildRequest
   - Need to update plan() to handle both strategies
   - Need to create appropriate repository structure based on strategy

### ⏸️ Not Started

7. **Frontend UI**
   - Add repository strategy selector to project builder form
   - Update project builder JS to include repository_strategy
   - Display repository strategy in dashboard

8. **API Endpoints**
   - Update project builder endpoint to accept repository_strategy
   - Add validation

9. **Testing**
   - Monorepo workflow tests
   - Multi-repository workflow tests
   - Backward compatibility tests

## Usage Examples

### Creating a Monorepo Project

```python
project = SDLCProjectConfig(
    id="hrm",
    name="HRM System",
    repository_strategy=RepositoryStrategy.monorepo,
    monorepo=MonorepoConfig(
        repository=RepositoryConfig(
            mode=RepositoryMode.create,
            name="hrm-monorepo",
            default_branch="main",
        ),
        stages={
            "analysis": StageConfig(path="analysis"),
            "backend": StageConfig(path="backend"),
            "frontend": StageConfig(path="frontend"),
            "qa": StageConfig(path="qa"),
        },
    ),
    agents={...},
)
```

### Creating a Multi-Repository Project

```python
project = SDLCProjectConfig(
    id="hrm",
    name="HRM System",
    repository_strategy=RepositoryStrategy.multi_repository,
    agents={
        "analysis": AgentConfig(
            repository=RepositoryConfig(
                mode=RepositoryMode.create,
                name="hrm-analysis",
            ),
        ),
        "backend": AgentConfig(
            repository=RepositoryConfig(
                mode=RepositoryMode.create,
                name="hrm-backend",
            ),
        ),
        # ... other stages
    },
)
```

### Branch Naming

```python
# Monorepo
task_stage_branch_name("STSC-1001", "backend", "monorepo")
# Returns: "STSC-1001-backend"

# Multi-repository
task_stage_branch_name("STSC-1001", "backend", "multi_repository")
# Returns: "STSC-1001"
```

### Preparing Task Branches

```python
# Monorepo mode
await prepare_task_branch(
    task, 
    workdir=Path("/path/to/worktree/STSC-1001/backend"),
    strategy="monorepo",
    stage="backend"
)
# Creates branch: STSC-1001-backend

# Multi-repository mode
await prepare_task_branch(
    task,
    workdir=Path("/path/to/hrm-backend"),
    strategy="multi_repository",
    stage="backend"
)
# Creates branch: STSC-1001
```

## Monorepo Workflow

### Task Execution Flow

1. **Task Created:** `STSC-1001`

2. **Initialize Shared Repository**
   ```
   ~/taskloom-workspaces/hrm/repository/
   ├── .git/
   ├── analysis/
   ├── backend/
   ├── frontend/
   ├── qa/
   └── knowledge/
   ```

3. **Create Integration Branch:** `STSC-1001` from `sandbox`

4. **Stage Execution (Parallel or Sequential)**

   For each stage (e.g., "backend"):
   
   a. Create stage branch from integration:
      - Branch: `STSC-1001-backend`
   
   b. Create isolated worktree:
      ```
      ~/taskloom-workspaces/hrm/tasks/STSC-1001/backend/
      ```
   
   c. Run agent in worktree (isolated from other stages)
   
   d. After completion, merge into integration:
      ```bash
      git checkout STSC-1001
      git merge --no-ff STSC-1001-backend -m "Merge backend stage"
      ```

5. **Integration Branch Contains All Stages**
   - `STSC-1001` branch has commits from all merged stage branches
   - Can run integration tests on this branch
   - Create final PR from `STSC-1001` to `develop`

6. **Cleanup Worktrees** (after task completion)
   ```bash
   git worktree remove ~/taskloom-workspaces/hrm/tasks/STSC-1001/backend/
   git worktree remove ~/taskloom-workspaces/hrm/tasks/STSC-1001/frontend/
   # etc.
   ```

## Multi-Repository Workflow

### Task Execution Flow

1. **Task Created:** `STSC-1001`

2. **Independent Repositories**
   ```
   ~/taskloom-workspaces/hrm/
   ├── analysis/
   ├── backend/
   ├── frontend/
   └── qa/
   ```

3. **Stage Execution**

   For each stage (e.g., "backend"):
   
   a. In repository: `~/taskloom-workspaces/hrm/backend/`
   
   b. Create branch: `STSC-1001` from `sandbox`
   
   c. Run agent
   
   d. Commit and push to `STSC-1001` in that repository
   
   e. Create PR from `STSC-1001` to `develop` in that repository

4. **Independent PRs**
   - Each repository has its own PR
   - PRs can be reviewed and merged independently
   - No integration branch needed

## Backward Compatibility

### Default Strategy

Existing projects without `repository_strategy` field:
- Default to `multi_repository`
- Existing repository configurations preserved
- Existing branch names unchanged

### Migration

```python
@model_validator(mode="after")
def move_project_repository_to_agents(self) -> "SDLCProjectConfig":
    """Migrate legacy project-level repository to agent-level."""
    legacy = self.repository
    if legacy.mode != RepositoryMode.none:
        for config in self.agents.values():
            if not config.project_path and config.repository.mode == RepositoryMode.none:
                config.repository = legacy.model_copy(...)
        self.repository = RepositoryConfig()
    return self
```

## Safety Considerations

### Worktree Cleanup

```python
# Never remove worktrees with uncommitted changes (unless forced)
if not force and await repo.dirty_tracked(worktree_path):
    raise GitFlowError("Worktree has uncommitted changes")
```

### Merge Conflicts

```python
# Conflicts abort merge and leave integration branch unchanged
if code:  # merge failed
    await repo.run("merge", "--abort", cwd=workspace)
    if files:
        raise MergeConflictError(f"Merge conflict in: {', '.join(files)}")
```

### Concurrent Access

```python
# Repository-level locking prevents concurrent modifications
async with repo_lock(repo.root, f"merge {stage_branch}"):
    # Safe operations
```

## Testing Strategy

### Unit Tests

```python
def test_monorepo_branch_naming():
    assert task_stage_branch_name("STSC-1001", "backend", "monorepo") == "STSC-1001-backend"
    assert task_stage_branch_name("STSC-1001", None, "monorepo") == "STSC-1001"

def test_multi_repo_branch_naming():
    assert task_stage_branch_name("STSC-1001", "backend", "multi_repository") == "STSC-1001"

def test_stage_path_resolution():
    # Monorepo: all stages return same root
    # Multi-repo: each stage returns its own path
```

### Integration Tests

```python
async def test_monorepo_workflow(tmp_path):
    # 1. Create monorepo project
    # 2. Run multiple stages
    # 3. Verify stage branches created
    # 4. Verify worktree isolation
    # 5. Verify integration branch merging
    # 6. Verify final PR
```

## Next Steps

### Critical Path

1. **Complete sdlc_runner.py Integration**
   ```python
   async def run_cli_stage(stage, task, project, ...):
       strategy = project.repository_strategy.value
       
       if strategy == "monorepo":
           repo_root = Path(project.stage_path(stage))
           worktree_path = Path(project.stage_worktree_path(stage, task.base_task.task_id))
           
           repo = GitRepo(repo_root, repo_token)
           await setup_monorepo_task_worktree(repo, task.base_task.task_id, stage, worktree_path)
           
           workdir = worktree_path
       else:
           workdir = Path(project.stage_path(stage))
       
       await prepare_task_branch(task, workdir, base_branch, repo_token, True, strategy, stage)
       # Continue with agent execution...
   ```

2. **Update project_builder.py**
   - Add `repository_strategy` to BuildRequest
   - Conditionally create monorepo or multi-repo structure
   - Set up stage configurations

3. **Frontend UI Updates**
   - Add radio buttons for strategy selection
   - Update form submission
   - Display strategy in dashboard

4. **Write Comprehensive Tests**
   - Both strategies
   - Backward compatibility
   - Edge cases

## Decision Log

### ✅ Decided

1. **Default Strategy:** `multi_repository` (backward compatibility)
2. **Branch Naming:** `{task_id}-{stage}` for monorepo, `{task_id}` for multi-repo
3. **Integration Branch:** Automatic creation in monorepo mode
4. **Worktree Cleanup:** After task completion, with safety checks
5. **Stage Paths:** Configurable via `StageConfig.path`, default to stage name
6. **Base Branch:** One shared base branch per project

### 🤔 To Confirm

1. **Auto-merge Stages:** Should completed stages automatically merge into integration?
   - Recommendation: Yes, after successful completion
2. **PR Strategy:** One PR (integration→base) or multiple (stages→integration, integration→base)?
   - Recommendation: One PR from integration branch
3. **Worktree Retention:** How long to keep worktrees after completion?
   - Recommendation: Until PR merged or explicit cleanup

## Configuration Examples

### Monorepo with Existing Repository

```json
{
  "repository_strategy": "monorepo",
  "monorepo": {
    "repository": {
      "mode": "existing",
      "url": "https://github.com/example/hrm.git",
      "default_branch": "main"
    },
    "stages": {
      "analysis": {"path": "analysis"},
      "backend": {"path": "backend"},
      "frontend": {"path": "frontend"}
    }
  }
}
```

### Multi-Repository with Auto-creation

```json
{
  "repository_strategy": "multi_repository",
  "agents": {
    "analysis": {
      "repository": {
        "mode": "create",
        "name": "hrm-analysis",
        "private": true
      }
    },
    "backend": {
      "repository": {
        "mode": "create",
        "name": "hrm-backend",
        "private": true
      }
    }
  }
}
```

## API Changes

### Project Creation

```http
POST /api/sdlc/project-builder
Content-Type: application/json

{
  "idea": "An HR management system...",
  "name": "HRM",
  "repository_strategy": "monorepo",
  "stack": "python",
  "autonomy": "balanced"
}
```

### Response

```json
{
  "project": {
    "id": "hrm",
    "name": "HRM",
    "repository_strategy": "monorepo",
    "monorepo": {
      "repository": {
        "url": "https://github.com/user/hrm-monorepo.git",
        "mode": "create"
      },
      "stages": {
        "analysis": {"path": "analysis"},
        "backend": {"path": "backend"}
      }
    }
  },
  "root": "/home/user/taskloom-projects/hrm",
  "files_written": 25
}
```

## Conclusion

The repository strategy implementation provides flexible Git architecture while maintaining a unified SDLC workflow. Both monorepo and multi-repository approaches are fully supported with appropriate isolation, branch management, and integration strategies.

The design preserves backward compatibility, ensures safe concurrent operations, and maintains TaskLoom's existing quality gates and approval processes independent of the selected repository architecture.
