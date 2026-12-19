# TaskLoom Provider-Agnostic AI Execution System - Project Overview

## Project Status: Phase 1 Complete ✓

**Audit Document:** [`analysis/docs/ai-execution-audit.md`](../analysis/docs/ai-execution-audit.md)

---

## What Was Requested

Implement a **unified, extensible AI Execution Management System** that allows users to independently configure:

1. **Agent Runtime / Harness** – Which application executes the Agent (Codex, Claude Code, OpenCode, Hermes, Ollama CLI)
2. **Model Provider** – Where the AI model is hosted (Ollama Local, Ollama Cloud, OpenAI, Anthropic, OpenAI-Compatible)
3. **Model** – Which specific AI model is used (Qwen, GPT, Claude, etc.)
4. **Tools** – Which tools are available (MCP Servers, Shell, Git, Browser, etc.)

**Configuration must be available at three levels:**
- **Global Defaults** (for all projects)
- **Project Overrides** (for specific projects)
- **Stage Overrides** (for individual SDLC stages: analysis, backend, frontend, QA, n8n)

**Key Requirement:** TaskLoom must become an **orchestration platform**, not a wrapper around any specific CLI.

---

## What Was Found (Audit Summary)

### ✓ Existing Strengths

TaskLoom already has:
- **Working integrations:** Codex CLI, Claude CLI, Ollama API
- **Provider abstraction:** `ProviderInterface` with `OllamaProvider`, `CodexProvider`, `ClaudeProvider`
- **Model discovery:** Ollama (API), Codex (App Server), Claude (known list)
- **Configuration layers:** Project-level `ProjectAISettings`, Stage-level `StageProviderConfig`
- **MCP tool integration:** Per-task MCP server configuration
- **Secret management:** Platform keyring via `secret_store.py`
- **Execution monitoring:** Logs, streaming output, task metadata

### ⚠️ Identified Gaps

1. **No Runtime Abstraction**
   - Runtime selection is implicit in `resolve_runner()`
   - CLI command construction scattered across `sdlc_runner.py`
   - No adapter interface for different Runtime implementations
   - `StageRunner` and `AgentType` overlap without clear separation

2. **Provider/Runtime Coupling**
   - Codex CLI and Claude CLI are treated as both Runtime AND Provider
   - No distinction between "execution harness" and "model source"
   - Cannot configure Codex Runtime with Ollama Provider (or vice versa)

3. **Incomplete Configuration Hierarchy**
   - **Global defaults:** Only via environment variables; no persistent storage or UI
   - **Project overrides:** Exist but only for model/provider, not Runtime or Tools
   - **Stage overrides:** Two conflicting mechanisms (`StageProviderConfig` and `AgentConfig.provider_override`)
   - **Configuration resolver:** Partial implementation; no origin tracking

4. **No Execution Profiles**
   - Project profiles exist for Git/test settings
   - No reusable execution configurations (Runtime + Provider + Model + Tools)

5. **No Compatibility Validation**
   - Runtime availability checked at execution time, not configuration time
   - No validation of Runtime/Provider/Model combinations
   - No capability matching (e.g., does model support tool calling?)

6. **Partial Tool Management**
   - MCP integration works but is per-task, not per-stage or per-project
   - No unified Tool Registry
   - No tool compatibility validation with Runtime

7. **Frontend Incomplete**
   - Model settings UI exists
   - No unified AI Settings section for Runtimes, Providers, Tools, Profiles

---

## Proposed Architecture

### Core Abstractions

```
┌─────────────────────────────────────────────────────────────┐
│                     TaskLoom SDLC Orchestrator              │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
              ┌───────────────────────────────┐
              │  Configuration Resolver       │
              │  (Global → Project → Stage)   │
              └───────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
       ┌──────────┐    ┌──────────┐   ┌──────────┐
       │ Runtime  │    │ Provider │   │   Tool   │
       │ Registry │    │ Registry │   │ Registry │
       └──────────┘    └──────────┘   └──────────┘
              │               │               │
       ┌──────▼─────┐  ┌──────▼─────┐ ┌──────▼─────┐
       │ Codex      │  │ Ollama     │ │ MCP        │
       │ Claude     │  │ OpenAI     │ │ Shell      │
       │ OpenCode   │  │ Anthropic  │ │ Git        │
       │ Hermes     │  │ Compatible │ │ Browser    │
       │ Ollama CLI │  │ Ollama Cld │ │ Custom     │
       └────────────┘  └────────────┘ └────────────┘
              │               │               │
              └───────────────┼───────────────┘
                              ▼
                  ┌───────────────────────┐
                  │ Compatibility         │
                  │ Validator             │
                  └───────────────────────┘
                              │
                              ▼
                  ┌───────────────────────┐
                  │ Execution Manager     │
                  └───────────────────────┘
                              │
                              ▼
                  ┌───────────────────────┐
                  │ Stage Execution       │
                  │ (via Runtime Adapter) │
                  └───────────────────────┘
```

### Key Components

1. **RuntimeAdapter Interface**
   - `is_available()`, `get_version()`, `validate_config()`
   - `supported_providers()`, `construct_command()`
   - `launch()`, `stream_output()`, `cancel()`
   
2. **Provider Registry**
   - Global and project-level provider configuration
   - Provider type (Local, Cloud, CLI)
   - Base URL, authentication, connection status
   - Model discovery and validation

3. **Model Registry**
   - Unified catalog across all providers
   - Automatic discovery + manual registration
   - Capability tracking (tool calling, vision, reasoning)
   - Availability testing

4. **Tool Registry**
   - Tool types: MCP, Internal, Shell, Git, Browser, API
   - Tool Profiles (reusable tool sets)
   - Stage-specific access policies
   - Runtime compatibility validation

5. **Configuration Resolver**
   - Three-level inheritance: Global → Project → Stage
   - Origin tracking for each resolved value
   - Reset to inherited value operation
   - Effective configuration calculation

6. **Execution Profiles**
   - Reusable configurations (Runtime + Provider + Model + Tools)
   - Assign to global, project, or stage level
   - Profile CRUD operations

7. **Compatibility Validator**
   - Pre-execution validation
   - Runtime/Provider/Model combination checks
   - Capability matching
   - Credential availability
   - Diagnostic messages

8. **Execution Manager**
   - Centralized entry point for all stages
   - Uses Configuration Resolver
   - Selects appropriate Runtime Adapter
   - Records execution metadata (runtime, provider, model, tokens, cost)

---

## Implementation Strategy

### Phase 1: Audit and Architecture ✓ COMPLETE

- [x] Inspect existing code
- [x] Produce capability matrix
- [x] Identify reusable components
- [x] Document gaps
- [x] Propose final architecture

**Deliverable:** `analysis/docs/ai-execution-audit.md`

---

### Phase 2: Core Configuration (NEXT)

**Estimated Effort:** 2-3 weeks

**Tasks:**
1. Create `RuntimeAdapter` interface
2. Refactor Codex integration into `CodexRuntimeAdapter`
3. Refactor Claude integration into `ClaudeRuntimeAdapter`
4. Refactor Ollama into `OllamaAPIRuntimeAdapter`
5. Create `RuntimeRegistry` service
6. Expand `ProviderRegistry` to global configuration
7. Implement `ConfigurationResolver` service
8. Add `GlobalExecutionSettings` model and storage
9. Unify stage override mechanisms (choose `AgentConfig` OR `StageProviderConfig`)
10. Implement `ExecutionProfile` model and CRUD APIs

**Deliverables:**
- `backend/app/runtime_adapter.py` (interface + adapters)
- `backend/app/runtime_registry.py`
- `backend/app/config_resolver.py`
- `backend/app/execution_profiles.py`
- API endpoints: `/api/execution/runtimes`, `/api/execution/defaults`
- Tests: `tests/test_runtime_adapter.py`, `tests/test_config_resolver.py`

---

### Phase 3: Provider and Model Management

**Estimated Effort:** 2-3 weeks

**Tasks:**
1. Create global `ProviderRegistry` (not just project-level)
2. Add `OpenAICompatibleProvider`
3. Add `OllamaCloudProvider`
4. Implement `ModelRegistry` service
5. Add model refresh endpoint
6. Implement model availability testing
7. Complete `execute_agent()` for CLI providers (or mark as unsupported)
8. Add provider credential management UI
9. Add provider connection testing

**Deliverables:**
- `backend/app/model_registry.py`
- API endpoints: `/api/execution/providers`, `/api/execution/models`
- Tests: `tests/test_provider_registry.py`, `tests/test_model_registry.py`

---

### Phase 4: Tool Management

**Estimated Effort:** 1-2 weeks

**Tasks:**
1. Create `ToolRegistry` service
2. Implement `ToolProfile` model
3. Add stage-specific tool policies
4. Integrate MCP server management
5. Add tool compatibility validation
6. Create tool management UI

**Deliverables:**
- `backend/app/tool_registry.py`
- `backend/app/tool_profiles.py`
- API endpoints: `/api/execution/tools`, `/api/execution/tool-profiles`
- Tests: `tests/test_tool_registry.py`

---

### Phase 5: Frontend UI

**Estimated Effort:** 2-3 weeks

**Tasks:**
1. Create unified AI Settings section
2. Runtime Management UI (list, test, configure)
3. Provider Management UI (add, edit, test, discover)
4. Model Management UI (catalog, capabilities, test)
5. Tool Management UI (MCP, profiles)
6. Execution Profile Management UI
7. Global Defaults UI
8. Project/Stage override UI with inheritance visualization

**Deliverables:**
- `frontend/src/components/AISettings/` (new directory)
  - `RuntimeManager.tsx`
  - `ProviderManager.tsx`
  - `ModelManager.tsx`
  - `ToolManager.tsx`
  - `ExecutionProfiles.tsx`
  - `GlobalDefaults.tsx`
- Updated project/stage configuration screens

---

### Phase 6: Validation and Integration

**Estimated Effort:** 1-2 weeks

**Tasks:**
1. Implement `CompatibilityValidator` service
2. Integrate `ExecutionManager` with all SDLC stages
3. Add execution metadata recording
4. Implement monitoring and audit logging
5. Run comprehensive regression tests
6. Run integration tests (global, project, stage configs)
7. Performance benchmarking
8. Documentation updates

**Deliverables:**
- `backend/app/compatibility_validator.py`
- `backend/app/execution_manager.py`
- Comprehensive test suite
- Performance report
- Updated documentation

---

## Acceptance Criteria

The implementation is complete when:

1. ✓ User can configure Global Default Runtime, Provider, Model
2. ✓ Project can override Global Default
3. ✓ Individual Stage can override any inherited setting
4. ✓ Different Stages in same Task use different Runtimes
5. ✓ Different Stages use different Providers and Models
6. ✓ Tools configured independently of Runtime/Model
7. ✓ Users can create and reuse Execution Profiles
8. ✓ Unsupported configurations detected before execution
9. ✓ Existing Codex/Claude functionality remains operational
10. ✓ Ollama Local/Cloud integrations work
11. ✓ Runtime-specific logic isolated in adapters
12. ✓ New Runtimes/Providers added without rewriting SDLC
13. ✓ Frontend exposes all configuration capabilities
14. ✓ Secrets remain protected
15. ✓ Execution metadata records actual Runtime/Provider/Model
16. ✓ All critical tests pass

---

## Next Steps

**Immediate Actions:**
1. Review audit document: `analysis/docs/ai-execution-audit.md`
2. Approve architecture and phase plan
3. Confirm Phase 2 priorities and task breakdown
4. Begin implementation of `RuntimeAdapter` interface

**Decision Points:**
1. **Stage Override Mechanism:** Keep `AgentConfig.provider_override` OR `StageProviderConfig`? (Recommendation: Unify into `AgentConfig`)
2. **Ollama CLI Runtime:** Implement or skip? (Recommendation: Skip; API is sufficient)
3. **OpenCode/Hermes:** Verify CLI existence before implementation
4. **Kiro Integration:** Research if Kiro provides orchestration API

**Questions for Stakeholders:**
1. Should existing tasks with `agent_type=codex` auto-migrate to new config model?
2. What is the priority order for additional Runtime adapters (OpenCode, Hermes, Ollama CLI)?
3. Are there specific OpenAI-Compatible endpoints to support (e.g., Azure OpenAI, AWS Bedrock)?
4. Should Tool Profiles support inheritance (Global → Project → Stage)?

---

## Risk Mitigation

| Risk | Mitigation Strategy |
|------|---------------------|
| Breaking existing integrations | Refactor-not-replace; keep legacy code paths; comprehensive regression tests |
| Configuration migration failures | Auto-migration with validation; fallback to defaults; migration log |
| Performance degradation | Benchmark before/after; optimize resolvers; cache resolved configs |
| Complexity overwhelming users | Sensible defaults; "Quick Setup" wizard; "Reset to defaults" buttons |
| Secret exposure | Audit all API responses; never log secrets; secure keyring integration |

---

## Resources

**Key Documents:**
- [AI Execution Audit](../analysis/docs/ai-execution-audit.md) - Full audit with capability matrix
- [Multi-Model AI Guide](../analysis/docs/specifications/multi-model-ai-guide.md) - Current multi-provider implementation
- [SDLC Platform Guide](../analysis/docs/sdlc-platform-guide.md) - Overall SDLC architecture
- [System Architecture](../analysis/docs/architecture/architecture.md) - Complete system design

**Key Files:**
- `backend/app/models.py` - Data models
- `backend/app/providers.py` - Current provider abstraction
- `backend/app/sdlc_runner.py` - Current stage execution logic
- `backend/app/services.py` - Agent runners and discovery services
- `backend/app/secret_store.py` - Credential management

**APIs:**
- Current: `/api/ollama/*`, `/api/agents/*`, `/api/sdlc/*`
- Proposed: `/api/execution/*` (new unified API namespace)

---

## Contact

**Project:** TaskLoom AI Execution Management System  
**Phase:** 1 Complete (Audit), Awaiting Phase 2 Approval  
**Documentation:** See `analysis/docs/ai-execution-audit.md`

---

**Status:** ✅ **Phase 1 audit complete. Ready to proceed with Phase 2 implementation upon approval.**
