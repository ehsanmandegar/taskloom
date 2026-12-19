# Repository Strategy - Next Steps

## Current Status: ~70% Complete ✅

The core infrastructure for both Monorepo and Multi-Repository strategies has been successfully implemented. The remaining work is primarily integration and user interface.

## What's Already Done

✅ **Backend Models** - Complete and tested
✅ **Git Branch Naming** - Functional for both strategies  
✅ **Monorepo Git Operations** - Integration branches, worktrees, merging
✅ **SDLC Git Functions** - Strategy-aware workspace and branch management
✅ **Backward Compatibility** - Preserved for existing projects

## Immediate Next Steps

### Step 1: Complete Stage Execution Integration (Priority: CRITICAL)

**File:** `backend/app/sdlc_runner.py`

**Function to Update:** `run_cli_stage()`

**What to Add:**

```python
async def run_cli_stage(stage: str, task: SDLCTask, project: SDLCProjectConfig, 
                        config: AgentConfig, runner: StageRunner,
                        pid_file: Path | None = None, repo_token: str | None = None,
                        persist_project=None, model_name: str | None = None) -> AgentResult:
    """Run one SDLC stage with Claude Code or Codex inside the stage's folder."""
    
    # ADD THIS SECTION AT THE BEGINNING:
    from .models import RepositoryStrategy
    
    strategy = project.repository_strategy.value
    repository = project.stage_repository(stage)
    has_repo = repository.mode.value != "none"
    
    if has_repo:
        await ensure_workspace(project, stage, repo_token, persist_project,
                              lambda message: task.base_task.logs.append(message))
    
    # Determine working directory based on strategy
    if strategy == "monorepo" and has_repo:
        # Set up isolated worktree for this stage
        repo_root = Path(project.stage_path(stage))
        worktree_path = Path(project.stage_worktree_path(stage, task.base_task.task_id))
        
        from .git_flow import setup_monorepo_task_worktree, GitRepo
        repo = GitRepo(repo_root, resolve_token(repo_token))
        await setup_monorepo_task_worktree(repo, task.base_task.task_id, stage, worktree_path)
        
        workdir = worktree_path
    else:
        # Multi-repository or no repository
        stage_path = project.stage_path(stage)
        if not stage_path:
            raise RuntimeError(f"Stage '{stage}' needs a project_path or a repository to run {display_name}")
        workdir = Path(stage_path).expanduser().resolve()
    
    if not workdir.is_dir():
        raise RuntimeError(f"Project folder for stage '{stage}' does not exist: {workdir}")
    
    # Update the prepare_task_branch call (find existing call and update it):
    base_branch = repository.default_branch if has_repo else str(config.github_config.get("branch") or "main")
    await prepare_task_branch(task, workdir, base_branch, 
                             resolve_token(repo_token) if has_repo else None, 
                             auto_stash=has_repo,
                             strategy=strategy,  # ADD THIS
                             stage=stage)         # ADD THIS
    
    # Rest of function continues unchanged...
```

**Estimated Time:** 1-2 hours

### Step 2: Update Project Builder (Priority: CRITICAL)

**File:** `backend/app/project_builder.py`

**What to Change:**

1. **Add to BuildRequest:**
```python
class BuildRequest(BaseModel):
    idea: str
    name: str = ""
    id: str = ""
    stack: Stack = "auto"
    stages: list[str] = Field(default_factory=list)
    base_dir: str = ""
    autonomy: Autonomy = "balanced"
    use_ai: bool = True
    preview: bool = False
    repository_strategy: str = "multi_repository"  # ADD THIS LINE
    
    @field_validator("repository_strategy")
    @classmethod
    def valid_strategy(cls, value: str) -> str:
        if value not in {"monorepo", "multi_repository"}:
            raise ValueError("repository_strategy must be 'monorepo' or 'multi_repository'")
        return value
```

2. **Update plan() function** (find the section where `agents: dict[str, AgentConfig] = {}` is populated):
```python
def plan(request: BuildRequest, enrichment: dict | None = None) -> Blueprint:
    # ... existing code until agent creation ...
    
    agents: dict[str, AgentConfig] = {}
    stage_files: dict[str, dict[str, str]] = {}
    
    if request.repository_strategy == "monorepo":
        # Monorepo: single shared repository
        monorepo_root = root  # Project root is repository root
        for stage in STAGE_ORDER:
            if stage not in stages:
                agents[stage] = AgentConfig(enabled=False)
                continue
            
            stage_path = monorepo_root / stage
            commands = stage_commands(stack, stage)
            prompt = system_prompt(stage, name, request.idea, stack, notes_by_stage.get(stage, ""))
            
            agents[stage] = AgentConfig(
                knowledge_path=str(monorepo_root / "knowledge"),
                project_path="",  # Not used in monorepo
                system_prompt=prompt,
                test_instructions={"command": commands["test"]} if commands["test"] else {},
                setup_command=commands["setup"],
                run_command=commands["run"],
                repository=RepositoryConfig()  # Repository managed by monorepo config
            )
            # Create files within stage subdirectory
            files = {
                f"{stage}/README.md": readme(stage, name, request.idea, commands),
                f"{stage}/CLAUDE.md": claude_md(stage, name, prompt),
                f"{stage}/.gitignore": GITIGNORE[...],
            }
            # Add starter files with stage/ prefix
            for path, content in starter_files(stage, stack, name).items():
                files[f"{stage}/{path}"] = content
            # Add stage docs
            for path, content in stage_documents(stage, name, request.idea, ...).items():
                files[f"{stage}/{path}"] = content
            stage_files[stage] = files
        
        # Create monorepo configuration
        from .models import MonorepoConfig, StageConfig, RepositoryStrategy
        project = SDLCProjectConfig(
            id=project_id,
            name=name,
            description=enrichment.get("description") or request.idea.strip()[:600],
            workflow=workflow_for(request.autonomy, stages),
            agents=agents,
            repository_strategy=RepositoryStrategy.monorepo,
            monorepo=MonorepoConfig(
                repository=RepositoryConfig(
                    mode=RepositoryMode.create,
                    name=f"{project_id}-monorepo",
                    local_path=str(monorepo_root),
                    default_branch="main",
                ),
                stages={stage: StageConfig(path=stage) for stage in stages},
                workspace_root=str(monorepo_root),
                worktrees_root=str(monorepo_root.parent / "tasks"),
            ),
        )
    else:
        # Multi-repository: existing behavior
        for stage in STAGE_ORDER:
            # ... existing multi-repo code unchanged ...
        
        project = SDLCProjectConfig(
            id=project_id,
            name=name,
            description=enrichment.get("description") or request.idea.strip()[:600],
            workflow=workflow_for(request.autonomy, stages),
            agents=agents,
            repository_strategy=RepositoryStrategy.multi_repository,
        )
    
    knowledge = knowledge_documents(...)
    return Blueprint(project=project, root=str(root), knowledge=knowledge, 
                    stage_files=stage_files, ai_used=bool(enrichment))
```

**Estimated Time:** 2-3 hours

### Step 3: Update Frontend UI (Priority: HIGH)

**Files to Modify:**
1. `frontend/src/project_builder.js`
2. `frontend/src/project_builder.jsx`

#### File 1: `frontend/src/project_builder.js`

**Add to EMPTY_FORM:**
```javascript
export const EMPTY_FORM = {
  idea: '', 
  name: '', 
  stack: 'auto', 
  autonomy: 'balanced', 
  useAi: true, 
  baseDir: '',
  repositoryStrategy: 'multi_repository'  // ADD THIS LINE
};
```

**Update buildRequestBody:**
```javascript
export function buildRequestBody(form, preview) {
  const body = {
    idea: form.idea.trim(), 
    stack: form.stack, 
    autonomy: form.autonomy, 
    use_ai: !!form.useAi, 
    preview: !!preview,
    repository_strategy: form.repositoryStrategy  // ADD THIS LINE
  };
  if (form.name.trim()) body.name = form.name.trim();
  if (form.baseDir.trim()) body.base_dir = form.baseDir.trim();
  return body;
}
```

#### File 2: `frontend/src/project_builder.jsx`

**Add after the autonomy fieldset (around line 100):**
```jsx
<fieldset className="sdlc-builder-strategy">
  <legend>Repository Architecture</legend>
  <label className={form.repositoryStrategy === 'multi_repository' ? 'selected' : ''}>
    <input 
      type="radio" 
      name="repo-strategy" 
      value="multi_repository" 
      checked={form.repositoryStrategy === 'multi_repository'} 
      onChange={() => set({repositoryStrategy: 'multi_repository'})} 
    />
    <span>
      <b>Separate Repository per Stage (Multi-Repository)</b>
      <small>Each stage (analysis, backend, frontend, etc.) has its own GitHub repository</small>
    </span>
  </label>
  <label className={form.repositoryStrategy === 'monorepo' ? 'selected' : ''}>
    <input 
      type="radio" 
      name="repo-strategy" 
      value="monorepo" 
      checked={form.repositoryStrategy === 'monorepo'} 
      onChange={() => set({repositoryStrategy: 'monorepo'})} 
    />
    <span>
      <b>Single Repository (Monorepo)</b>
      <small>All stages share one repository with separate folders and branches</small>
    </span>
  </label>
</fieldset>
```

**Estimated Time:** 2 hours

## Testing Checklist

### Manual Testing

After completing Steps 1-3, test the following:

#### Test 1: Create Multi-Repository Project
```
1. Open TaskLoom UI
2. Click "ساخت خودکار پروژه" (Auto Build Project)
3. Enter project idea
4. Select "Separate Repository per Stage"
5. Click "ساخت پروژه" (Build Project)
6. Verify: Separate folders created for each stage
7. Verify: Each folder has its own .git directory
```

#### Test 2: Create Monorepo Project
```
1. Open TaskLoom UI
2. Click "ساخت خودکار پروژه"
3. Enter project idea
4. Select "Single Repository (Monorepo)"
5. Click "ساخت پروژه"
6. Verify: One root folder with .git
7. Verify: Subdirectories for each stage
8. Verify: All stages in one repository
```

#### Test 3: Run Task in Monorepo
```
1. Create monorepo project
2. Create new task
3. Run analysis stage
4. Verify: Branch name is {task_id}-analysis
5. Run backend stage
6. Verify: Branch name is {task_id}-backend
7. Verify: Both branches exist in same repository
8. Verify: Integration branch {task_id} exists
```

#### Test 4: Run Task in Multi-Repository
```
1. Create multi-repo project
2. Create new task
3. Run analysis stage
4. Verify: Branch name is {task_id}
5. Run backend stage
6. Verify: Branch name is {task_id}
7. Verify: Branches are in different repositories
```

#### Test 5: Backward Compatibility
```
1. Load existing project (without repository_strategy field)
2. Verify: Project loads successfully
3. Verify: Defaults to multi_repository
4. Verify: Existing tasks work normally
```

## Automated Testing (Optional but Recommended)

Create `tests/test_repository_strategy.py`:

```python
import pytest
from backend.app.git_flow import task_stage_branch_name
from backend.app.models import RepositoryStrategy, SDLCProjectConfig, MonorepoConfig

def test_monorepo_branch_naming():
    assert task_stage_branch_name("STSC-1001", "backend", "monorepo") == "STSC-1001-backend"
    assert task_stage_branch_name("STSC-1001", "frontend", "monorepo") == "STSC-1001-frontend"

def test_multi_repo_branch_naming():
    assert task_stage_branch_name("STSC-1001", "backend", "multi_repository") == "STSC-1001"
    assert task_stage_branch_name("STSC-1001", "frontend", "multi_repository") == "STSC-1001"

def test_project_config_defaults():
    project = SDLCProjectConfig(id="test", name="Test", agents={})
    assert project.repository_strategy == RepositoryStrategy.multi_repository

def test_monorepo_stage_paths():
    project = SDLCProjectConfig(
        id="test",
        name="Test",
        repository_strategy=RepositoryStrategy.monorepo,
        monorepo=MonorepoConfig(
            workspace_root="/tmp/test",
            stages={"backend": StageConfig(path="backend")}
        ),
        agents={}
    )
    assert project.stage_path("backend") == "/tmp/test"
    assert project.stage_path_in_repo("backend") == "backend"
```

Run tests:
```bash
cd c:\taskloom
python -m pytest tests/test_repository_strategy.py -v
```

## Final Checklist

Before considering the feature complete:

- [ ] Step 1 completed: Stage execution integration
- [ ] Step 2 completed: Project builder updated
- [ ] Step 3 completed: Frontend UI updated
- [ ] Manual Test 1 passed: Multi-repo project creation
- [ ] Manual Test 2 passed: Monorepo project creation
- [ ] Manual Test 3 passed: Monorepo task execution
- [ ] Manual Test 4 passed: Multi-repo task execution
- [ ] Manual Test 5 passed: Backward compatibility
- [ ] Code reviewed for safety (worktree cleanup, merge conflicts)
- [ ] Documentation updated
- [ ] Ready for production use

## Estimated Completion Time

| Task | Time | Status |
|------|------|--------|
| Step 1: Stage Execution | 1-2 hours | ⏸️ |
| Step 2: Project Builder | 2-3 hours | ⏸️ |
| Step 3: Frontend UI | 2 hours | ⏸️ |
| Manual Testing | 1-2 hours | ⏸️ |
| Bug Fixes | 1-2 hours | ⏸️ |
| **Total** | **7-11 hours** | ⏸️ |

## Support & Documentation

All implementation details are documented in:
- `docs/ANALYSIS-REPOSITORY-STRATEGY.md` - Original analysis
- `docs/REPOSITORY-STRATEGY-IMPLEMENTATION.md` - Complete technical guide
- `docs/REPOSITORY-STRATEGY-SUMMARY.md` - Current status summary
- `docs/IMPLEMENTATION-STATUS-REPOSITORY-STRATEGY.md` - Detailed progress

## Questions?

If you have questions during implementation:

1. **Branch Naming:** See `task_stage_branch_name()` in `git_flow.py`
2. **Worktree Setup:** See `setup_monorepo_task_worktree()` in `git_flow.py`
3. **Strategy Resolution:** See `stage_path()` in `models.py`
4. **Integration Merging:** See `merge_stage_into_integration()` in `git_flow.py`

## Success Criteria

The feature is complete when:

✅ Users can select repository strategy when creating projects  
✅ Monorepo projects work with stage-specific branches  
✅ Multi-repository projects work with identical branch names  
✅ One task tracks all repository operations  
✅ Existing projects continue working  
✅ Dashboard displays repository information clearly  

---

**Current Status:** Ready for Steps 1-3  
**Blockers:** None  
**Estimated Time to Complete:** 7-11 hours  
**Risk Level:** Low - Core infrastructure is solid
