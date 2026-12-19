# TaskLoom AI Execution System - Implementation Roadmap

## Vision

Transform TaskLoom from a **single-agent orchestrator** into a **provider-agnostic AI execution platform** where Runtime, Provider, Model, and Tools are independently configurable at Global, Project, and Stage levels.

---

## Current State → Target State

### Today
```
Task → resolve_runner() → Codex/Claude/Ollama
                       ↓
                 Hardcoded CLI command
                       ↓
                 Execute in folder
```

**Problems:**
- Runtime and Provider are coupled
- Configuration scattered across files
- No validation before execution
- No reusable execution profiles
- Limited tool management

### Target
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
                             ↓
                    Record metadata
```

**Benefits:**
- Independent Runtime, Provider, Model, Tool configuration
- Pre-execution validation
- Reusable execution profiles
- Unified tool management
- Clear inheritance hierarchy
- Extensible architecture

---

## Implementation Phases

```
Phase 1: Audit ✅ COMPLETE
  │
  ├─ Capability Matrix
  ├─ Architecture Analysis
  ├─ Gap Identification
  └─ Recommendations

Phase 2: Core Configuration [2-3 weeks]
  │
  ├─ RuntimeAdapter Interface
  ├─ RuntimeRegistry
  ├─ ConfigurationResolver
  ├─ GlobalExecutionSettings
  ├─ ExecutionProfile Model
  └─ Refactor existing integrations

Phase 3: Provider & Model [2-3 weeks]
  │
  ├─ Global ProviderRegistry
  ├─ OpenAI-Compatible Provider
  ├─ Ollama Cloud Provider
  ├─ ModelRegistry Service
  ├─ Model discovery/refresh
  └─ Credential management UI

Phase 4: Tool Management [1-2 weeks]
  │
  ├─ ToolRegistry Service
  ├─ ToolProfile Model
  ├─ Stage-specific policies
  ├─ Compatibility validation
  └─ Tool management UI

Phase 5: Frontend UI [2-3 weeks]
  │
  ├─ AI Settings Section
  ├─ Runtime Manager
  ├─ Provider Manager
  ├─ Model Manager
  ├─ Tool Manager
  ├─ Execution Profiles
  └─ Project/Stage overrides

Phase 6: Validation & Integration [1-2 weeks]
  │
  ├─ CompatibilityValidator
  ├─ ExecutionManager
  ├─ Metadata recording
  ├─ Comprehensive tests
  ├─ Performance benchmarks
  └─ Documentation
```

**Total Estimated Time:** 9-13 weeks

---

## Configuration Hierarchy

### Three Levels of Configuration

```
┌─────────────────────────────────────────┐
│         Global Defaults                 │
│  ~/.taskloom/execution-defaults.json    │
│                                         │
│  - Default Runtime: codex               │
│  - Default Provider: ollama-local       │
│  - Default Model: qwen3.5               │
│  - Default Tool Profile: standard       │
└─────────────────────────────────────────┘
                   ▲
                   │ Inherits unless overridden
                   ▼
┌─────────────────────────────────────────┐
│         Project Configuration           │
│  ~/.taskloom/sdlc-projects/{id}.json    │
│                                         │
│  - Runtime: (inherit) or override       │
│  - Provider: ollama-local               │
│  - Model: qwen-coder                    │
│  - Tool Profile: project-tools          │
└─────────────────────────────────────────┘
                   ▲
                   │ Inherits unless overridden
                   ▼
┌─────────────────────────────────────────┐
│         Stage Configuration             │
│  In project config: agents[stage]       │
│                                         │
│  analysis:                              │
│    - Runtime: claude                    │
│    - Provider: anthropic                │
│    - Model: claude-sonnet-4-5           │
│  backend:                               │
│    - Runtime: (inherit from project)    │
│    - Model: qwen-coder-large            │
│  frontend:                              │
│    - Provider: openai                   │
│    - Model: gpt-4o                      │
└─────────────────────────────────────────┘
```

### Resolution Example

For **Backend Stage** in **MyProject**:

```json
{
  "runtime": {
    "value": "codex",
    "source": "global",
    "overridden": false
  },
  "provider": {
    "value": "ollama-local",
    "source": "project",
    "overridden": true
  },
  "model": {
    "value": "qwen-coder-large",
    "source": "stage",
    "overridden": true
  },
  "tool_profile": {
    "value": "project-tools",
    "source": "project",
    "overridden": false
  }
}
```

---

## Runtime Adapter Architecture

### Interface
```python
class RuntimeAdapter(ABC):
    # Identity
    def runtime_id(self) -> str
    def display_name(self) -> str
    
    # Availability
    async def is_available(self) -> bool
    async def get_version(self) -> str
    
    # Configuration
    def validate_config(self, config: dict) -> bool
    def supported_providers(self) -> list[str]
    
    # Execution
    def construct_command(
        self, workdir, prompt, provider, 
        model, tools, config
    ) -> list[str]
    
    async def launch(self, command, workdir) -> Process
    async def stream_output(self, process) -> AsyncIterator[str]
    async def cancel(self, process) -> None
    
    # Result
    def parse_exit_status(self, exit_code, output) -> ExecutionResult
```

### Implementations

```
RuntimeAdapter (Interface)
    │
    ├─ CodexRuntimeAdapter
    │    ├─ Supports: OpenAI providers via Codex App Server
    │    ├─ Command: codex run --prompt "..." --model "..."
    │    └─ Tools: MCP servers via --mcp flag
    │
    ├─ ClaudeRuntimeAdapter
    │    ├─ Supports: Anthropic provider via Claude CLI
    │    ├─ Command: claude code --model "..." --prompt "..."
    │    └─ Tools: MCP servers via --mcp flag
    │
    ├─ OllamaAPIRuntimeAdapter
    │    ├─ Supports: Ollama Local/Cloud providers
    │    ├─ Command: (none; uses HTTP API)
    │    └─ Tools: Limited (via prompt engineering)
    │
    ├─ OpenCodeRuntimeAdapter (future)
    │    ├─ Supports: Multiple providers (TBD)
    │    └─ Command: opencode run ...
    │
    └─ HermesRuntimeAdapter (future)
         ├─ Supports: OpenAI-compatible providers
         └─ Command: hermes ...
```

---

## Provider Registry

### Global Provider Configuration

```json
{
  "providers": [
    {
      "id": "ollama-local",
      "name": "Ollama (Local)",
      "type": "local",
      "base_url": "http://localhost:11434",
      "auth_method": "none",
      "enabled": true,
      "connection_status": "connected"
    },
    {
      "id": "ollama-cloud",
      "name": "Ollama Cloud",
      "type": "cloud",
      "base_url": "https://ollama.cloud/api",
      "auth_method": "api_key",
      "api_key_ref": "keyring:ollama_cloud_key",
      "enabled": false,
      "connection_status": "not_configured"
    },
    {
      "id": "openai",
      "name": "OpenAI",
      "type": "cloud",
      "base_url": "https://api.openai.com/v1",
      "auth_method": "api_key",
      "api_key_ref": "keyring:openai_key",
      "enabled": true,
      "connection_status": "connected"
    },
    {
      "id": "anthropic",
      "name": "Anthropic",
      "type": "cloud",
      "base_url": "https://api.anthropic.com",
      "auth_method": "api_key",
      "api_key_ref": "keyring:anthropic_key",
      "enabled": true,
      "connection_status": "connected"
    },
    {
      "id": "custom-openai-compatible",
      "name": "Custom OpenAI-Compatible",
      "type": "custom",
      "base_url": "https://my-llm-server.com/v1",
      "auth_method": "api_key",
      "api_key_ref": "keyring:custom_llm_key",
      "enabled": false,
      "connection_status": "not_tested"
    }
  ]
}
```

### Provider Discovery

```python
# Ollama
GET http://localhost:11434/api/tags
→ List of installed models

# Codex
codex app-server → model/list
→ Available OpenAI models

# Claude
Hardcoded list (no API)
→ Known Claude model aliases

# OpenAI-Compatible
GET {base_url}/models
→ List of models (if endpoint supports it)
```

---

## Execution Profiles

### Profile Structure

```json
{
  "id": "fast-analysis",
  "name": "Fast Analysis",
  "description": "Lightweight model for quick requirement analysis",
  "runtime": "ollama-api",
  "provider": "ollama-local",
  "model": "qwen3.5:0.8b",
  "tool_profile": "analysis-tools",
  "config": {
    "timeout_seconds": 300,
    "max_retries": 2
  }
}
```

```json
{
  "id": "production-backend",
  "name": "Production Backend Coding",
  "description": "High-quality backend development with full tools",
  "runtime": "codex",
  "provider": "openai",
  "model": "o4-mini",
  "tool_profile": "backend-full",
  "config": {
    "timeout_seconds": 3600,
    "max_retries": 3,
    "reasoning_effort": "high"
  }
}
```

### Profile Assignment

```
Global: fast-analysis (default for all projects)
  │
  └─ Project: MyApp
       │
       ├─ Profile: (inherit global)
       │
       └─ Stages:
            ├─ analysis: (inherit project)
            ├─ backend: Profile: production-backend
            ├─ frontend: Profile: (inherit project)
            ├─ qa: Profile: (inherit project)
            └─ n8n: Profile: (inherit project)
```

---

## Tool Management

### Tool Registry Structure

```json
{
  "tools": [
    {
      "id": "mcp-dws-project",
      "name": "DWS Project MCP",
      "type": "mcp_server",
      "description": "Project-specific documentation and code tools",
      "config": {
        "command": "python -m backend.app.guide_mcp --root ."
      },
      "enabled": true,
      "supported_runtimes": ["codex", "claude"]
    },
    {
      "id": "shell-access",
      "name": "Shell Access",
      "type": "shell",
      "description": "Execute shell commands",
      "enabled": false,
      "supported_runtimes": ["codex", "claude"],
      "risk_level": "high"
    },
    {
      "id": "git-operations",
      "name": "Git Operations",
      "type": "git",
      "description": "Git status, diff, log (read-only)",
      "enabled": true,
      "supported_runtimes": ["codex", "claude", "ollama-api"]
    }
  ],
  "profiles": [
    {
      "id": "analysis-tools",
      "name": "Analysis Tools",
      "tools": ["mcp-dws-project", "git-operations"]
    },
    {
      "id": "backend-full",
      "name": "Backend Development (Full)",
      "tools": ["mcp-dws-project", "git-operations", "shell-access"]
    },
    {
      "id": "qa-tools",
      "name": "QA Testing Tools",
      "tools": ["git-operations"]
    }
  ]
}
```

---

## Compatibility Matrix

### Validation Rules

| Runtime | Supported Providers | Model Requirements | Tool Support |
|---------|---------------------|-------------------|--------------|
| **Codex** | OpenAI (via App Server) | Must be in Codex catalog | MCP, Git, Shell |
| **Claude** | Anthropic (via CLI) | Must be Claude model | MCP, Git, Shell |
| **Ollama API** | Ollama Local, Ollama Cloud | Must be installed/available | Limited (Git only) |
| **OpenCode** | Multiple (TBD) | (TBD) | (TBD) |
| **Hermes** | OpenAI-Compatible | (TBD) | (TBD) |

### Validation Checks

```python
def validate_execution_config(runtime, provider, model, tools):
    checks = {
        "runtime_available": is_runtime_installed(runtime),
        "runtime_version": get_runtime_version(runtime),
        "provider_configured": is_provider_configured(provider),
        "provider_reachable": test_provider_connection(provider),
        "model_available": is_model_available(provider, model),
        "runtime_supports_provider": runtime in supported_providers[provider],
        "model_has_capabilities": check_capabilities(model, required_capabilities),
        "tools_compatible": all(tool.supported_in(runtime) for tool in tools),
        "credentials_available": has_credentials(provider)
    }
    return ValidationResult(checks)
```

**Validation Statuses:**
- ✅ **Compatible:** All checks pass
- ⚠️ **Compatible with Limitations:** Works but with known constraints
- ❌ **Not Compatible:** Configuration invalid
- ❓ **Not Configured:** Missing required configuration

---

## Migration & Backward Compatibility

### Auto-Migration

```python
# Old config
{
  "agent_type": "codex",
  "model_settings": {
    "default_model": "qwen3:4b",
    "stage_assignments": {"backend": "qwen-coder"}
  }
}

# Auto-migrated to
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "qwen3:4b",
    "stage_providers": {
      "backend": {
        "provider": "ollama",
        "model": "qwen-coder",
        "inherit_from_project": false
      }
    }
  }
}
```

### Legacy Support

- Existing tasks with `agent_type=codex` → map to `runtime=codex, provider=openai`
- Existing tasks with `agent_type=claude` → map to `runtime=claude, provider=anthropic`
- Existing tasks with `agent_type=ollama` → map to `runtime=ollama-api, provider=ollama-local`
- Environment variables still respected as fallback

**No breaking changes to running tasks or projects.**

---

## Success Metrics

### Technical Metrics
- [ ] 100% backward compatibility with existing tasks
- [ ] All existing Codex/Claude/Ollama executions work unchanged
- [ ] <100ms configuration resolution time
- [ ] Pre-execution validation reduces runtime failures by >80%
- [ ] All 16 acceptance criteria met

### User Experience Metrics
- [ ] New user can configure AI execution in <5 minutes
- [ ] Switching between providers requires <30 seconds
- [ ] Configuration errors show actionable diagnostics
- [ ] Zero secret leaks in logs/responses

### Maintainability Metrics
- [ ] Adding new Runtime requires <200 lines of adapter code
- [ ] Adding new Provider requires <100 lines of code
- [ ] All Runtime-specific logic isolated in adapters
- [ ] Test coverage >85% for new components

---

## Risk Management

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Breaking Codex integration | 🔴 High | 🟡 Medium | Refactor-not-replace; regression tests |
| Breaking Claude integration | 🔴 High | 🟡 Medium | Parallel implementation; feature flag |
| Config migration failures | 🟡 Medium | 🟢 Low | Auto-migration + validation; fallback |
| Performance regression | 🟡 Medium | 🟢 Low | Benchmark before/after; cache configs |
| Secret exposure | 🔴 High | 🟢 Low | Audit all APIs; never log secrets |
| Complexity overwhelming users | 🟡 Medium | 🟡 Medium | Sensible defaults; Quick Setup wizard |

---

## Decision Log

### Decided
1. **Stage Override Mechanism:** Unify into `AgentConfig` (drop redundant `StageProviderConfig`)
2. **Ollama CLI Runtime:** Skip (API is sufficient)
3. **Configuration Storage:** File-based JSON (not database)
4. **Secret Storage:** Platform keyring (existing `secret_store.py`)

### To Be Decided
1. **OpenCode/Hermes Priority:** Determine based on user demand
2. **Kiro Integration:** Research orchestration API availability
3. **OpenAI-Compatible Providers:** Which specific endpoints to support (Azure, Bedrock, etc.)
4. **Tool Profile Inheritance:** Should profiles support Global → Project → Stage cascade?

---

## Next Steps

### Immediate (Phase 2)
1. Create `RuntimeAdapter` interface
2. Refactor Codex into adapter
3. Refactor Claude into adapter
4. Refactor Ollama into adapter
5. Create `RuntimeRegistry`
6. Implement `ConfigurationResolver`

### Short-term (Phases 3-4)
1. Expand Provider Registry
2. Implement Model Registry
3. Add Tool Registry
4. Build Compatibility Validator

### Medium-term (Phases 5-6)
1. Build AI Settings UI
2. Integrate Execution Manager
3. Add monitoring and metadata
4. Comprehensive testing
5. Documentation

---

**Status:** 📋 Roadmap defined. Awaiting Phase 2 implementation approval.

**Timeline:** 9-13 weeks for complete implementation

**Deliverable:** Provider-agnostic AI execution platform with independent Runtime, Provider, Model, and Tool configuration at Global, Project, and Stage levels.
