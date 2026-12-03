# TaskLoom AI Execution Management System - Phase 1 Audit

**Date:** 2024
**Auditor:** Kiro AI Assistant  
**Objective:** Comprehensive audit of existing AI execution architecture before implementing provider-agnostic system

---

## Executive Summary

TaskLoom currently implements a **partially provider-aware** AI execution system with:
- **Working integrations:** Codex CLI, Claude CLI, Ollama
- **Configuration layers:** Project-level and Stage-level model selection
- **Execution patterns:** CLI-based (Codex/Claude) and Ollama API
- **Missing capabilities:** Runtime/Provider/Model abstraction, full inheritance, execution profiles

The system has the foundational elements for a provider-agnostic architecture, but several key abstractions are **implicit** rather than **explicit**, and Runtime/Provider/Model are currently **coupled** rather than **independently configurable**.

---

## 1. Capability Matrix

| Capability | Existing | Partial | Missing | Required Changes |
|-----------|----------|---------|---------|------------------|
| **Runtime Abstraction** |  |  | ✓ | Create explicit Runtime registry and adapter interface |
| **Claude Code Runtime** | ✓ |  |  | Refactor into Runtime adapter |
| **Codex Runtime** | ✓ |  |  | Refactor into Runtime adapter |
| **Ollama CLI Runtime** |  |  | ✓ | Determine if needed; Ollama currently uses API |
| **OpenCode Runtime** |  |  | ✓ | Add if CLI exists and is compatible |
| **Hermes Runtime** |  |  | ✓ | Add if CLI exists and is compatible |
| **Kiro Integration** |  |  | ✓ | Requires research on Kiro's orchestration API |
| **Provider Registry** |  | ✓ |  | Expand `ProviderInterface` to full registry |
| **Ollama Local Provider** | ✓ |  |  | Already implemented via `OllamaProvider` |
| **Ollama Cloud Provider** |  |  | ✓ | Add endpoint configuration |
| **OpenAI Provider** |  | ✓ |  | Partial (Codex wraps OpenAI models) |
| **Anthropic Provider** |  | ✓ |  | Partial (Claude CLI wraps Anthropic) |
| **OpenAI-Compatible Provider** |  |  | ✓ | Add generic endpoint configuration |
| **Model Catalog** | ✓ |  |  | Exists per-provider; needs unified interface |
| **Model Discovery** | ✓ |  |  | Implemented for Ollama, Codex, Claude |
| **Global Defaults** |  | ✓ |  | Partial (env vars); needs UI + storage |
| **Project Overrides** | ✓ |  |  | Exists in `ProjectAISettings` |
| **Stage Overrides** | ✓ |  |  | Exists in `StageProviderConfig` |
| **Execution Profiles** |  |  | ✓ | Create reusable profile system |
| **Tool Management** | ✓ |  |  | MCP integration exists; needs registry |
| **MCP Integration** | ✓ |  |  | Working; needs per-stage policy |
| **Runtime Compatibility Validation** |  |  | ✓ | Add pre-execution validation layer |
| **Execution Monitoring** | ✓ |  |  | Logs exist; needs structured metadata |
| **Secret Management** | ✓ |  |  | Exists in `secret_store.py` |
| **Configuration Inheritance** |  | ✓ |  | Partial; needs resolver service |
| **Frontend AI Settings UI** |  | ✓ |  | Model settings exist; needs full provider UI |

---

## 2. Current Architecture Analysis

### 2.1 Agent Runtime / Harness

**Current State:**
- **AgentType Enum:** `codex`, `claude`, `ollama` (in `models.py`)
- **StageRunner Enum:** `auto`, `ollama`, `claude`, `codex` (in `models.py`)
- **Execution Logic:** Scattered across `sdlc_runner.py` and `services.py`

**Key Files:**
```
backend/app/sdlc_runner.py:
  - resolve_runner(config, workdir) → picks Ollama vs CLI
  - run_cli_stage() → executes Codex/Claude
  - run_ollama_stage() → executes Ollama agent

backend/app/services.py:
  - OllamaAgentRunner
  - OpenAICodingAgent  
  - OllamaCodingAgent
  - agent_executable() → returns CLI path
  - initial_agent_args() → constructs CLI arguments
```

**Issues:**
1. Runtime selection is **implicit** in `resolve_runner()` and scattered
2. CLI command construction mixed with business logic
3. No adapter interface; each Runtime has custom handling
4. `StageRunner` and `AgentType` overlap but serve different purposes
5. Tool integration is CLI-specific (MCP server arguments)

**Required Changes:**
- Create **RuntimeAdapter** interface with methods:
  - `is_available()`, `get_version()`, `validate_config()`
  - `construct_command()`, `launch()`, `stream_output()`
  - `handle_cancellation()`, `get_exit_status()`
- Implement **CodexRuntimeAdapter**, **ClaudeRuntimeAdapter**, **OllamaRuntimeAdapter**
- Extract all CLI-specific logic into adapters
- Centralize Runtime registry

---

### 2.2 Model Provider

**Current State:**
- **Provider Abstraction:** `ProviderInterface` exists in `providers.py`
- **Implementations:** `OllamaProvider`, `CodexProvider`, `ClaudeProvider`
- **Registry:** `ProviderRegistry` and global `provider_registry`
- **Configuration:** Stored in `ProjectAISettings.ollama_endpoint`

**Key Models:**
```python
# models.py
class ProjectAISettings(BaseModel):
    default_provider: str = "ollama"
    default_model: str = "qwen3:4b"
    stage_providers: dict[str, StageProviderConfig]
    ollama_endpoint: str = "http://localhost:11434"
    codex_endpoint: str = ""
    claude_endpoint: str = ""
```

**What Works:**
- Provider interface with `check_availability()`, `get_available_models()`, `validate_model()`
- Discovery for Ollama (API), Codex (App Server), Claude (known list)
- Per-project provider and model configuration
- Per-stage provider overrides

**Issues:**
1. Codex/Claude providers do **NOT** implement full `execute_agent()` — raises `NotImplementedError`
2. Endpoints are stored per-project; no **global provider registry**
3. Authentication is implicit (CLI login status); no unified credential storage
4. Provider type (Local vs Cloud) not distinguished
5. No OpenAI-Compatible or Ollama Cloud support

**Required Changes:**
- Expand Provider registry to include:
  - Provider ID, Display Name, Type (Local/Cloud/CLI)
  - Base URL, Authentication method, API key reference
  - Connection status, Enabled/disabled
- Add **Global Provider Configuration** (not just project-level)
- Implement **OpenAI-Compatible Provider**
- Add **Ollama Cloud Provider** (different endpoint)
- Unify credential storage (use existing `secret_store.py`)
- Complete `execute_agent()` for CLI providers (or mark as Runtime-only)

---

### 2.3 Model Registry

**Current State:**
- **Model Info:** `ModelInfo` class exists
- **Discovery Services:**
  - `OllamaDiscoveryService` (fetches from `/api/tags`)
  - Codex: via `codex_account_status()` → `model/list`
  - Claude: hardcoded `KNOWN_MODELS` list in `ClaudeProvider`

**What Works:**
- Model discovery per provider
- Model metadata: name, family, parameters, capabilities
- Stage-specific model assignment

**Issues:**
1. No **unified model catalog** across providers
2. Discovery is provider-specific; no abstraction
3. Unknown capabilities default to `False`; no "unknown" state
4. No model validation before execution
5. No model refresh mechanism in UI

**Required Changes:**
- Create **ModelRegistry** service
- Implement `refresh_models(provider_id)` endpoint
- Add `test_model_availability(provider, model)` validation
- Support manual model registration
- Add capability validation (tool calling, vision, reasoning)
- Create UI for model catalog management

---

### 2.4 Tool Registry

**Current State:**
- **MCP Integration:** Working via `guide_mcp.py` and CLI arguments
- **MCP Configuration:** Per-task via `TaskRequest.mcp_server_name`
- **Tool Categories:** Implicit (MCP, Shell, Git, internal)

**Key Logic:**
```python
# sdlc_runner.py
def build_mcp_arguments(task, project, config) -> list[str]:
    # Constructs CLI arguments for MCP servers
```

**What Works:**
- MCP servers can be configured per-task
- Validation of MCP availability before execution
- MCP status tracking (not_configured, checking, ready, blocked, warning)

**Issues:**
1. Tool configuration is **per-task**, not per-stage or per-project
2. No unified **Tool Registry**
3. MCP is the only formalized tool integration
4. Shell/Git/Browser tools are implicit in Runtime capabilities
5. No tool compatibility validation (Runtime vs Tool)

**Required Changes:**
- Create **ToolRegistry** with tool types:
  - MCP Servers, Internal Tools, Shell, Git, Browser, API Integrations
- Implement **Tool Profiles** (reusable tool sets)
- Add **Stage-specific tool access policies**
- Validate tool compatibility with Runtime
- Support tool enable/disable per project/stage

---

## 3. Configuration Hierarchy

### 3.1 Global Defaults

**Current State:**
- **Environment Variables:**
  ```
  OLLAMA_BASE_URL, OLLAMA_MODEL
  TASKLOOM_DEFAULT_PROJECT_PATH
  TASKLOOM_DEFAULT_AGENT_TYPE
  ```
- **Functions:** `project_defaults()` in `main.py`

**Issues:**
1. No persistent storage for global defaults (only env vars)
2. No UI for managing global configuration
3. No global provider registry
4. Defaults are project-centric, not execution-centric

**Required Changes:**
- Create **GlobalExecutionSettings** model
- Store in `~/.taskloom/execution-defaults.json`
- Add UI in Settings section
- Include: default Runtime, Provider, Model, Tool Profile

---

### 3.2 Project-Level Overrides

**Current State:**
- **Model:** `ProjectAISettings` in `SDLCProjectConfig`
- **Storage:** Per-project JSON in `~/.taskloom/sdlc-projects/`
- **Features:**
  - `default_provider`, `default_model`
  - `stage_providers: dict[str, StageProviderConfig]`
  - `ollama_endpoint`

**What Works:**
- Project can override default provider/model
- Stages can inherit or override project settings

**Issues:**
1. Only model/provider; no Runtime or Tool configuration
2. `StageProviderConfig.inherit_from_project` is per-stage, but no "reset to inherit" operation
3. No execution profile assignment

**Required Changes:**
- Expand `ProjectAISettings` to include:
  - Runtime selection
  - Tool profile reference
  - Execution limits (timeout, retries)
- Add "reset to global" operation

---

### 3.3 Stage-Level Overrides

**Current State:**
- **Model:** `StageProviderConfig` with `provider`, `model`, `inherit_from_project`
- **Resolution:** `ProjectAISettings.get_provider_for_stage()`
- **Agent Config:** `AgentConfig` has `provider_override`, `model_override`

**What Works:**
- Stage can override provider and model
- Clear inheritance flag
- Resolution logic exists

**Issues:**
1. **Two override mechanisms:** `StageProviderConfig` AND `AgentConfig.provider_override`
2. No Runtime override at stage level
3. No Tool profile override
4. Unclear precedence between the two override systems

**Required Changes:**
- **Unify override mechanisms** (choose one: `AgentConfig` OR `StageProviderConfig`)
- Add Runtime and Tool profile overrides
- Document clear precedence rules
- Implement **Configuration Resolver** service

---

### 3.4 Configuration Resolution

**Current State:**
- **Partial Implementation:**
  ```python
  def get_effective_provider(ai_settings, stage):
      # Priority: agent_config.provider_override → stage_providers → project defaults
  ```

**Issues:**
1. Resolution logic is scattered
2. No single source of truth for effective configuration
3. No origin tracking (which level provided each value)

**Required Changes:**
- Create **ConfigurationResolver** service
- Return resolved config with origin metadata:
  ```json
  {
    "runtime": {"value": "codex", "source": "project"},
    "provider": {"value": "ollama-local", "source": "global"},
    "model": {"value": "qwen-coder", "source": "stage"}
  }
  ```
- Add `GET /api/execution/effective/{project_id}/{stage}` endpoint

---

## 4. Execution Profiles

**Current State:**
- **Project Profiles:** Exist for Git/test configuration (`ProjectProfile`)
- **No Execution Profiles**

**Required Implementation:**
- Model: `ExecutionProfile` with:
  - Name, Description
  - Runtime, Provider, Model
  - Tool profile reference
  - Execution limits
  - Runtime-specific options
- Storage: `~/.taskloom/execution-profiles.json`
- APIs: CRUD for profiles
- UI: Profile management in Settings

---

## 5. Compatibility Validation

**Current State:**
- **Runtime Availability:** `resolve_runner()` checks CLI existence
- **Provider Availability:** `ProviderInterface.check_availability()`
- **Model Validation:** `validate_model()`
- **MCP Validation:** Pre-execution check

**Issues:**
1. No pre-execution **compatibility matrix** validation
2. No check if Runtime can use Provider
3. No capability matching (e.g., does model support tool calling?)
4. Failures discovered at execution time, not configuration time

**Required Implementation:**
- Create **CompatibilityValidator** service
- Validate before execution:
  1. Runtime installed/accessible?
  2. Runtime version supported?
  3. Provider configured and reachable?
  4. Model available on Provider?
  5. Can Runtime use this Provider? (e.g., Codex CLI cannot use Ollama endpoint)
  6. Does Model support required capabilities?
  7. Are Tools compatible with Runtime?
  8. Are credentials available?
- Return: `Compatible`, `CompatibleWithLimitations`, `NotCompatible`, `NotConfigured`
- Add diagnostic messages

---

## 6. Runtime Adapter Interface

**Proposed Interface:**
```python
class RuntimeAdapter(ABC):
    @abstractmethod
    def runtime_id(self) -> str: pass
    
    @abstractmethod
    def display_name(self) -> str: pass
    
    @abstractmethod
    async def is_available(self) -> bool: pass
    
    @abstractmethod
    async def get_version(self) -> str: pass
    
    @abstractmethod
    def validate_config(self, config: dict) -> bool: pass
    
    @abstractmethod
    def supported_providers(self) -> list[str]: pass
    
    @abstractmethod
    def construct_command(self, 
        workdir: Path,
        prompt: str,
        provider: str,
        model: str,
        tools: list[str],
        config: dict
    ) -> list[str]: pass
    
    @abstractmethod
    async def launch(self, command: list[str], workdir: Path) -> Process: pass
    
    @abstractmethod
    async def stream_output(self, process: Process) -> AsyncIterator[str]: pass
    
    @abstractmethod
    async def cancel(self, process: Process) -> None: pass
    
    @abstractmethod
    def parse_exit_status(self, exit_code: int, output: str) -> ExecutionResult: pass
```

**Implementation Priority:**
1. **CodexRuntimeAdapter** (refactor existing)
2. **ClaudeRuntimeAdapter** (refactor existing)
3. **OllamaAPIRuntimeAdapter** (refactor existing `OllamaAgentRunner`)
4. **OpenCodeRuntimeAdapter** (new)
5. **HermesRuntimeAdapter** (new)

---

## 7. Frontend Analysis

**Current State:**
- **Files:** `frontend/src/` exists but structure unclear (directory read failed)
- **Known Components:**
  - SDLC Dashboard (from guide)
  - Model settings UI (from multi-model-ai-guide.md)
- **APIs Used:**
  - `/api/ollama/connection`, `/api/ollama/models`
  - `/api/sdlc/projects/{id}/model-settings`

**Required Frontend Changes:**
- **AI Settings Section:**
  - Runtime Management (list, test, configure)
  - Provider Management (add, edit, test, discover models)
  - Model Management (catalog, capabilities, test)
  - Tool Management (MCP, internal tools, profiles)
  - Execution Profiles (CRUD)
  - Global Defaults
- **Project Settings:**
  - Execution configuration override
  - Per-stage overrides with inheritance visualization
- **Stage Configuration:**
  - Show effective configuration with source
  - Override controls

---

## 8. Backend APIs

**Existing:**
```
GET  /api/ollama/connection
GET  /api/ollama/models
GET  /api/ollama/models/{model_name}
GET  /api/sdlc/projects/{id}/model-settings
PUT  /api/sdlc/projects/{id}/model-settings
GET  /api/sdlc/projects/{id}/stage-model/{stage}
GET  /api/agents/{agent_type}/status
```

**Required New APIs:**
```
# Runtime Management
GET  /api/execution/runtimes
GET  /api/execution/runtimes/{id}/status
POST /api/execution/runtimes/{id}/test

# Provider Management
GET  /api/execution/providers
POST /api/execution/providers
PUT  /api/execution/providers/{id}
DELETE /api/execution/providers/{id}
POST /api/execution/providers/{id}/test
POST /api/execution/providers/{id}/discover-models

# Model Management
GET  /api/execution/models
POST /api/execution/models  # manual registration
PUT  /api/execution/models/{id}
POST /api/execution/models/{id}/test

# Tool Management
GET  /api/execution/tools
POST /api/execution/tools
PUT  /api/execution/tools/{id}
GET  /api/execution/tool-profiles
POST /api/execution/tool-profiles
PUT  /api/execution/tool-profiles/{id}

# Execution Profiles
GET  /api/execution/profiles
POST /api/execution/profiles
PUT  /api/execution/profiles/{id}
DELETE /api/execution/profiles/{id}

# Configuration
GET  /api/execution/defaults  # global
PUT  /api/execution/defaults
GET  /api/execution/effective/{project_id}/{stage}
POST /api/execution/validate  # compatibility check
```

---

## 9. Database / Storage

**Current Storage:**
- **Projects:** `~/.taskloom/sdlc-projects/{project_id}.json`
- **Sessions:** `~/.taskloom/sessions.json`
- **Profiles:** `~/.taskloom/profiles.json`
- **Secrets:** `secret_store.py` (platform keyring)

**Required New Storage:**
- **Global Providers:** `~/.taskloom/providers.json`
- **Global Execution Defaults:** `~/.taskloom/execution-defaults.json`
- **Execution Profiles:** `~/.taskloom/execution-profiles.json`
- **Model Catalog Cache:** `~/.taskloom/model-catalog.json`

---

## 10. Security

**Current State:**
- **Secret Storage:** `secret_store.py` using platform keyring
- **API Keys:** GitHub tokens stored securely
- **CLI Authentication:** Relies on CLI login (Codex, Claude)

**What Works:**
- Keyring integration for sensitive data
- No plaintext secrets in config files
- API keys not returned to frontend

**Issues:**
1. Provider endpoints (Ollama, OpenAI-Compatible) not validated for safety
2. No credential rotation mechanism
3. No audit log for credential access

**Required Changes:**
- Validate provider endpoint URLs
- Add credential expiry/rotation support
- Log provider configuration changes
- Never log API keys

---

## 11. Monitoring and Observability

**Current State:**
- **Execution Logs:** Stored in `TaskState.logs`
- **Metadata:** Stored in `SDLCTask.agent_results`
- **Streaming:** Live output via SSE

**Issues:**
1. No structured execution metadata (which Runtime/Provider/Model actually used)
2. No token usage tracking (Ollama doesn't expose it)
3. No cost estimation
4. No aggregated analytics

**Required Changes:**
- Add to `AgentResult`:
  ```python
  runtime_used: str
  provider_used: str
  model_used: str
  token_usage: dict | None
  cost_estimate: float | None
  execution_duration: float
  ```
- Create execution history query API
- Do not fabricate token/cost data when unavailable

---

## 12. Testing Requirements

**Current Tests:**
- `test_providers.py` (basic provider availability check)

**Required Test Coverage:**

**Configuration Tests:**
- Global defaults load/save
- Project overrides
- Stage overrides
- Inheritance resolution
- Reset to inherited value
- Execution profile resolution

**Provider Tests:**
- Provider registration
- Connection validation
- Model discovery
- Authentication handling
- Unavailable provider behavior

**Runtime Tests:**
- Availability detection
- Version detection
- Command construction
- Execution lifecycle
- Cancellation
- Error handling

**Compatibility Tests:**
- Supported combinations
- Unsupported combinations
- Missing credentials
- Missing models
- Capability mismatches

**Integration Tests:**
- Global default execution
- Project override execution
- Stage override execution
- Multiple stages with different configs in one task
- Tool isolation between stages

---

## 13. Migration Strategy

**Backward Compatibility:**
1. **Legacy `AgentType`:** Keep for existing tasks; map to Runtime
2. **Legacy `StageRunner`:** Keep; map to Runtime + Provider
3. **Legacy `ProjectModelSettings`:** Auto-convert to `ProjectAISettings`
4. **Environment Variables:** Still respected as fallback defaults

**Migration Path:**
1. Existing projects with `model_settings` → auto-convert to `ai_settings`
2. Existing tasks with `agent_type=codex` → map to `runtime=codex, provider=openai`
3. Existing tasks with `agent_type=ollama` → map to `runtime=ollama-api, provider=ollama-local`
4. No breaking changes to running tasks

---

## 14. Known Limitations

**Current Implementation:**
1. **Codex/Claude Provider:** `execute_agent()` not implemented (execution is in `sdlc_runner.py`)
2. **Ollama CLI:** Not implemented (uses API instead)
3. **Token Usage:** Only available for Codex (via App Server)
4. **Claude Models:** No programmatic catalog; uses known list
5. **Tool Compatibility:** No validation; assumes Runtime supports all tools
6. **Concurrent Execution:** Limited by file locking in SDLC runner

---

## 15. Recommendations

**Phase 1 Priorities:**
1. Create **RuntimeAdapter** interface and refactor existing integrations
2. Expand **Provider Registry** to include global configuration
3. Implement **Configuration Resolver** with clear inheritance
4. Add **Compatibility Validator** for pre-execution checks
5. Create **Execution Profiles** for reusable configurations

**Phase 2 Priorities:**
1. Build **unified AI Settings UI**
2. Implement **Tool Registry** and profiles
3. Add **OpenAI-Compatible Provider**
4. Implement **Ollama Cloud Provider**
5. Complete **monitoring and execution metadata**

**Phase 3 Priorities:**
1. Add **OpenCode** and **Hermes** Runtime adapters
2. Research and implement **Kiro integration** (if API exists)
3. Build **execution analytics dashboard**
4. Implement **credential rotation**
5. Add **advanced compatibility diagnostics**

---

## 16. Risk Assessment

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Breaking existing Codex/Claude integration | High | Medium | Thorough refactoring tests; keep legacy paths |
| Provider API incompatibility | High | Medium | Comprehensive compatibility validation |
| Configuration migration failures | Medium | Low | Auto-migration with fallback to defaults |
| Performance degradation | Medium | Low | Benchmark before/after; optimize resolvers |
| Secret exposure | High | Low | Audit all API responses; never log secrets |

---

## 17. Conclusion

TaskLoom has a **solid foundation** for a provider-agnostic AI execution system:
- Working Codex, Claude, and Ollama integrations
- Partial provider abstraction
- Project and stage-level configuration
- MCP tool integration
- Secret management

**Key Gaps:**
- Runtime/Provider/Model are **coupled**, not independently configurable
- No Runtime adapter abstraction
- No global provider registry
- No execution profiles
- No compatibility validation layer
- Frontend AI settings UI incomplete

**Recommended Approach:**
1. **Refactor without replacing:** Extract working code into adapters
2. **Additive architecture:** Add abstractions without breaking existing features
3. **Incremental implementation:** Each phase delivers working functionality
4. **Preserve backward compatibility:** Existing projects and tasks continue to work

**Estimated Effort:**
- Phase 1 (Core Abstraction): 2-3 weeks
- Phase 2 (UI + Tools): 2-3 weeks  
- Phase 3 (Additional Runtimes): 1-2 weeks per runtime

This audit provides the foundation for implementing the full provider-agnostic AI execution management system specified in the requirements.

---

**Next Step:** Await approval to proceed with Phase 2 (Core Configuration) implementation, starting with the RuntimeAdapter interface and refactoring existing integrations.
