# TaskLoom AI Execution System - Quick Reference

**Status:** Phase 1 Complete ✅ | Awaiting Phase 2 Approval  
**Project Duration:** 9-13 weeks (6 phases)

---

## 🎯 Goal

Transform TaskLoom into a **provider-agnostic AI execution platform** where **Runtime**, **Provider**, **Model**, and **Tools** are **independently configurable** at **Global**, **Project**, and **Stage** levels.

---

## 📂 Key Documents

| Document | Description | Location |
|----------|-------------|----------|
| **Comprehensive Audit** | Complete capability matrix and architecture analysis | [`analysis/docs/ai-execution-audit.md`](../analysis/docs/ai-execution-audit.md) |
| **Implementation Roadmap** | Visual architecture and phase-by-phase plan | [`analysis/docs/implementation-roadmap.md`](../analysis/docs/implementation-roadmap.md) |
| **Architecture Diagrams** | Visual guide to current and target architecture | [`analysis/docs/architecture-diagram.md`](../analysis/docs/architecture-diagram.md) |
| **Project Overview** | Executive summary and next steps | [`AI-EXECUTION-SYSTEM-OVERVIEW.md`](AI-EXECUTION-SYSTEM-OVERVIEW.md) |
| **Phase 1 Summary** | Audit completion summary | [Current documentation](../README.md) |
| **Implementation Checklist** | Detailed task breakdown with checkboxes | [`IMPLEMENTATION-CHECKLIST.md`](IMPLEMENTATION-CHECKLIST.md) |
| **This Quick Reference** | One-page summary | [`QUICK-REFERENCE.md`](QUICK-REFERENCE.md) |

---

## 🏗️ The 4 Core Abstractions

```
1. RUNTIME (Execution Harness)
   Who runs the agent?
   • Codex CLI
   • Claude CLI
   • Ollama API
   • OpenCode
   • Hermes

2. PROVIDER (Model Source)
   Where is the model?
   • Ollama Local
   • Ollama Cloud
   • OpenAI
   • Anthropic
   • OpenAI-Compatible

3. MODEL (Specific AI Model)
   Which model?
   • Qwen 3.5
   • GPT-4o
   • Claude Sonnet 4.5
   • (any model)

4. TOOLS (Available Capabilities)
   What can it use?
   • MCP Servers
   • Shell
   • Git
   • Browser
   • Custom
```

**Key Principle:** These 4 concepts must be **independently configurable** and **not coupled**.

---

## 📊 Configuration Hierarchy

```
GLOBAL DEFAULTS
  ↓ (inherits unless overridden)
PROJECT OVERRIDES
  ↓ (inherits unless overridden)
STAGE OVERRIDES
```

**Example:**
```
Global:    Runtime=codex, Provider=ollama-local, Model=qwen3.5
Project:   (inherit Runtime), (inherit Provider), Model=qwen-coder
Stage:     Runtime=claude, Provider=anthropic, Model=claude-sonnet-4-5
```

**Result:** Stage gets `claude + anthropic + claude-sonnet-4-5`

---

## 🔧 New Components

| Component | Purpose |
|-----------|---------|
| **RuntimeAdapter** | Interface for Runtime-specific logic (CLI commands, process management) |
| **RuntimeRegistry** | Manages available Runtimes |
| **ProviderRegistry** | Global Provider configuration |
| **ModelRegistry** | Unified model catalog across providers |
| **ToolRegistry** | Manages tools and tool profiles |
| **ConfigurationResolver** | Resolves effective config (Global → Project → Stage) with origin tracking |
| **ExecutionProfile** | Reusable Runtime+Provider+Model+Tools combinations |
| **CompatibilityValidator** | Pre-execution validation of Runtime+Provider+Model+Tools |
| **ExecutionManager** | Centralized execution entry point |

---

## 📅 Implementation Phases

| Phase | Duration | Focus | Key Deliverables |
|-------|----------|-------|------------------|
| **Phase 1** ✅ | Done | Audit & Architecture | Audit document, roadmap, architecture diagrams |
| **Phase 2** ⏳ | 2-3 weeks | Core Configuration | RuntimeAdapter, RuntimeRegistry, ConfigurationResolver, ExecutionProfile |
| **Phase 3** ⏸️ | 2-3 weeks | Provider & Model | Global ProviderRegistry, ModelRegistry, OpenAI-Compatible, Ollama Cloud |
| **Phase 4** ⏸️ | 1-2 weeks | Tool Management | ToolRegistry, ToolProfile, stage-specific policies |
| **Phase 5** ⏸️ | 2-3 weeks | Frontend UI | Unified AI Settings (Runtimes, Providers, Models, Tools, Profiles, Defaults) |
| **Phase 6** ⏸️ | 1-2 weeks | Validation & Integration | CompatibilityValidator, ExecutionManager, monitoring, comprehensive tests |

**Total:** 9-13 weeks

---

## ✅ 16 Acceptance Criteria

1. ✓ User can configure Global Default Runtime, Provider, Model
2. ✓ Project can override Global Default
3. ✓ Individual Stage can override inherited settings
4. ✓ Different Stages use different Runtimes
5. ✓ Different Stages use different Providers/Models
6. ✓ Tools configured independently
7. ✓ Execution Profiles can be created and reused
8. ✓ Invalid configurations detected before execution
9. ✓ Existing Codex/Claude remain operational
10. ✓ Ollama Local/Cloud integrations work
11. ✓ Runtime logic isolated in adapters
12. ✓ New Runtimes/Providers added without rewriting SDLC
13. ✓ Frontend exposes all configuration
14. ✓ Secrets remain protected
15. ✓ Execution metadata records actual Runtime/Provider/Model
16. ✓ All tests pass

---

## 🔍 Current State vs. Target State

### Current (Implicit & Coupled)
```
Task → resolve_runner() → Codex/Claude/Ollama
           ↓
     Hardcoded CLI command
           ↓
       Execute

PROBLEMS:
❌ Runtime & Provider coupled
❌ No pre-execution validation
❌ Configuration scattered
```

### Target (Explicit & Independent)
```
Task → ConfigurationResolver → EffectiveConfig
           ↓
   CompatibilityValidator → Valid?
           ↓
     ExecutionManager → Select RuntimeAdapter
           ↓
   RuntimeAdapter.launch(provider, model, tools)
           ↓
       Stream results

BENEFITS:
✓ Independent Runtime/Provider/Model/Tools
✓ Pre-execution validation
✓ Clear inheritance
✓ Reusable profiles
✓ Extensible
```

---

## 🚀 Phase 2 Tasks (Next)

**When approved, start with:**

1. Create `RuntimeAdapter` interface
2. Refactor Codex into `CodexRuntimeAdapter`
3. Refactor Claude into `ClaudeRuntimeAdapter`
4. Refactor Ollama into `OllamaAPIRuntimeAdapter`
5. Create `RuntimeRegistry`
6. Implement `ConfigurationResolver`
7. Add `GlobalExecutionSettings`
8. Create `ExecutionProfile` model
9. Unify stage override mechanisms
10. Integration tests

**Deliverables:**
- `backend/app/runtime_adapter.py`
- `backend/app/runtime_registry.py`
- `backend/app/config_resolver.py`
- `backend/app/execution_profiles.py`
- API endpoints: `/api/execution/runtimes`, `/api/execution/defaults`, `/api/execution/profiles`
- Tests and migration script

---

## 📞 Questions for Decision

1. **Stage Override Mechanism:** Keep `AgentConfig.provider_override` OR `StageProviderConfig`?  
   **Recommendation:** Unify into `AgentConfig`

2. **Ollama CLI Runtime:** Implement or skip?  
   **Recommendation:** Skip (API is sufficient)

3. **Additional Runtimes Priority:** OpenCode, Hermes, Ollama CLI?  
   **Recommendation:** OpenCode > Hermes > Skip Ollama CLI

4. **OpenAI-Compatible Endpoints:** Azure OpenAI, AWS Bedrock, others?  
   **Recommendation:** Generic implementation; test with Azure

5. **Tool Profile Inheritance:** Global → Project → Stage?  
   **Recommendation:** Yes

---

## 📊 Risk Assessment

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Breaking existing integrations | 🔴 High | 🟡 Medium | Refactor-not-replace; regression tests |
| Config migration failures | 🟡 Medium | 🟢 Low | Auto-migration + validation; fallback |
| Performance regression | 🟡 Medium | 🟢 Low | Benchmark; cache configs |
| Secret exposure | 🔴 High | 🟢 Low | Audit APIs; never log secrets |
| Overwhelming complexity | 🟡 Medium | 🟡 Medium | Sensible defaults; Quick Setup wizard |

---

## 🎯 Success Metrics

### Technical
- 100% backward compatibility
- <100ms config resolution time
- >80% reduction in runtime failures via pre-validation
- >85% test coverage

### User Experience
- New user configures AI in <5 minutes
- Switching providers in <30 seconds
- Clear diagnostic messages on errors
- Zero secret leaks

---

## 🔗 Key Files

**Backend:**
- `backend/app/models.py` - Data models
- `backend/app/providers.py` - Current provider abstraction
- `backend/app/sdlc_runner.py` - Current stage execution
- `backend/app/services.py` - Agent runners and discovery
- `backend/app/secret_store.py` - Credential management

**Frontend:**
- `frontend/src/` - (Structure TBD in Phase 5)

**Configuration:**
- `~/.taskloom/execution-defaults.json` - Global defaults (new)
- `~/.taskloom/providers.json` - Global providers (new)
- `~/.taskloom/execution-profiles.json` - Execution profiles (new)
- `~/.taskloom/tools.json` - Tool registry (new)
- `~/.taskloom/sdlc-projects/{id}.json` - Project configs (existing)

---

## 📈 Progress

**Phase 1:** ✅ Complete (100%)  
**Overall:** 🟨 16.67% (1/6 phases)

**Next Milestone:** Phase 2 approval and kickoff

---

## 🏁 Definition of Done

Implementation is complete when:
- All 16 acceptance criteria met
- All 6 phases delivered
- Comprehensive tests pass
- Documentation updated
- Zero backward compatibility breaks
- Performance benchmarks acceptable

---

**Last Updated:** 2024  
**Status:** ✅ Phase 1 Complete | ⏳ Awaiting Phase 2 Approval

**To Begin Phase 2:**
1. Review audit and roadmap
2. Approve architecture
3. Confirm priorities and decisions
4. Assign team
5. Set start date
