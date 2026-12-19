# Repository Strategy Implementation - Status Report

## Completed Changes

### Phase 1: Backend Models ✅

**Files Modified:**
- `backend/app/models.py`

**Changes Implemented:**

1. **Added `RepositoryStrategy` Enum:**
   ```python
   class RepositoryStrategy(str, Enum):
       monorepo = "monorepo"
       multi_repository = "multi_repository"
   ```

2. **Added `StageConfig` Model:**
   ```python
   class StageConfig(BaseModel):
       path: str = ""  # Relative path within monorepo
   ```

3. **Added `MonorepoConfig` Model:**
   ```python
   class MonorepoConfig(BaseModel):
       repository: RepositoryConfig
       stages: dict[str, StageConfig]
       workspace_root: str = ""
       worktrees_root: str = ""
   ```

4. **Updated `SDLCProjectConfig`:**
   - Added `repository_strategy: RepositoryStrategy` field
   - Added `monorepo: MonorepoConfig` field
   - Updated `stage_repository()` method to be strategy-aware
   - Updated `stage_path()` method to handle both strategies
   - Added `stage_worktree_path()` for monorepo worktree isolation
   - Added `stage_path_in_repo()` for monorepo subfolder paths

### Phase 2: Git Branch Naming ✅

**Files Modified:**
- `backend/app/git_flow.py`

**Changes Implemented:**

1. **Added Strategy-Aware Branch Naming:**
   ```python
   def task_stage_branch_name(task_id: str, stage: str | None, strategy: str) -> str:
       # Monorepo: "STSC-1001-backend"
       # Multi-repo: "STSC-1001"
   ```

2. **Added Integration Branch Functions:**
   - `create_integration_branch()` - Creates task integration branch
   - `create_stage_branch_from_integration()` - Creates stage branch from integration
   - `merge_stage_into_integration()` - Merges completed stage into integration
   - `setup_monorepo_task_worktree()` - Sets up isolated worktrees
   - `cleanup_task_worktrees()` - Removes task worktrees safely

3. **Added `StageIntegrationResult` Dataclass:**
   - Tracks stage merge metadata

### Phase 3: SDLC Git Operations ✅ (Partial)

**Files Modified:**
- `backend/app/sdlc_git.py`

**Changes Implemented:**

1. **Updated `task_branch()` Function:**
   ```python
   def task_branch(task: SDLCTask, strategy: str, stage: str) -> str:
       return task_stage_branch_name(task.base_task.task_id, stage if stage else None, strategy)
   ```

2. **Updated `prepare_task_branch()` Function:**
   - Now accepts `strategy` and `stage` parameters
   - Calls appropriate branch creation based on strategy
   - For monorepo: creates stage branch from integration branch
   - For multi-repo: creates task branch from sandbox

3. **Added Monorepo Workspace Functions:**
   - `ensure_monorepo_workspace()` - Initializes shared monorepo
   - `heal_monorepo_structure()` - Creates stage subdirectories
   - `create_github_monorepo()` - Creates GitHub monorepo

## In Progress / Not Yet Implemented

### Phase 4: Stage Execution Integration

**Files to Modify:**
- `backend/app/sdlc_runner.py`

**Changes Needed:**
1. Update `run_cli_stage()` to:
   - Detect repository strategy from project config
   - Pass strategy and stage to `prepare_task_branch()`
   - For monorepo: use worktree paths instead of main repository
   - Set up isolated worktrees for concurrent stages

2. Add worktree management:
   - Create stage worktree before execution
   - Clean up worktrees after task completion

**Suggested Implementation:**
```python
async def run_cli_stage(stage: str, task: SDLCTask, project: SDLCProjectConfig, ...):
    strategy = project.repository_strategy.value
    
    if strategy == "monorepo":
        # Set up isolated worktree for this stage
        repo_root = Path(project.stage_path(stage))
        worktree_path = Path(project.stage_worktree_path(stage, task.base_task.task_id))
        
        from .git_flow import setup_monorepo_task_worktree
        repo = GitRepo(repo_root, repo_token)
        await setup_monorepo_task_worktree(repo, task.base_task.task_id, stage, worktree_path)
        
        workdir = worktree_path
    else:
        # Multi-repo: use stage's own repository
        workdir = Path(project.stage_path(stage))
    
    # Continue with existing execution logic using workdir
    await prepare_task_branch(task, workdir, base_branch, repo_token, True, strategy, stage)
    ...
```

### Phase 5: Project Builder Updates

**Files to Modify:**
- `backend/app/project_builder.py`

**Changes Needed:**
1. Add `repository_strategy` parameter to `BuildRequest`
2. Update `plan()` function to handle both strategies
3. For monorepo mode:
   - Create single repository at project root
   - Create stage subdirectories within repository
   - Set up monorepo configuration in project
4. For multi-repo mode:
   - Keep existing behavior (separate repos per stage)

**Suggested Implementation:**
```python
class BuildRequest(BaseModel):
    idea: str
    name: str = ""
    repository_strategy: str = "multi_repository"  # NEW
    # ... existing fields

def plan(request: BuildRequest, enrichment: dict | None = None) -> Blueprint:
    # ... existing logic
    
    if request.repository_strategy == "monorepo":
        # Set up monorepo configuration
        monorepo_config = MonorepoConfig(
            repository=RepositoryConfig(mode=RepositoryMode.create, ...),
            stages={stage: StageConfig(path=stage) for stage in stages},
        )
        project.repository_strategy = RepositoryStrategy.monorepo
        project.monorepo = monorepo_config
    else:
        # Keep existing multi-repo setup
        project.repository_strategy = RepositoryStrategy.multi_repository
```

### Phase 6: Frontend UI Updates

**Files to Modify:**
- `frontend/src/project_builder.jsx`
- `frontend/src/project_builder.js`
- `frontend/src/sdlc_dashboard.jsx`

**Changes Needed:**

1. **project_builder.js:**
```javascript
export const EMPTY_FORM = {
    idea: '', 
    name: '', 
    stack: 'auto', 
    autonomy: 'balanced', 
    useAi: true, 
    baseDir: '',
    repositoryStrategy: 'multi_repository'  // NEW
};

export function buildRequestBody(form, preview) {
    const body = {
        idea: form.idea.trim(), 
        stack: form.stack, 
        autonomy: form.autonomy, 
        use_ai: !!form.useAi, 
        preview: !!preview,
        repository_strategy: form.repositoryStrategy  // NEW
    };
    // ... existing logic
}
```

2. **project_builder.jsx:**
Add repository strategy selector:
```jsx
<fieldset className="sdlc-builder-strategy">
  <legend>Repository Architecture</legend>
  <label className={form.repositoryStrategy === 'multi_repository' ? 'selected' : ''}>
    <input type="radio" name="repo-strategy" value="multi_repository" 
           checked={form.repositoryStrategy === 'multi_repository'} 
           onChange={() => set({repositoryStrategy: 'multi_repository'})} />
    <span>
      <b>Separate Repository per Stage</b>
      <small>Each stage (analysis, backend, frontend, etc.) has its own GitHub repository</small>
    </span>
  </label>
  <label className={form.repositoryStrategy === 'monorepo' ? 'selected' : ''}>
    <input type="radio" name="repo-strategy" value="monorepo" 
           checked={form.repositoryStrategy === 'monorepo'} 
           onChange={() => set({repositoryStrategy: 'monorepo'})} />
    <span>
      <b>Single Repository (Monorepo)</b>
      <small>All stages share one repository with separate folders and branches</small>
    </span>
  </label>
</fieldset>
```

3. **sdlc_dashboard.jsx:**
Display repository strategy information:
```jsx
<div className="sdlc-project-info">
  <span>Repository Strategy: {project.repository_strategy === 'monorepo' ? 'Monorepo' : 'Multi-Repository'}</span>
  {project.repository_strategy === 'monorepo' && (
    <div>
      <span>Integration Branch: {task.base_task.task_id}</span>
      <span>Stage Branches: {Object.keys(task.repos).map(r => task.repos[r].branch).join(', ')}</span>
    </div>
  )}
</div>
```

### Phase 7: API Endpoint Updates

**Files to Modify:**
- `backend/app/main.py`

**Changes Needed:**
1. Update project builder endpoint to accept `repository_strategy`
2. Add validation for repository strategy field
3. Ensure backward compatibility (default to multi_repository)

## Testing Required

### Unit Tests to Add

1. **test_repository_strategy_models.py:**
   - Test RepositoryStrategy enum
   - Test StageConfig model
   - Test MonorepoConfig model
   - Test SDLCProjectConfig with both strategies

2. **test_branch_naming.py:**
   - Test `task_stage_branch_name()` with monorepo strategy
   - Test `task_stage_branch_name()` with multi_repository strategy
   - Test integration branch naming

3. **test_monorepo_operations.py:**
   - Test monorepo workspace creation
   - Test stage subdirectory creation
   - Test integration branch creation
   - Test stage branch creation from integration
   - Test stage merge into integration
   - Test worktree isolation

4. **test_project_builder_strategies.py:**
   - Test monorepo project creation
   - Test multi-repository project creation
   - Test stage path resolution for both strategies
   - Test repository initialization for both strategies

### Integration Tests to Add

1. **test_monorepo_workflow.py:**
   - Create monorepo project
   - Run task with multiple stages
   - Verify stage branch isolation
   - Verify integration branch merging
   - Verify final PR creation

2. **test_multi_repo_workflow.py:**
   - Create multi-repo project
   - Run task with multiple stages
   - Verify independent repository operations
   - Verify consistent branch names across repos

### Manual Testing Scenarios

1. **Monorepo End-to-End:**
   - Create new monorepo project via UI
   - Verify folder structure
   - Create task
   - Run analysis stage → verify branch `{task_id}-analysis`
   - Run backend stage → verify branch `{task_id}-backend`
   - Merge stages → verify integration branch
   - Create PR from integration branch

2. **Multi-Repository End-to-End:**
   - Create new multi-repo project via UI
   - Verify separate repositories created
   - Create task
   - Run analysis stage → verify branch `{task_id}` in analysis repo
   - Run backend stage → verify branch `{task_id}` in backend repo
   - Verify independent PRs

3. **Backward Compatibility:**
   - Load existing project without `repository_strategy` field
   - Verify defaults to multi_repository
   - Verify existing tasks continue working

## Next Steps - Priority Order

1. **Complete Phase 4:** Update sdlc_runner.py with monorepo worktree support
2. **Complete Phase 5:** Update project_builder.py to support both strategies
3. **Complete Phase 6:** Add frontend UI for repository strategy selection
4. **Complete Phase 7:** Update API endpoints
5. **Write Unit Tests:** Cover all new functions and models
6. **Write Integration Tests:** Test both strategies end-to-end
7. **Manual Testing:** Verify UI, workflows, and edge cases
8. **Documentation:** Update user guides and API docs

## Open Questions for Resolution

1. **Integration Branch Workflow:** Should completed stage branches be automatically merged into the task integration branch?
   - **Recommendation:** Yes, automatically merge after successful stage completion and test pass

2. **PR Strategy in Monorepo:** Default behavior:
   - **Recommendation:** One PR from integration branch to base (simplest workflow)
   - Optional: Individual stage PRs for review, then integration PR

3. **Worktree Cleanup:** When to remove worktrees?
   - **Recommendation:** After task completion and PR merged
   - Add configurable retention period
   - Safety: Never remove with uncommitted changes

4. **Stage Folder Names in Monorepo:** Configurable or conventional?
   - **Recommendation:** Configurable via `StageConfig.path`, default to stage name

5. **Base Branch:** All stages share one base branch setting?
   - **Recommendation:** Yes, one `default_branch` per project (simplifies workflow)

## Backward Compatibility Verification

✅ **Completed:**
- Added `repository_strategy` field with default `multi_repository`
- Existing `repository` field preserved for migration
- `stage_repository()` and `stage_path()` methods backward compatible

🔄 **To Verify:**
- Load test with existing project JSON files
- Verify existing task branches remain accessible
- Verify existing repository configurations work

## Risk Assessment

| Component | Risk Level | Mitigation Strategy |
|-----------|-----------|---------------------|
| Branch naming changes | Medium | Keep backward compatibility with recorded branch names |
| Worktree isolation | High | Extensive testing, safety checks for uncommitted changes |
| Integration branch merging | Medium | Conflict detection, rollback on failure |
| Project builder changes | Low | Conditional logic based on strategy |
| Frontend UI | Low | Additional form fields with defaults |

## Estimated Completion Time

| Phase | Estimated Time | Status |
|-------|---------------|--------|
| Phase 1: Models | 2 hours | ✅ Complete |
| Phase 2: Branch naming | 3 hours | ✅ Complete |
| Phase 3: Git operations | 4 hours | 🔄 Partial (60%) |
| Phase 4: Stage execution | 3 hours | ⏸️ Not started |
| Phase 5: Project builder | 2 hours | ⏸️ Not started |
| Phase 6: Frontend UI | 2 hours | ⏸️ Not started |
| Phase 7: API endpoints | 1 hour | ⏸️ Not started |
| Testing | 4 hours | ⏸️ Not started |
| **Total** | **21 hours** | **~30% Complete** |

## Critical Path

1. Complete `sdlc_runner.py` integration (Phase 4)
2. Update project builder (Phase 5)
3. Add frontend UI (Phase 6)
4. Write comprehensive tests
5. Manual end-to-end validation

## Notes

- The core infrastructure for both strategies is now in place
- Most remaining work is integration and testing
- Backward compatibility has been preserved throughout
- Monorepo worktree isolation is the most complex remaining piece
- Frontend changes are straightforward once backend is complete

---

**Last Updated:** 2025-01-18
**Implementation Progress:** ~30% Complete
**Next Milestone:** Complete Phase 4 (Stage Execution Integration)
