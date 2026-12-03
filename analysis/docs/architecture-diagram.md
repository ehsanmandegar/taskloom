# TaskLoom AI Execution Architecture - Visual Guide

## Current Architecture (Before Implementation)

```
┌─────────────────────────────────────────────────────────────────┐
│                        SDLC Task Manager                        │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                   ┌─────────────────────┐
                   │  resolve_runner()   │ ◄── implicit selection
                   └─────────────────────┘
                              │
            ┌─────────────────┼─────────────────┐
            ▼                 ▼                 ▼
    ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
    │ run_cli_     │  │ run_cli_     │  │ run_ollama_  │
    │   stage()    │  │   stage()    │  │   stage()    │
    │   (Codex)    │  │  (Claude)    │  │             │
    └──────────────┘  └──────────────┘  └──────────────┘
            │                 │                 │
            ▼                 ▼                 ▼
      ┌─────────┐       ┌─────────┐       ┌─────────┐
      │ codex   │       │ claude  │       │ Ollama  │
      │   CLI   │       │  CLI    │       │  API    │
      └─────────┘       └─────────┘       └─────────┘

PROBLEMS:
  ❌ Runtime selection scattered
  ❌ CLI command construction mixed with business logic
  ❌ Provider and Runtime are coupled
  ❌ No pre-execution validation
  ❌ No configuration inheritance tracking
```

---

## Target Architecture (After Implementation)

```
┌──────────────────────────────────────────────────────────────────────┐
│                       TaskLoom SDLC Orchestrator                     │
│  • Manages projects, tasks, stages, workflows                        │
│  • Knows nothing about specific Runtimes or Providers                │
└──────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      Configuration Resolver                          │
│  • Resolves effective config: Global → Project → Stage               │
│  • Tracks origin of each setting                                     │
│  • Returns: {runtime, provider, model, tools, config}                │
└──────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     Compatibility Validator                          │
│  • Pre-execution validation                                          │
│  • Checks: Runtime available? Provider reachable? Model exists?      │
│  • Validates Runtime+Provider+Model combination                      │
│  • Returns: Compatible | NotCompatible | NotConfigured               │
└──────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                        Execution Manager                             │
│  • Centralized execution entry point                                 │
│  • Selects RuntimeAdapter based on resolved config                   │
│  • Passes provider, model, tools to adapter                          │
│  • Records execution metadata                                        │
└──────────────────────────────────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
        ┌────────────────────┐      ┌────────────────────┐
        │  RuntimeRegistry   │      │  ProviderRegistry  │
        └────────────────────┘      └────────────────────┘
                    │                           │
        ┌───────────┼───────────┐               │
        ▼           ▼           ▼               │
  ┌─────────┐ ┌─────────┐ ┌─────────┐          │
  │ Codex   │ │ Claude  │ │ Ollama  │          │
  │ Adapter │ │ Adapter │ │ Adapter │          │
  └─────────┘ └─────────┘ └─────────┘          │
        │           │           │               │
        └───────────┼───────────┘               │
                    ▼                           │
        ┌────────────────────────────┐          │
        │  Selected RuntimeAdapter   │          │
        │  .launch(provider, model,  │ ◄────────┘
        │          tools, config)    │
        └────────────────────────────┘
                    │
                    ▼
        ┌────────────────────────────┐
        │   Execute & Stream         │
        │   Return AgentResult       │
        └────────────────────────────┘

BENEFITS:
  ✓ Runtime/Provider/Model independently configurable
  ✓ Pre-execution validation
  ✓ Clear configuration hierarchy
  ✓ Reusable execution profiles
  ✓ Extensible (add new runtimes without changing orchestrator)
```

---

## Configuration Flow

```
USER CONFIGURES
      │
      ▼
┌─────────────────────────────────────┐
│   Global Execution Defaults         │
│   ~/.taskloom/execution-defaults.   │
│                                     │
│   runtime: codex                    │
│   provider: ollama-local            │
│   model: qwen3.5                    │
│   tool_profile: standard            │
└─────────────────────────────────────┘
      │
      ├──> User creates/edits Project
      │
      ▼
┌─────────────────────────────────────┐
│   Project Configuration             │
│   ~/.taskloom/sdlc-projects/{id}    │
│                                     │
│   runtime: (inherit)                │
│   provider: ollama-local            │
│   model: qwen-coder                 │
│   tool_profile: project-tools       │
└─────────────────────────────────────┘
      │
      ├──> User configures Stages
      │
      ▼
┌─────────────────────────────────────┐
│   Stage Configuration               │
│   In agents[stage]                  │
│                                     │
│   analysis:                         │
│     runtime: claude                 │
│     provider: anthropic             │
│     model: claude-sonnet-4-5        │
│   backend:                          │
│     runtime: (inherit from project) │
│     model: qwen-coder-large         │
│   frontend:                         │
│     provider: openai                │
│     model: gpt-4o                   │
└─────────────────────────────────────┘
      │
      ├──> Task execution starts
      │
      ▼
┌─────────────────────────────────────┐
│  ConfigurationResolver              │
│  .resolve(project, stage)           │
│                                     │
│  Returns effective config:          │
│  {                                  │
│    runtime: "claude"                │
│    provider: "anthropic"            │
│    model: "claude-sonnet-4-5"       │
│    tools: ["mcp-dws", "git"]        │
│    source: {                        │
│      runtime: "stage",              │
│      provider: "stage",             │
│      model: "stage",                │
│      tools: "project"               │
│    }                                │
│  }                                  │
└─────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────┐
│  CompatibilityValidator             │
│  .validate(config)                  │
│                                     │
│  ✓ Claude CLI installed             │
│  ✓ Anthropic provider configured    │
│  ✓ Model alias valid                │
│  ✓ Tools compatible                 │
│  ✓ Credentials available            │
│                                     │
│  Result: Compatible ✓               │
└─────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────┐
│  ExecutionManager                   │
│  .execute(stage, config)            │
│                                     │
│  1. Select: ClaudeRuntimeAdapter    │
│  2. Launch with provider/model      │
│  3. Stream output                   │
│  4. Record metadata                 │
└─────────────────────────────────────┘
```

---

## Runtime Adapter Interface

```
┌────────────────────────────────────────────────────────────────┐
│                     RuntimeAdapter (Interface)                 │
│                                                                │
│  IDENTITY                                                      │
│  • runtime_id() → str                                          │
│  • display_name() → str                                        │
│                                                                │
│  AVAILABILITY                                                  │
│  • is_available() → bool                                       │
│  • get_version() → str                                         │
│                                                                │
│  CONFIGURATION                                                 │
│  • validate_config(config) → bool                              │
│  • supported_providers() → list[str]                           │
│                                                                │
│  EXECUTION                                                     │
│  • construct_command(workdir, prompt, provider,                │
│                     model, tools, config) → list[str]          │
│  • launch(command, workdir) → Process                          │
│  • stream_output(process) → AsyncIterator[str]                 │
│  • cancel(process) → None                                      │
│                                                                │
│  RESULT                                                        │
│  • parse_exit_status(exit_code, output) → ExecutionResult      │
└────────────────────────────────────────────────────────────────┘
                              │
                              │ Implemented by
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌────────────────┐    ┌────────────────┐    ┌────────────────┐
│ CodexRuntime   │    │ ClaudeRuntime  │    │ OllamaAPI      │
│ Adapter        │    │ Adapter        │    │ RuntimeAdapter │
├────────────────┤    ├────────────────┤    ├────────────────┤
│ Supports:      │    │ Supports:      │    │ Supports:      │
│ • OpenAI       │    │ • Anthropic    │    │ • Ollama Local │
│   (via App     │    │   (via CLI)    │    │ • Ollama Cloud │
│   Server)      │    │                │    │   (HTTP API)   │
│                │    │                │    │                │
│ Command:       │    │ Command:       │    │ Command:       │
│ codex run      │    │ claude code    │    │ (HTTP API)     │
│   --prompt ... │    │   --model ...  │    │                │
│   --model ...  │    │   --prompt ... │    │                │
│   --mcp ...    │    │   --mcp ...    │    │                │
│                │    │                │    │                │
│ Tools:         │    │ Tools:         │    │ Tools:         │
│ • MCP servers  │    │ • MCP servers  │    │ • Limited      │
│ • Shell        │    │ • Shell        │    │ • Git only     │
│ • Git          │    │ • Git          │    │                │
└────────────────┘    └────────────────┘    └────────────────┘

FUTURE ADAPTERS:
• OpenCodeRuntimeAdapter
• HermesRuntimeAdapter
• KiroRuntimeAdapter (if orchestration API exists)
```

---

## Provider Registry Structure

```
┌──────────────────────────────────────────────────────────────┐
│                  Global Provider Registry                    │
│           ~/.taskloom/providers.json                         │
└──────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ ollama-local │    │ ollama-cloud │    │   openai     │
├──────────────┤    ├──────────────┤    ├──────────────┤
│ Type: Local  │    │ Type: Cloud  │    │ Type: Cloud  │
│ URL: localhost│    │ URL: ollama. │    │ URL: api.    │
│      :11434   │    │      cloud   │    │   openai.com │
│ Auth: None   │    │ Auth: API Key│    │ Auth: API Key│
│ Status: ✓    │    │ Status: ✗    │    │ Status: ✓    │
│ Models: 15   │    │ Models: N/A  │    │ Models: 42   │
└──────────────┘    └──────────────┘    └──────────────┘

        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ anthropic    │    │ custom-compat│    │ azure-openai │
├──────────────┤    ├──────────────┤    ├──────────────┤
│ Type: Cloud  │    │ Type: Custom │    │ Type: Cloud  │
│ URL: api.    │    │ URL: my-llm. │    │ URL: azure.  │
│   anthropic  │    │      com     │    │   openai.com │
│ Auth: API Key│    │ Auth: API Key│    │ Auth: Azure  │
│ Status: ✓    │    │ Status: ?    │    │ Status: ✗    │
│ Models: 8    │    │ Models: N/A  │    │ Models: N/A  │
└──────────────┘    └──────────────┘    └──────────────┘

DISCOVERY:
• Ollama: GET /api/tags → List of installed models
• Codex: codex app-server → model/list → OpenAI catalog
• Claude: Hardcoded known list (no API)
• OpenAI-Compatible: GET {base_url}/models (if supported)
```

---

## Tool Registry Structure

```
┌──────────────────────────────────────────────────────────────┐
│                     Tool Registry                            │
│            ~/.taskloom/tools.json                            │
└──────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ MCP Server:  │    │ Shell Access │    │ Git Ops      │
│ dws-project  │    │              │    │ (read-only)  │
├──────────────┤    ├──────────────┤    ├──────────────┤
│ Type: MCP    │    │ Type: Shell  │    │ Type: Git    │
│ Command:     │    │ Risk: High   │    │ Risk: Low    │
│  python -m   │    │ Supported:   │    │ Supported:   │
│  ...guide_   │    │ • Codex ✓    │    │ • Codex ✓    │
│  mcp         │    │ • Claude ✓   │    │ • Claude ✓   │
│ Supported:   │    │ • Ollama ✗   │    │ • Ollama ✓   │
│ • Codex ✓    │    │              │    │              │
│ • Claude ✓   │    │              │    │              │
│ • Ollama ✗   │    │              │    │              │
│ Enabled: ✓   │    │ Enabled: ✗   │    │ Enabled: ✓   │
└──────────────┘    └──────────────┘    └──────────────┘

                            │
                    Tool Profiles
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ analysis-    │    │ backend-full │    │ qa-tools     │
│ tools        │    │              │    │              │
├──────────────┤    ├──────────────┤    ├──────────────┤
│ Tools:       │    │ Tools:       │    │ Tools:       │
│ • dws-project│    │ • dws-project│    │ • git-ops    │
│ • git-ops    │    │ • git-ops    │    │              │
│              │    │ • shell      │    │              │
└──────────────┘    └──────────────┘    └──────────────┘

ASSIGNMENT:
  Global → Default Profile: standard-tools
  Project → Override: project-tools
  Stage Analysis → Override: analysis-tools
  Stage Backend → Override: backend-full
  Stage QA → Inherit from project
```

---

## Execution Profile Example

```
┌──────────────────────────────────────────────────────────────┐
│                   Execution Profile                          │
│                   "fast-analysis"                            │
├──────────────────────────────────────────────────────────────┤
│  ID: fast-analysis                                           │
│  Name: Fast Analysis                                         │
│  Description: Lightweight model for quick analysis           │
│                                                              │
│  CONFIGURATION:                                              │
│  • Runtime: ollama-api                                       │
│  • Provider: ollama-local                                    │
│  • Model: qwen3.5:0.8b                                       │
│  • Tool Profile: analysis-tools                              │
│                                                              │
│  LIMITS:                                                     │
│  • Timeout: 300s                                             │
│  • Max Retries: 2                                            │
│                                                              │
│  RUNTIME-SPECIFIC:                                           │
│  • (none for Ollama)                                         │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│                   Execution Profile                          │
│                   "production-backend"                       │
├──────────────────────────────────────────────────────────────┤
│  ID: production-backend                                      │
│  Name: Production Backend Coding                             │
│  Description: High-quality backend with full tools           │
│                                                              │
│  CONFIGURATION:                                              │
│  • Runtime: codex                                            │
│  • Provider: openai                                          │
│  • Model: o4-mini                                            │
│  • Tool Profile: backend-full                                │
│                                                              │
│  LIMITS:                                                     │
│  • Timeout: 3600s                                            │
│  • Max Retries: 3                                            │
│                                                              │
│  RUNTIME-SPECIFIC:                                           │
│  • reasoning_effort: high                                    │
│  • accept_edits: true                                        │
└──────────────────────────────────────────────────────────────┘

USAGE:
  1. User creates profile in UI
  2. User assigns profile to:
     • Global (default for all)
     • Project (override global)
     • Stage (override project)
  3. ConfigurationResolver expands profile → full config
  4. Validation & Execution proceed as normal
```

---

## Compatibility Validation Flow

```
┌──────────────────────────────────────────────────────────────┐
│          CompatibilityValidator.validate(config)             │
└──────────────────────────────────────────────────────────────┘
                            │
                    RUN CHECKS
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ Runtime      │    │ Provider     │    │ Model        │
│ Available?   │    │ Reachable?   │    │ Available?   │
├──────────────┤    ├──────────────┤    ├──────────────┤
│ ✓ Installed  │    │ ✓ Connected  │    │ ✓ Exists     │
│ ✓ Version OK │    │ ✓ Auth valid │    │ ✓ Accessible │
└──────────────┘    └──────────────┘    └──────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────────┐
│          Compatibility Matrix Check                          │
│                                                              │
│  Can Runtime use Provider?                                   │
│  • codex → openai ✓                                          │
│  • codex → ollama-local ✗ (not supported)                    │
│  • claude → anthropic ✓                                      │
│  • ollama-api → ollama-local ✓                               │
└──────────────────────────────────────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────────┐
│          Capability Check                                    │
│                                                              │
│  Does Model support required capabilities?                   │
│  • Tool calling? (required for backend)                      │
│  • Vision? (not required)                                    │
│  • Reasoning? (optional)                                     │
└──────────────────────────────────────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────────┐
│          Tool Compatibility Check                            │
│                                                              │
│  Are Tools compatible with Runtime?                          │
│  • MCP server: codex ✓, claude ✓, ollama-api ✗              │
│  • Shell: codex ✓, claude ✓, ollama-api ✗                   │
│  • Git: codex ✓, claude ✓, ollama-api ✓                     │
└──────────────────────────────────────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────────┐
│          Credentials Check                                   │
│                                                              │
│  Are required credentials available?                         │
│  • Provider API key? (if cloud provider)                     │
│  • CLI logged in? (if CLI runtime)                           │
└──────────────────────────────────────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────────┐
│                      RESULT                                  │
│                                                              │
│  ✅ Compatible                                               │
│  ⚠️ Compatible with Limitations                              │
│  ❌ Not Compatible                                           │
│  ❓ Not Configured                                           │
│                                                              │
│  + Diagnostic messages                                       │
└──────────────────────────────────────────────────────────────┘
```

---

## Summary: Before & After

### BEFORE
- Runtime and Provider are coupled
- Configuration implicit and scattered
- No validation until execution
- Cannot mix different Runtime/Provider combinations
- No reusable configurations

### AFTER
- Runtime, Provider, Model, Tools independently configurable
- Clear three-level configuration hierarchy (Global → Project → Stage)
- Pre-execution validation with diagnostics
- Support for any compatible Runtime + Provider combination
- Reusable execution profiles
- Extensible architecture (add new runtimes without changing core)

---

**Next:** Begin Phase 2 implementation upon approval.
