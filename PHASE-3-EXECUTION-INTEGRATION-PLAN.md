# Phase 3 Implementation Plan: Execution Integration

**Date:** 2026-12-05  
**Goal:** Integrate ExecutionManager with sdlc_runner.py for unified execution  
**Status:** 🚧 IN PROGRESS

---

## Overview

Refactor `sdlc_runner.py` to use `ExecutionManager.execute_stage()` as the single execution entry point, replacing the legacy pattern of separate `run_cli_stage()` and `run_ollama_stage()` functions.

---

## Current Architecture Issues

### Problem 1: Duplicate Execution Logic
```
sdlc_runner.py::execute_stage()
├─> run_cli_stage()     (Codex/Claude)
└─> run_ollama_stage()  (Ollama)
```

**vs**

```
execution_manager.py::execute_stage()
├─> RuntimeAdapter.execute()
    ├─> CodexRuntimeAdapter
    ├─> ClaudeRuntimeAdapter
    ├─> OllamaRuntimeAdapter
    ├─> OpenCodeRuntimeAdapter
    └─> HermesRuntimeAdapter
```

**Issue:** Two separate execution paths exist, creating maintenance burden and inconsistency.

### Problem 2: Configuration Resolution Mismatch

**sdlc_runner.py** uses:
- `ProviderResolutionService` (legacy)
- `provider_registry.get_provider()` (partial new)
- Direct calls to `run_cli_stage()` / `run_ollama_stage()`

**execution_manager.py** uses:
- `ConfigurationResolver` (new)
- `RuntimeRegistry.auto_select_runtime()` (new)
- Unified `RuntimeAdapter.execute()`

**Issue:** Configuration resolution happens in two places with different logic.

### Problem 3: Return Type Incompatibility

**sdlc_runner.py** returns: `AgentResult`  
**execution_manager.py** returns: `ExecutionResult`

**Issue:** Need conversion layer between ExecutionResult and AgentResult.

---

## Solution Design

### Strategy: Adapter Pattern

Create a **bridge function** in `sdlc_runner.py` that:
1. Keeps existing `execute_stage()` signature (backward compatible)
2. Translates inputs to ExecutionManager format
3. Calls `ExecutionManager.execute_stage()`
4. Translates `ExecutionResult` back to `AgentResult`

```python
# sdlc_runner.py

async def execute_stage(...) -> AgentResult:
    """Execute stage (refactored to use ExecutionManager)."""
    # 1. Build configuration
    exec_config = _build_execution_config(stage, task, project, ...)
    
    # 2. Delegate to ExecutionManager
    exec_manager = ExecutionManager()
    exec_result = await exec_manager.execute_stage(
        stage, task, project, exec_config.prompt, 
        exec_config.workdir, ...
    )
    
    # 3. Convert ExecutionResult -> AgentResult
    agent_result = _convert_to_agent_result(exec_result, stage, ...)
    
    # 4. Run tests (keep this in sdlc_runner)
    tests = await run_stage_tests(config, workdir)
    agent_result.tests = tests
    
    return agent_result
```

### Key Design Decisions

**Decision 1: Keep AgentResult as Interface**
- Rationale: Existing code expects AgentResult; changing this would break too much
- Solution: Convert ExecutionResult → AgentResult at sdlc_runner boundary

**Decision 2: Keep Test Execution in sdlc_runner**
- Rationale: Testing is SDLC-specific, not runtime-specific
- Solution: ExecutionManager handles AI execution; sdlc_runner handles testing

**Decision 3: Deprecate but Keep run_cli_stage() / run_ollama_stage()**
- Rationale: Backward compatibility for existing code
- Solution: Mark as deprecated, add "Use ExecutionManager instead" warnings

**Decision 4: Snapshot Logic Stays in sdlc_runner**
- Rationale: File change detection is SDLC orchestration concern
- Solution: sdlc_runner snapshots before/after, ExecutionManager just executes

---

## Implementation Steps

### Step 1: Create Conversion Functions ✅ (TODO)

**File:** `backend/app/sdlc_runner.py`

```python
def _build_execution_config_from_sdlc(
    stage: str,
    task: SDLCTask,
    project: SDLCProjectConfig,
    config: AgentConfig,
    workdir: Path,
    prompt: str,
) -> ExecutionConfig:
    """Convert SDLC context to ExecutionConfig."""
    # Resolve provider and model
    # Build tool list
    # Create ExecutionConfig
    pass

def _convert_execution_result_to_agent_result(
    result: ExecutionResult,
    stage: str,
    changes: list[Change],
    workdir: Path,
) -> AgentResult:
    """Convert ExecutionResult to AgentResult."""
    # Map exit_code -> status
    # Extract issues from error_message
    # Build AgentResult
    pass
```

### Step 2: Refactor execute_stage() ✅ (TODO)

**File:** `backend/app/sdlc_runner.py`

Replace current `execute_stage()` implementation with ExecutionManager delegation.

**Before:**
```python
async def execute_stage(...) -> AgentResult:
    # 100 lines of provider resolution
    # Direct calls to run_cli_stage() or run_ollama_stage()
    pass
```

**After:**
```python
async def execute_stage(...) -> AgentResult:
    # 1. Snapshot before
    before = snapshot_folder(workdir)
    
    # 2. Build config
    exec_config = _build_execution_config_from_sdlc(...)
    
    # 3. Execute via ExecutionManager
    exec_manager = ExecutionManager()
    exec_result = await exec_manager.execute_stage(...)
    
    # 4. Snapshot after
    after = snapshot_folder(workdir)
    changes = folder_changes(before, after)
    
    # 5. Convert result
    agent_result = _convert_execution_result_to_agent_result(exec_result, stage, changes, workdir)
    
    # 6. Run tests
    tests = await run_stage_tests(config, workdir)
    agent_result.tests = tests
    
    # 7. Handle test failures
    if tests.executed and not tests.passed and agent_result.status == "completed":
        agent_result.status = "needs_revision"
        # Build revision request
    
    return agent_result
```

### Step 3: Deprecate Legacy Functions ✅ (TODO)

**File:** `backend/app/sdlc_runner.py`

```python
@deprecated("Use ExecutionManager.execute_stage() instead")
async def run_cli_stage(...) -> AgentResult:
    """DEPRECATED: Use ExecutionManager instead."""
    import warnings
    warnings.warn("run_cli_stage is deprecated", DeprecationWarning)
    # Keep implementation for now
    pass

@deprecated("Use ExecutionManager.execute_stage() instead")
async def run_ollama_stage(...) -> AgentResult:
    """DEPRECATED: Use ExecutionManager instead."""
    import warnings
    warnings.warn("run_ollama_stage is deprecated", DeprecationWarning)
    # Keep implementation for now
    pass
```

### Step 4: Update ExecutionManager Return Mapping ✅ (TODO)

**File:** `backend/app/execution_manager.py`

Ensure ExecutionResult contains all data needed for AgentResult conversion:
- session_id (for Codex thread continuation)
- tool_calls (for debugging)
- structured output parsing

### Step 5: Integration Testing ✅ (TODO)

Create end-to-end test:
```python
# tests/test_sdlc_execution_integration.py

async def test_execute_stage_with_execution_manager():
    """Test that execute_stage delegates to ExecutionManager."""
    # Setup mock project, task, config
    # Call execute_stage()
    # Verify ExecutionManager was called
    # Verify AgentResult is correct
```

### Step 6: Update Documentation ✅ (TODO)

Update:
- `AGENT-GUIDE.md` - Execution flow diagram
- `AI-EXECUTION-SYSTEM-OVERVIEW.md` - Architecture update
- `backend/docs/architecture.md` - Execution manager integration

---

## Implementation Order

1. ✅ Create conversion helper functions
2. ✅ Test conversion functions in isolation
3. ✅ Refactor execute_stage() to use ExecutionManager
4. ✅ Test execute_stage() with mocked ExecutionManager
5. ✅ Deprecate run_cli_stage() and run_ollama_stage()
6. ✅ Run full SDLC integration tests
7. ✅ Update documentation

---

## Success Criteria

- [ ] All existing SDLC tests pass
- [ ] No regression in existing project execution
- [ ] New runtimes (OpenCode, Hermes) can execute stages
- [ ] Configuration resolution works at Global→Project→Stage levels
- [ ] Test execution still works
- [ ] Git branching still works
- [ ] Error handling preserved

---

## Risk Mitigation

### Risk 1: Breaking Existing Projects
**Mitigation:** Keep backward compatibility path; mark old functions as deprecated but working

### Risk 2: ExecutionResult → AgentResult Data Loss
**Mitigation:** Comprehensive conversion testing; ensure all AgentResult fields are populated

### Risk 3: Performance Regression
**Mitigation:** Benchmark before/after; ExecutionManager should not add significant overhead

### Risk 4: Configuration Resolution Bugs
**Mitigation:** Test all resolution paths: Global default, Project override, Stage override

---

## Rollback Plan

If Phase 3 integration causes issues:
1. Keep deprecated functions working
2. Add feature flag: `USE_EXECUTION_MANAGER = False`
3. Fall back to old execution path if flag is False
4. Debug issues without breaking production

---

## Next Phase Preview: Phase 4

After Phase 3 completes:
- **Phase 4:** Migration script for existing projects
- **Phase 5:** Configuration UI improvements
- **Phase 6:** Monitoring and telemetry

---

**Status:** Ready to implement Step 1 (conversion functions)
