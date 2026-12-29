# Runtime Adapter Architecture

**Status:** ✅ Implemented (Phase 2)  
**Version:** 1.0  
**Last Updated:** 2024

---

## Overview

The Runtime Adapter layer provides a clean abstraction for AI execution environments (Codex CLI, Claude Code CLI, Ollama API, etc.). It isolates runtime-specific logic from SDLC orchestration, enabling a pluggable, multi-runtime architecture.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        SDLC Orchestration Layer                      │
│                     (sdlc_runner.py, services.py)                    │
│                                                                       │
│  • Workflow management                                               │
│  • Stage execution                                                   │
│  • Provider & Model selection                                        │
│  • Configuration resolution                                          │
└─────────────────────────────────┬───────────────────────────────────┘
                                  │
                                  │ Uses
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Runtime Registry                             │
│                    (runtime_registry.py)                             │
│                                                                       │
│  • Runtime discovery:  get(id), list_all(), get_first_available()  │
│  • Provider mapping:   find_runtimes_for_provider()                 │
│  • Auto-selection:     auto_select_runtime(provider, prefer)        │
│  • Validation:         validate_runtime(id)                         │
└─────────────────────────────────┬───────────────────────────────────┘
                                  │
                                  │ Manages
                                  ▼
        ┌─────────────────────────────────────────────────────┐
        │          RuntimeAdapter Interface                    │
        │          (runtime_adapter.py)                        │
        │                                                       │
        │  Abstract methods:                                   │
        │  • runtime_id() → str                                │
        │  • display_name() → str                              │
        │  • get_info() → RuntimeInfo                          │
        │  • is_available() → bool                             │
        │  • validate_config(config) → (bool, str)             │
        │  • execute(config, callback) → ExecutionResult       │
        │  • supported_providers() → list[str]                 │
        └─────────────────────┬───────────────────────────────┘
                              │
                              │ Implemented by
                              ▼
        ┌─────────────────────────────────────────────────────┐
        │                                                       │
        │  ┌───────────────┐  ┌────────────────┐  ┌────────┐ │
        │  │ Codex Runtime │  │ Claude Runtime │  │ Ollama │ │
        │  │    Adapter    │  │    Adapter     │  │Runtime │ │
        │  │               │  │                │  │Adapter │ │
        │  └───────┬───────┘  └───────┬────────┘  └───┬────┘ │
        │          │                  │                │       │
        │          ▼                  ▼                ▼       │
        │  ┌───────────────┐  ┌────────────────┐  ┌────────┐ │
        │  │  Codex CLI    │  │ Claude CLI     │  │ Ollama │ │
        │  │  (OpenAI)     │  │ (Anthropic)    │  │  API   │ │
        │  │               │  │                │  │ (Local)│ │
        │  └───────────────┘  └────────────────┘  └────────┘ │
        │                                                       │
        └───────────────────────────────────────────────────────┘
                              Concrete Implementations
```

---

## Component Descriptions

### 1. SDLC Orchestration Layer
**Responsibility:** High-level workflow and business logic

- Manages SDLC stages (analysis, backend, frontend, QA, etc.)
- Decides which provider and model to use
- Resolves configuration hierarchy (task → stage → project → global)
- Handles stage transitions and human interventions

**Key principle:** Knows nothing about specific runtimes

### 2. Runtime Registry
**Responsibility:** Runtime discovery and selection

- Maintains registry of all available runtimes
- Maps providers to compatible runtimes
- Auto-selects best runtime based on availability and preferences
- Validates runtime configuration

**Example usage:**
```python
# Get specific runtime
adapter = runtime_registry.get("codex")

# Auto-select for provider
adapter = await runtime_registry.auto_select_runtime("anthropic")

# Find all runtimes for provider
runtimes = runtime_registry.find_runtimes_for_provider("ollama")
```

### 3. RuntimeAdapter Interface
**Responsibility:** Contract for all runtime implementations

**Key abstractions:**
- `RuntimeInfo` - Status, version, capabilities
- `ExecutionConfig` - Standardized execution parameters
- `ExecutionResult` - Standardized execution output

**Core methods:**
- **Identity:** `runtime_id()`, `display_name()`
- **Availability:** `get_info()`, `is_available()`
- **Configuration:** `validate_config()`, `supported_providers()`
- **Execution:** `execute(config, callback)`

### 4. Concrete Implementations

#### Codex Runtime Adapter
- **Provider:** OpenAI
- **Type:** CLI (subprocess)
- **Features:** MCP, session continuation, sandbox mode
- **Status:** ✅ Complete

#### Claude Runtime Adapter
- **Provider:** Anthropic
- **Type:** CLI (subprocess)
- **Features:** MCP, accept edits mode, session continuation
- **Status:** ✅ Complete (session format pending investigation)

#### Ollama Runtime Adapter
- **Provider:** Ollama (local)
- **Type:** HTTP API
- **Features:** Model management, streaming, local execution
- **Status:** ✅ Complete
- **Note:** Returns text only (requires coding agent wrapper)

### Runtime status semantics

- `get_info()` never reports `available` for a runtime that cannot be reached.
  `OllamaRuntimeAdapter` probes `/api/version` with a short timeout and returns
  `RuntimeStatus.error` with the connection message when Ollama does not answer;
  `get_version()` raises that error instead of returning `unknown`.
- `CodexRuntimeAdapter` reports `available` as soon as the CLI is installed and its
  version is probed. Codex App Server account information is optional and is not
  read while computing the runtime status, so a slow or failing app-server neither
  turns `available` into `not_configured` nor delays the response.
- `RuntimeRegistry.get_all_info()` (used by `GET /api/execution/runtimes`) probes
  all adapters concurrently with a per-adapter timeout and caches the result for
  five seconds. The response schema is unchanged.
- The runtime status panel and runtime selector share
  `frontend/src/runtime_status_map.js` for status labels, icons, and tones, so
  `error`, `not_configured`, `version_incompatible`, and `unavailable` render
  distinctly and backend `error` messages are shown. Placeholder `unknown`
  versions are omitted from the UI.

---

## Data Flow

### Execution Flow
```
1. SDLC Orchestrator decides: provider = "anthropic", model = "claude-3-5-sonnet"

2. Query Registry:
   adapter = runtime_registry.auto_select_runtime("anthropic")
   → Returns: ClaudeRuntimeAdapter

3. Build Configuration:
   config = ExecutionConfig(
       workdir=Path("/path/to/project"),
       prompt="Fix the login bug",
       provider="anthropic",
       model="claude-3-5-sonnet",
       tools=["Bash(pytest:*)", "Bash(git diff:*)"],
       timeout_seconds=1800
   )

4. Validate:
   valid, error = adapter.validate_config(config)
   if not valid: raise RuntimeError(error)

5. Execute:
   result = await adapter.execute(
       config,
       output_callback=lambda text: update_ui(text)
   )

6. Process Result:
   if result.success:
       # Stage completed
   else:
       # Handle error: result.error_message
```

### Configuration Hierarchy
```
Task Override
    ↓ (if not set)
Stage Override (AgentConfig.provider_override)
    ↓ (if not set)
Project Stage Settings (ai_settings.stage_providers[stage])
    ↓ (if not set)
Project Defaults (ai_settings.default_provider, default_model)
    ↓ (if not set)
Global Defaults (environment variables, hardcoded fallbacks)
```

---

## Extension Points

### Adding a New Runtime

**Example: Adding OpenCode Runtime**

1. **Create adapter:**
```python
# backend/app/opencode_runtime_adapter.py
class OpenCodeRuntimeAdapter(RuntimeAdapter):
    def runtime_id(self) -> str:
        return "opencode"
    
    def display_name(self) -> str:
        return "OpenCode CLI"
    
    def supported_providers(self) -> list[str]:
        return ["openai", "anthropic", "google"]
    
    async def execute(self, config, callback):
        # Implementation
        ...
```

2. **Register in registry:**
```python
# backend/app/runtime_registry.py
from .opencode_runtime_adapter import OpenCodeRuntimeAdapter

class RuntimeRegistry:
    def _initialize_default_runtimes(self):
        self.register(CodexRuntimeAdapter())
        self.register(ClaudeRuntimeAdapter())
        self.register(OllamaRuntimeAdapter())
        self.register(OpenCodeRuntimeAdapter())  # ← Add here
```

3. **Done!** No changes needed in orchestration code.

### Adding a New Provider

If a provider is supported by existing runtimes, no code changes needed. Just configure it:

```python
# In project settings
ai_settings.default_provider = "new_provider"
ai_settings.default_model = "new_model"
```

The registry will automatically find compatible runtimes via `find_runtimes_for_provider()`.

---

## Design Principles

### 1. Separation of Concerns
- **Orchestration** decides WHAT to run
- **Registry** decides WHICH runtime to use
- **Adapter** decides HOW to run it

### 2. Open/Closed Principle
- Open for extension (new runtimes)
- Closed for modification (orchestration unchanged)

### 3. Dependency Inversion
- High-level code depends on `RuntimeAdapter` interface
- Low-level adapters implement the interface
- No direct dependencies on concrete adapters

### 4. Single Responsibility
- Each adapter handles ONE runtime
- Registry handles discovery/selection
- Orchestrator handles workflow

### 5. Interface Segregation
- Minimal interface (only essential methods)
- Optional features via capability flags
- Runtime-specific options via dict

---

## Benefits

### For Developers
✅ Easy to add new runtimes (1 file, no orchestration changes)  
✅ Each runtime testable in isolation  
✅ Clear separation of concerns  
✅ Type-safe with dataclasses and type hints  

### For Users
✅ Automatic runtime detection and selection  
✅ Clear error messages when runtime unavailable  
✅ Support for multiple runtimes simultaneously  
✅ Runtime-specific features exposed consistently  

### For the Project
✅ Modular architecture (can remove/replace runtimes)  
✅ No vendor lock-in  
✅ Future-proof (easy to add new AI providers)  
✅ Maintainable (runtime logic isolated)  

---

## Testing Strategy

### Unit Tests (per adapter)
- Runtime detection
- Version parsing
- Command construction
- Error handling
- Config validation

### Integration Tests (per adapter)
- Actual runtime execution (if available)
- Streaming callback
- Timeout handling
- Result parsing

### Registry Tests
- Registration
- Discovery
- Auto-selection
- Provider mapping
- Validation

### End-to-End Tests
- Full SDLC stage execution via adapter
- Configuration resolution
- Multi-runtime project

---

## Performance Considerations

### Overhead
- **Registry lookup:** O(1) hash table lookup - negligible
- **Adapter abstraction:** Single function call - negligible
- **Configuration validation:** Fast (path check, string validation)
- **Overall overhead:** < 1ms per execution

### Optimization Opportunities
1. **Cache runtime info** - Avoid repeated availability checks
2. **Lazy initialization** - Only load adapters when needed
3. **Connection pooling** - For HTTP-based runtimes (Ollama)
4. **Parallel validation** - Check all runtimes concurrently

---

## Security Considerations

### Input Validation
- All paths validated (no directory traversal)
- Session IDs sanitized (no injection)
- Commands constructed safely (no shell injection)

### Isolation
- Each runtime isolated in its adapter
- Workdir validation enforced
- Timeout prevents runaway processes

### Secrets
- No secrets logged or exposed
- API keys handled by runtimes themselves
- Session IDs treated as sensitive

---

## Future Enhancements

### Short-term
1. Add more runtimes (OpenCode, Hermes, etc.)
2. Add caching for runtime info
3. Add metrics collection
4. Add circuit breaker for failures

### Medium-term
1. Add runtime health monitoring
2. Add automatic failover (primary → backup runtime)
3. Add runtime-specific UI components
4. Add runtime comparison benchmarks

### Long-term
1. Support for custom runtimes (user plugins)
2. Support for remote runtimes (API-only)
3. Support for runtime clustering
4. Support for cost optimization (cheapest available runtime)

---

## Related Documents

- **Implementation:** `PHASE-2-RUNTIME-ADAPTER-COMPLETE.md`
- **Progress:** `PHASE-2-PROGRESS.md`
- **Roadmap:** `analysis/docs/implementation-roadmap.md`
- **Testing:** `backend/docs/testing-guide.md`

---

**Document Version:** 1.0  
**Author:** TaskLoom Development Team  
**Last Review:** 2024
