# TaskLoom AI Execution Architecture – Refactor Audit Report

**Date:** December 5, 2026  
**Objective:** Audit existing AI execution architecture and plan refactoring to support unified Ollama & Agent CLI execution modes

---

## Executive Summary

TaskLoom has a **partially implemented Runtime Adapter architecture** with significant progress toward provider-agnostic execution. However, there are **critical architectural contradictions** between the documented vision and actual implementation that must be resolved.

### Key Findings

✅ **Working Components:**
- RuntimeAdapter interface (`runtime_adapter.py`) - well-designed abstraction
- Four Runtime adapters: Codex, Claude, Ollama, AVALAI - all implemented
- RuntimeRegistry - functional centralized registry
- Provider abstraction (`providers.py`) - parallel to RuntimeAdapter
- Configuration hierarchy (global → project → stage) - partially working
- OllamaCodingAgent - complete agent loop with tool calling

⚠️ **Critical Issues:**
1. **Duplicate architecture**: Both `RuntimeAdapter` AND `Provider` systems exist in parallel
2. **Confused responsibility**: AVALAI treated as Runtime when it should be a Provider
3. **Missing Native Agent Loop**: Ollama has API adapter but no orchestration integration
4. **Incomplete execution integration**: `sdlc_runner.py` doesn't use RuntimeRegistry
5. **Frontend disconnect**: UI doesn't expose Runtime/Provider/Model separation

---

## 1. Existing Architecture Analysis

### 1.1 Runtime Adapter System (New Architecture)

**Location:** `backend/app/runtime_adapter.py`, `backend/app/runtime_registry.py`

**Status:** ✅ Fully implemented and well-designed

**Components:**

```python
class RuntimeAdapter(ABC):
    - runtime_id() -> str
    - display_name() -> str
    - get_info() -> RuntimeInfo
    - is_available() -> bool
    - validate_config() -> tuple[bool, str]
    - supported_providers() -> list[str]
    - execute(config: ExecutionConfig) -> ExecutionResult
```

**Implementations:**
- `CodexRuntimeAdapter` - ✅ Complete, CLI execution, MCP support
- `ClaudeRuntimeAdapter` - ✅ Complete, CLI execution, MCP support
- `OllamaRuntimeAdapter` - ✅ API wrapper, NOT a full agent
- `AvalaRuntimeAdapter` - ⚠️ **ARCHITECTURAL ERROR** - This is a Provider, not a Runtime!

**RuntimeRegistry:**
- ✅ Centralized registration
- ✅ Runtime discovery
- ✅ Availability checking
- ✅ Provider compatibility mapping

**Verdict:** Excellent foundation. The interface is correct. Implementation has one major error (AVALAI).

### 1.2 Provider System (Legacy Architecture)

**Location:** `backend/app/providers.py`

**Status:** ⚠️ Parallel implementation, overlaps with RuntimeAdapter

**Components:**

```python
class ProviderInterface(ABC):
    - check_availability() -> bool
    - get_available_models() -> List[ModelInfo]
    - validate_model(model_name: str) -> bool
    - execute_agent(...) -> AgentResult  # ⚠️ Overlaps with RuntimeAdapter.execute()
    - get_provider_id() -> str
    - get_runner_type() -> StageRunner  # ⚠️ Confused with Runtime
```

**Implementations:**
- `OllamaProvider` - ✅ Model discovery, delegates execution to `OllamaAgentRunner`
- `CodexProvider` - ⚠️ Model discovery only, `execute_agent()` raises NotImplementedError
- `ClaudeProvider` - ⚠️ Model discovery only, `execute_agent()` raises NotImplementedError
- `AvalaProvider` - ⚠️ Model discovery only, `execute_agent()` raises NotImplementedError

**Verdict:** This system was the first attempt at abstraction. It is **incomplete and architecturally confused**. It mixes "Provider" (model source) with "Runner" (execution harness). The RuntimeAdapter system supersedes this.

### 1.3 Execution Integration (`sdlc_runner.py`)

**Status:** ⚠️ Does NOT use RuntimeRegistry; uses legacy `resolve_runner()` function

**Current Flow:**

```python
resolve_runner(config) -> StageRunner enum  # "ollama", "codex", "claude"
  ↓
if runner == StageRunner.ollama:
    run_ollama_stage(...)  # Uses OllamaCodingAgent directly
elif runner in (StageRunner.codex, StageRunner.claude):
    run_cli_stage(...)  # Builds CLI command inline
```

**Problems:**
1. ❌ Ignores RuntimeRegistry completely
2. ❌ Duplicated CLI command construction (should be in adapters)
3. ❌ No use of `RuntimeAdapter.execute()`
4. ❌ Direct dependency on `OllamaCodingAgent` instead of unified interface

**Verdict:** Execution layer is **not integrated** with the Runtime Adapter architecture.

### 1.4 OllamaCodingAgent (Native Agent Loop)

**Location:** `backend/app/services.py` (class `OllamaCodingAgent`)

**Status:** ✅ Fully functional, complete agent loop with tool calling

**Features:**
- ✅ Ollama API integration
- ✅ Tool calling (read_file, write_file, list_files, delete_file, search_files, run_command)
- ✅ Iterative execution loop (up to 10 iterations)
- ✅ Change tracking
- ✅ Safe command filtering
- ✅ Multi-directory read access (workdir + knowledge_path)

**Problems:**
1. ⚠️ Not integrated with RuntimeAdapter.execute()
2. ⚠️ Not reusable for other API-based providers (AVALAI, OpenAI-compatible)
3. ⚠️ Tool definitions hardcoded, not extensible

**Verdict:** Excellent implementation, needs **adapter wrapper and generalization**.

### 1.5 Configuration Resolution

**Location:** `backend/app/config_resolver.py`

**Status:** ✅ Partially complete, good architecture

**Features:**
- ✅ Hierarchy: Task → Agent → Stage → Project → Global
- ✅ Origin tracking (provider_source, model_source)
- ✅ Validation against RuntimeRegistry
- ✅ Clear error messages

**Missing:**
1. ⚠️ Not used by `sdlc_runner.py`
2. ⚠️ No global defaults storage (only env vars)
3. ⚠️ Tool configuration not included
4. ⚠️ Execution profiles not integrated

**Verdict:** Good foundation, needs **integration** and **global config storage**.

### 1.6 Execution Profiles

**Location:** `backend/app/execution_profiles.py`

**Status:** ✅ Fully implemented

**Features:**
- ✅ Named profiles (fast, accurate, local-only, production, etc.)
- ✅ Per-stage overrides
- ✅ Profile manager with CRUD operations

**Problems:**
1. ⚠️ Not exposed in API
2. ⚠️ Not used by configuration resolver
3. ⚠️ No UI

**Verdict:** Complete but **unused**.

### 1.7 Model Registry

**Status:** ❌ **MISSING**

**Current State:**
- Model discovery exists per-provider (Ollama API, Codex App Server, Claude hardcoded list)
- No unified model catalog
- No cross-provider model comparison
- No capability tracking
- No manual model registration

**Verdict:** **Must be implemented**.

---

## 2. Architectural Contradictions

### 2.1 AVALAI Is NOT a Runtime

**Current Implementation:** `AvalaRuntimeAdapter` in `runtime_registry.py`

**Reality:** AVALAI is an **OpenAI-compatible API endpoint** (like any other API provider)

**Correct Architecture:**
- AVALAI should be a **Provider configuration** (OpenAI-compatible type)
- Native TaskLoom Runtime should use it as a model backend
- Multiple OpenAI-compatible endpoints should be supported simultaneously

**Impact:** Medium - Requires architectural clarification but code is reusable

### 2.2 Duplicate Execution Abstractions

**Problem:** Two parallel systems for the same responsibility

| Feature | RuntimeAdapter | ProviderInterface |
|---------|---------------|-------------------|
| Check availability | `is_available()` | `check_availability()` |
| List models | Via provider | `get_available_models()` |
| Execute agent | `execute()` | `execute_agent()` |
| Identify | `runtime_id()` | `get_provider_id()` |

**Current State:**
- RuntimeAdapter system is newer and better designed
- Provider system still used for model discovery
- No clear ownership

**Resolution:** **Merge into RuntimeAdapter + separate Provider Registry**

### 2.3 Ollama Confusion: API vs Agent

**Problem:** Ollama has THREE separate implementations:

1. `OllamaRuntimeAdapter` - API wrapper, returns text response
2. `OllamaProvider` - Model discovery + delegates to `OllamaAgentRunner`  
3. `OllamaCodingAgent` - Full agent loop with tools

**Reality:** Ollama is **just a model inference API** (like OpenAI API)

**Correct Architecture:**
- **Provider:** Ollama Local (endpoint + model discovery)
- **Runtime:** TaskLoom Native Agent Loop (uses any compatible API)
- **Agent:** `NativeAgentRuntime` (generalized from `OllamaCodingAgent`)

**Impact:** High - Requires consolidation and renaming

### 2.4 CLI Agents as Providers vs Runtimes

**Current Confusion:**
- `CodexProvider`, `ClaudeProvider` exist in `providers.py`
- `CodexRuntimeAdapter`, `ClaudeRuntimeAdapter` exist in runtime system
- Both have overlapping responsibilities

**Reality:**
- Codex CLI is a **Runtime** (execution harness)
- Claude CLI is a **Runtime** (execution harness)
- They manage their own model selection (runtime-managed provider)

**Resolution:** **Keep only RuntimeAdapters, remove Provider implementations for CLI tools**

---

## 3. What Is Working and Can Be Reused

### 3.1 Fully Working Components ✅

| Component | File | Status | Action |
|-----------|------|--------|--------|
| RuntimeAdapter interface | `runtime_adapter.py` | ✅ Excellent | Keep as-is |
| CodexRuntimeAdapter | `codex_runtime_adapter.py` | ✅ Complete | Minor improvements |
| ClaudeRuntimeAdapter | `claude_runtime_adapter.py` | ✅ Complete | Minor improvements |
| RuntimeRegistry | `runtime_registry.py` | ✅ Functional | Keep, add OpenCode/Hermes |
| OllamaCodingAgent | `services.py` | ✅ Excellent | Extract & generalize |
| ConfigurationResolver | `config_resolver.py` | ✅ Good design | Integrate with execution |
| ExecutionProfiles | `execution_profiles.py` | ✅ Complete | Expose in API & UI |
| Secret store | `secret_store.py` | ✅ Working | Use for all API keys |

### 3.2 Needs Refactoring ⚠️

| Component | File | Issue | Action |
|-----------|------|-------|--------|
| OllamaRuntimeAdapter | `ollama_runtime_adapter.py` | Returns text, not agent result | Delegate to NativeAgentRuntime |
| AvalaRuntimeAdapter | `avalai_runtime_adapter.py` | Architecturally wrong | Move to Provider Registry |
| Provider system | `providers.py` | Duplicate of RuntimeAdapter | Deprecate or simplify to model discovery only |
| sdlc_runner.py | `sdlc_runner.py` | Doesn't use RuntimeRegistry | Refactor to use ExecutionManager |
| ProjectAISettings | `models.py` | Mixed runtime/provider/model | Separate concerns |

### 3.3 Missing Components ❌

| Component | Reason | Priority |
|-----------|--------|----------|
| NativeAgentRuntime | Generalized agent loop for API providers | **HIGH** |
| Provider Registry | Separate provider config from runtime | **HIGH** |
| Model Registry | Unified model catalog | **HIGH** |
| OpenCode adapter | Required by spec | **MEDIUM** |
| Hermes adapter | Required by spec | **MEDIUM** |
| Execution Manager | Unified execution entry point | **HIGH** |
| Compatibility Validator | Pre-execution validation | **MEDIUM** |
| Global config storage | Persistent global defaults | **LOW** |
| Frontend UI | Expose runtime/provider/model selection | **HIGH** |

---

## 4. Files Requiring Modification

### 4.1 Core Refactoring (High Priority)

| File | Changes Required | Effort |
|------|------------------|--------|
| `backend/app/runtime_adapter.py` | Add `NativeAgentRuntime` class | Medium |
| `backend/app/runtime_registry.py` | Remove AVALAI, add OpenCode/Hermes | Low |
| `backend/app/providers.py` | **Decision:** Deprecate OR simplify to Provider Registry | Medium |
| `backend/app/ollama_runtime_adapter.py` | Delegate to `NativeAgentRuntime` | Low |
| `backend/app/avalai_runtime_adapter.py` | Move to Provider Registry or remove | Low |
| `backend/app/services.py` | Extract `OllamaCodingAgent` → `NativeAgentRuntime` | Medium |
| `backend/app/sdlc_runner.py` | Use RuntimeRegistry + ExecutionManager | High |
| `backend/app/config_resolver.py` | Integrate provider registry, tools | Medium |
| `backend/app/models.py` | Separate Runtime/Provider/Model in `AgentConfig` | Medium |

### 4.2 New Components (High Priority)

| File | Purpose | Effort |
|------|---------|--------|
| `backend/app/native_agent_runtime.py` | Generalized agent loop for API providers | Medium |
| `backend/app/provider_registry.py` | Provider configuration management | Medium |
| `backend/app/model_registry.py` | Unified model catalog | Medium |
| `backend/app/execution_manager.py` | Unified execution entry point | Medium |
| `backend/app/opencode_runtime_adapter.py` | OpenCode CLI adapter | Medium |
| `backend/app/hermes_runtime_adapter.py` | Hermes CLI adapter | Medium |
| `backend/app/compatibility_validator.py` | Pre-execution validation | Low |

### 4.3 Integration & Testing (Medium Priority)

| File | Changes | Effort |
|------|---------|--------|
| `backend/app/main.py` | New API endpoints for runtimes/providers/models | Low |
| `backend/tests/test_runtime_adapter.py` | Tests for all adapters | High |
| `backend/tests/test_native_agent_runtime.py` | Tests for agent loop | High |
| `backend/tests/test_config_resolver.py` | Integration tests | Medium |
| `backend/tests/test_sdlc_runner.py` | Update for new execution flow | Medium |

### 4.4 Frontend (High Priority)

| Component | Changes | Effort |
|-----------|---------|--------|
| AI Settings Page | New unified settings UI | High |
| Project Configuration | Runtime/Provider/Model selection | Medium |
| Stage Configuration | Per-stage overrides with inheritance UI | Medium |

---

## 5. Reusable Components Analysis

### 5.1 Keep As-Is ✅

**RuntimeAdapter Interface** (`runtime_adapter.py`)
- **Reason:** Perfect abstraction, matches requirements exactly
- **Usage:** Base class for all runtimes
- **Action:** None

**CodexRuntimeAdapter** (`codex_runtime_adapter.py`)
- **Reason:** Complete, working CLI integration
- **Improvements needed:** Add OpenCode/Hermes command detection
- **Action:** Minor refactor for multi-CLI support

**ClaudeRuntimeAdapter** (`claude_runtime_adapter.py`)
- **Reason:** Complete, working CLI integration
- **Action:** None

**ConfigurationResolver** (`config_resolver.py`)
- **Reason:** Clean hierarchy logic, good error handling
- **Action:** Integrate with execution, add provider registry

**ExecutionProfiles** (`execution_profiles.py`)
- **Reason:** Complete implementation
- **Action:** Expose in API and UI

**Secret Store** (`secret_store.py`)
- **Reason:** Working keyring integration
- **Action:** Use for all API keys (Ollama cloud, AVALAI, OpenAI-compatible)

### 5.2 Extract & Generalize 🔄

**OllamaCodingAgent** → **NativeAgentRuntime**
- **Extract from:** `services.py`
- **Generalize:** Support any OpenAI-compatible chat API
- **New interface:** `NativeAgentRuntime(provider: Provider, model: str)`
- **Reusable for:** Ollama, AVALAI, OpenAI API, any OpenAI-compatible endpoint

**Provider Discovery** → **Provider Registry**
- **Extract from:** `providers.py` model discovery methods
- **Purpose:** Manage provider endpoints, credentials, model catalogs
- **API:** Add/edit/test providers, discover models

### 5.3 Deprecate or Simplify 🗑️

**ProviderInterface** (`providers.py`)
- **Decision:** Either deprecate entirely OR simplify to pure model discovery
- **If simplify:** Remove `execute_agent()`, keep only discovery
- **If deprecate:** Move model discovery to `ProviderRegistry`
- **Recommendation:** Deprecate, fold model discovery into RuntimeAdapters

**AvalaRuntimeAdapter**
- **Decision:** Not a runtime, move to Provider Registry
- **Action:** Create `OpenAICompatibleProvider` configuration type

**StageRunner enum**
- **Current:** `auto`, `ollama`, `codex`, `claude`
- **Problem:** Mixes runtime type with specific tools
- **Action:** Keep for backward compatibility, map to runtime_id internally

---

## 6. Existing Tests to Preserve

### 6.1 Must Pass Without Changes ✅

| Test File | Coverage | Action |
|-----------|----------|--------|
| `test_multi_provider.py` | Configuration hierarchy | Keep all tests |
| `test_project_repository.py` | Git integration | No changes needed |
| `test_sdlc_autonomy.py` | SDLC workflow | Update for new execution |
| `test_secret_store.py` | Keyring integration | Keep all tests |

### 6.2 Must Be Updated 🔄

| Test File | Reason | Updates Needed |
|-----------|--------|----------------|
| `test_sdlc_runner.py` | Uses old execution flow | Mock RuntimeRegistry |
| `test_avalai_runtime.py` | AVALAI architecture changed | Test as Provider, not Runtime |
| `test_api.py` | New endpoints | Add runtime/provider/model endpoints |

### 6.3 New Tests Required ✅

| Test File | Purpose |
|-----------|---------|
| `test_native_agent_runtime.py` | Test generalized agent loop |
| `test_runtime_registry.py` | Test runtime discovery and selection |
| `test_provider_registry.py` | Test provider configuration |
| `test_model_registry.py` | Test model catalog |
| `test_execution_manager.py` | Test unified execution |
| `test_opencode_runtime.py` | Test OpenCode adapter |
| `test_hermes_runtime.py` | Test Hermes adapter |

---

## 7. Migration Strategy

### Phase 1: Core Architecture (Week 1-2)

**Goal:** Establish clean Runtime/Provider/Model separation

**Tasks:**
1. Create `NativeAgentRuntime` by extracting/generalizing `OllamaCodingAgent`
2. Create `ProviderRegistry` for endpoint configuration
3. Create `ModelRegistry` for unified catalog
4. Refactor `OllamaRuntimeAdapter` to use `NativeAgentRuntime`
5. Move AVALAI to `ProviderRegistry` as OpenAI-compatible provider
6. Update `RuntimeRegistry` to remove AVALAI runtime
7. Write tests for new components

**Deliverables:**
- `backend/app/native_agent_runtime.py`
- `backend/app/provider_registry.py`
- `backend/app/model_registry.py`
- Updated `ollama_runtime_adapter.py`
- Tests passing

**Validation:**
- Ollama mode works with native agent loop
- Multiple OpenAI-compatible providers can be configured
- Model catalog shows all available models

### Phase 2: CLI Runtime Adapters (Week 2-3)

**Goal:** Add OpenCode and Hermes CLI support

**Tasks:**
1. Research OpenCode CLI commands and options
2. Research Hermes CLI commands and options
3. Implement `OpenCodeRuntimeAdapter`
4. Implement `HermesRuntimeAdapter`
5. Update `RuntimeRegistry` to register new adapters
6. Test CLI detection, version checking, execution
7. Document CLI-specific configuration

**Deliverables:**
- `backend/app/opencode_runtime_adapter.py`
- `backend/app/hermes_runtime_adapter.py`
- Updated runtime registry
- CLI detection tests

**Validation:**
- OpenCode CLI detected and can be selected
- Hermes CLI detected and can be selected
- Both can execute stages successfully

### Phase 3: Execution Integration (Week 3-4)

**Goal:** Integrate RuntimeRegistry into SDLC execution

**Tasks:**
1. Create `ExecutionManager` as unified entry point
2. Refactor `sdlc_runner.py` to use `ExecutionManager`
3. Integrate `ConfigurationResolver` with execution
4. Update all stage execution to use RuntimeAdapters
5. Remove legacy `resolve_runner()` function
6. Migrate existing projects to new configuration format
7. Ensure backward compatibility

**Deliverables:**
- `backend/app/execution_manager.py`
- Refactored `sdlc_runner.py`
- Migration script for existing projects
- Integration tests

**Validation:**
- All SDLC stages execute correctly
- Configuration hierarchy works (global → project → stage)
- Existing projects still work
- All existing tests pass

### Phase 4: Compatibility & Validation (Week 4)

**Goal:** Add pre-execution validation

**Tasks:**
1. Implement `CompatibilityValidator`
2. Add runtime/provider/model combination checking
3. Add capability matching (tool calling, vision, etc.)
4. Add credential validation
5. Provide clear diagnostic messages
6. Add validation to configuration UI

**Deliverables:**
- `backend/app/compatibility_validator.py`
- Validation API endpoints
- Clear error messages
- Tests

**Validation:**
- Invalid combinations rejected with clear messages
- Missing credentials detected before execution
- Capability mismatches prevented

### Phase 5: API & Frontend (Week 5-6)

**Goal:** Expose new architecture in UI

**Tasks:**
1. Add API endpoints for runtime management
2. Add API endpoints for provider management
3. Add API endpoints for model catalog
4. Add API endpoints for execution profiles
5. Build unified AI Settings page
6. Build runtime selection UI
7. Build provider configuration UI
8. Build model selection UI
9. Update project/stage configuration screens
10. Add inheritance visualization

**Deliverables:**
- API endpoints in `main.py`
- `frontend/src/components/AISettings/` directory
- Updated project configuration UI
- User documentation

**Validation:**
- Users can configure runtimes from UI
- Users can add/test providers
- Users can see all available models
- Stage overrides work with inheritance display

### Phase 6: Documentation & Cleanup (Week 6)

**Goal:** Complete documentation and remove deprecated code

**Tasks:**
1. Update architecture documentation
2. Write user guide for runtime/provider/model configuration
3. Document OpenCode and Hermes setup
4. Remove deprecated `ProviderInterface` if not needed
5. Remove or simplify `providers.py`
6. Clean up unused code
7. Final regression testing

**Deliverables:**
- Updated `AI-EXECUTION-SYSTEM-OVERVIEW.md`
- User guide for AI configuration
- Runtime/Provider setup guides
- Clean codebase

**Validation:**
- Documentation matches implementation
- No deprecated code remains
- All tests pass
- User guide is complete

---

## 8. Acceptance Criteria

### 8.1 Architectural Criteria ✅

- [ ] Runtime, Provider, and Model are independently configurable
- [ ] No confusion between execution harness and model source
- [ ] AVALAI is a Provider configuration, not a Runtime
- [ ] Native TaskLoom agent loop supports any OpenAI-compatible API
- [ ] Multiple OpenAI-compatible endpoints can coexist
- [ ] CLI runtimes (Codex, Claude, OpenCode, Hermes) only manage execution

### 8.2 Functional Criteria ✅

- [ ] **Ollama Mode:** Discover local models, use native agent loop, perform file operations
- [ ] **Codex CLI:** Execute as external runtime with its own model management
- [ ] **Claude CLI:** Execute as external runtime with its own model management
- [ ] **OpenCode CLI:** Execute as external runtime (if installed)
- [ ] **Hermes CLI:** Execute as external runtime (if installed)
- [ ] **Configuration hierarchy:** Global → Project → Stage works correctly
- [ ] **Stage overrides:** Each stage can use different runtime/provider/model
- [ ] **Backward compatibility:** Existing projects still work

### 8.3 Validation Criteria ✅

- [ ] Invalid runtime/provider/model combinations rejected with clear errors
- [ ] Missing credentials detected before execution
- [ ] Runtime availability checked at configuration time
- [ ] Model capabilities matched with requirements

### 8.4 Testing Criteria ✅

- [ ] All existing tests pass (or updated appropriately)
- [ ] New tests for all runtime adapters
- [ ] New tests for native agent runtime
- [ ] New tests for provider/model registries
- [ ] Integration tests for complete execution flow
- [ ] No test requires paid API access

### 8.5 UI Criteria ✅

- [ ] Unified AI Settings page exists
- [ ] Runtime selection with status indicators
- [ ] Provider configuration with connection testing
- [ ] Model catalog with capabilities display
- [ ] Execution profile management
- [ ] Project/stage configuration with inheritance visualization
- [ ] Clear indication of where each setting comes from

---

## 9. Risk Assessment

### 9.1 High Risk ⚠️

**Breaking existing projects**
- **Mitigation:** Backward-compatible migration script
- **Testing:** Run against existing project configurations

**Execution flow regression**
- **Mitigation:** Comprehensive integration tests
- **Testing:** Run all SDLC stages end-to-end

### 9.2 Medium Risk ⚠️

**OpenCode/Hermes CLI undocumented**
- **Mitigation:** Research actual CLI before implementing
- **Contingency:** Mark as "coming soon" if CLI doesn't support required features

**Provider/Runtime confusion persists**
- **Mitigation:** Clear documentation and consistent naming
- **Validation:** Code review for architectural consistency

### 9.3 Low Risk ✓

**Frontend complexity**
- **Mitigation:** Incremental UI development with user feedback

**Performance impact**
- **Mitigation:** Minimal - mostly configuration loading

---

## 10. Recommendations

### 10.1 Architecture Decisions

1. **Deprecate `ProviderInterface`** - It duplicates RuntimeAdapter and confuses responsibilities
2. **Keep RuntimeAdapter as the primary abstraction** - It's well-designed and complete
3. **Generalize OllamaCodingAgent** - Make it work with any OpenAI-compatible API
4. **AVALAI must be a Provider, not a Runtime** - This is non-negotiable for clean architecture

### 10.2 Implementation Priorities

**Must Do (Phase 1-3):**
- Native agent runtime for API providers
- Provider registry for endpoint configuration
- Execution manager integration
- Ollama and Codex/Claude working end-to-end

**Should Do (Phase 4-5):**
- OpenCode and Hermes adapters
- Compatibility validation
- UI for runtime/provider/model selection

**Nice to Have (Phase 6):**
- Advanced execution profiles
- Model capability tracking
- Usage/cost tracking

### 10.3 Development Approach

**Incremental, not big-bang:**
- Each phase should produce working, testable functionality
- No phase should break existing functionality
- Tests must pass at the end of each phase

**Backward compatibility mandatory:**
- Existing projects must continue to work
- Configuration migrations must be automatic
- CLI detection should be graceful (feature detection, not failure)

**Testing-first for new code:**
- Write tests for NativeAgentRuntime before extracting
- Write tests for new adapters before implementing
- Integration tests for execution flow

---

## 11. Conclusion

TaskLoom has **excellent architectural foundations** in the RuntimeAdapter system and OllamaCodingAgent. The main work is **consolidation and integration**, not ground-up rewrites.

**Key Success Factors:**
1. Clear separation: Runtime (execution) vs Provider (model source)
2. Generalization: NativeAgentRuntime for all API providers
3. Integration: Use RuntimeRegistry throughout execution flow
4. Validation: Catch configuration errors before execution
5. UI: Make the architecture visible and understandable

**Estimated Total Effort:** 6 weeks (1 developer, full-time)

**Biggest Risk:** Architectural confusion persisting - **mitigate with clear documentation and consistent naming**

**Biggest Opportunity:** TaskLoom becomes a true **orchestration platform** that can use any AI tool

---

**Next Steps:** Begin Phase 1 - Core Architecture Refactoring
