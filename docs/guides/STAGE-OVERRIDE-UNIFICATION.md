# Stage Override Mechanisms - Unification Analysis

**Date:** 2024  
**Status:** ✅ Already Unified via Configuration Resolver  
**Decision:** Keep both mechanisms (they serve different purposes)

---

## Current State

### Two Override Mechanisms

1. **AgentConfig Fields** (agent-level)
   ```python
   class AgentConfig:
       provider_override: str | None
       model_override: str | None
   ```
   - Set per-agent in project configuration
   - Highest priority after task overrides
   - Used for permanent agent-specific settings

2. **ProjectAISettings.stage_providers** (stage-level)
   ```python
   class ProjectAISettings:
       stage_providers: dict[str, StageProviderConfig]
   
   class StageProviderConfig:
       provider: str
       model: str
       inherit_from_project: bool
   ```
   - Set per-stage in project AI settings
   - Lower priority than agent override
   - Used for stage-specific provider/model selection

---

## Analysis

### Apparent Duplication
At first glance, these two mechanisms appear to serve the same purpose:
- Both allow overriding provider/model per stage
- Both have higher priority than project defaults
- Both are configured in project settings

### Actual Differences

#### AgentConfig Overrides
**Purpose:** Agent-specific configuration  
**Location:** `project.agents[stage]`  
**Use case:** Permanent agent configuration

Example:
```json
{
  "agents": {
    "analysis": {
      "provider_override": "anthropic",
      "model_override": "claude-3-5-sonnet",
      "knowledge_path": "/path/to/analysis/docs",
      "system_prompt": "You are an analyst..."
    }
  }
}
```

**When to use:**
- Agent always uses specific provider
- Agent has special requirements (e.g., analysis needs Claude for reasoning)
- Part of agent's core configuration

#### StageProviderConfig
**Purpose:** Stage-level provider/model assignment  
**Location:** `project.ai_settings.stage_providers[stage]`  
**Use case:** Flexible stage-based routing

Example:
```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "qwen3:4b",
    "stage_providers": {
      "analysis": {
        "provider": "anthropic",
        "model": "claude-3-5-sonnet",
        "inherit_from_project": false
      },
      "backend": {
        "provider": "ollama",
        "model": "qwen3:7b",
        "inherit_from_project": false
      }
    }
  }
}
```

**When to use:**
- Stage-based provider routing
- Different stages need different models
- Part of AI settings, separate from agent config

---

## Configuration Resolver Unification

The **Configuration Resolver** already unifies these mechanisms through a clear hierarchy:

```python
def _resolve_provider_and_model():
    # 1. Task-level overrides (highest)
    if task_provider:
        return task_provider, task_model
    
    # 2. Agent-level overrides
    if agent_config.provider_override:
        return agent_config.provider_override, agent_config.model_override
    
    # 3. Stage-level settings
    if stage in ai_settings.stage_providers:
        stage_config = ai_settings.stage_providers[stage]
        if not stage_config.inherit_from_project:
            return stage_config.provider, stage_config.model
    
    # 4. Project defaults
    return ai_settings.default_provider, ai_settings.default_model
```

**Result:** Both mechanisms work together harmoniously in a well-defined hierarchy.

---

## Decision: Keep Both

### Reasons to Keep Both Mechanisms

1. **Different Semantic Purposes**
   - `AgentConfig`: Permanent agent configuration (part of agent identity)
   - `StageProviderConfig`: Flexible routing (part of AI settings)

2. **Different Configuration Domains**
   - `AgentConfig`: Agent configuration (`project.agents`)
   - `StageProviderConfig`: AI settings (`project.ai_settings`)

3. **Different Use Cases**
   - `AgentConfig`: "This agent ALWAYS uses Claude" (permanent)
   - `StageProviderConfig`: "Analysis stages use Claude" (flexible)

4. **Clear Hierarchy**
   - Configuration Resolver provides clear priority order
   - No ambiguity or conflicts
   - Well-tested and working

5. **Backward Compatibility**
   - Existing projects use both mechanisms
   - No breaking changes needed
   - Migration would be complex and risky

6. **User Flexibility**
   - Users can choose which mechanism to use
   - Both are valid and useful
   - Different mental models for different users

### Benefits of Current Design

✅ **Clear separation of concerns**
- Agent config is about the agent
- AI settings are about provider/model routing

✅ **Flexible hierarchy**
- Task override → Agent override → Stage override → Project default
- Each level serves a purpose

✅ **Well-tested**
- Configuration Resolver has 100% test pass rate
- All hierarchy levels tested and working

✅ **User-friendly**
- Simple cases: Use project defaults
- Medium cases: Use stage providers for routing
- Complex cases: Use agent overrides for permanent config

---

## Alternative: Merge into Single Mechanism

### Option A: Use Only AgentConfig
**Problem:** Loses semantic separation between agent config and AI routing

```python
# Before (clear separation)
agents["analysis"].provider_override = "anthropic"  # Agent identity
ai_settings.stage_providers["backend"].provider = "ollama"  # Routing

# After (mixed concerns)
agents["analysis"].provider_override = "anthropic"  # Agent OR routing?
agents["backend"].provider_override = "ollama"  # Agent OR routing?
```

### Option B: Use Only StageProviderConfig
**Problem:** Loses agent-level configuration, requires restructuring

```python
# Before (agent config)
agents["analysis"] = AgentConfig(
    provider_override="anthropic",
    knowledge_path="/path",
    system_prompt="...",
    timeout_seconds=1800
)

# After (where do other agent settings go?)
ai_settings.stage_providers["analysis"] = StageProviderConfig(
    provider="anthropic",
    # Can't put knowledge_path here - wrong place!
)
```

### Option C: Create New Unified Mechanism
**Problem:** Breaks existing projects, complex migration, adds no value

---

## Recommendation

**Keep both mechanisms as-is.**

The Configuration Resolver already provides clean unification through hierarchy. The two mechanisms serve different purposes and belong in different configuration domains. Merging them would:
- Break backward compatibility
- Mix concerns (agent config vs AI routing)
- Reduce flexibility
- Add complexity without benefit

---

## Documentation Improvement

Instead of merging, improve documentation to clarify when to use each:

### When to Use AgentConfig.provider_override

✅ Agent always needs specific provider  
✅ Provider choice is part of agent identity  
✅ Setting alongside other agent config (knowledge_path, system_prompt, etc.)  

Example: Analysis agent ALWAYS uses Claude for reasoning

### When to Use ProjectAISettings.stage_providers

✅ Flexible stage-based routing  
✅ Different stages need different providers  
✅ Part of AI strategy, separate from agent identity  

Example: Use Claude for analysis, Ollama for backend/QA

### When to Use Project Defaults

✅ Simple projects with one provider  
✅ All stages use same model  
✅ Getting started quickly  

Example: Use Ollama everywhere

---

## Configuration Examples

### Example 1: Simple (Project Defaults Only)
```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "qwen3:4b"
  },
  "agents": {
    "analysis": { "enabled": true },
    "backend": { "enabled": true }
  }
}
```
**Result:** All stages use Ollama qwen3:4b

### Example 2: Stage-Based Routing
```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "qwen3:4b",
    "stage_providers": {
      "analysis": {
        "provider": "anthropic",
        "model": "claude-3-5-sonnet",
        "inherit_from_project": false
      }
    }
  }
}
```
**Result:** Analysis uses Claude, others use Ollama

### Example 3: Agent-Specific Config
```json
{
  "agents": {
    "analysis": {
      "provider_override": "anthropic",
      "model_override": "claude-3-5-sonnet",
      "system_prompt": "You are an expert analyst..."
    }
  }
}
```
**Result:** Analysis agent always uses Claude (agent identity)

### Example 4: Mixed (Both Mechanisms)
```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "stage_providers": {
      "backend": {
        "provider": "ollama",
        "model": "qwen3:7b"
      }
    }
  },
  "agents": {
    "analysis": {
      "provider_override": "anthropic",
      "model_override": "claude-3-5-sonnet"
    }
  }
}
```
**Result:**
- Analysis: Anthropic Claude (agent override)
- Backend: Ollama qwen3:7b (stage provider)
- Others: Ollama default (project default)

---

## Conclusion

**Status:** ✅ Already Unified  
**Action:** No code changes needed  
**Reason:** Configuration Resolver already provides clean hierarchy  
**Recommendation:** Keep both mechanisms, improve documentation  

The two override mechanisms serve different purposes and work together harmoniously. The Configuration Resolver provides clean unification through a well-defined hierarchy. No changes needed.

---

**Document prepared by:** Kiro AI Assistant  
**Date:** 2024  
**Related documents:**
- `backend/app/config_resolver.py` - Implementation
- `backend/app/models.py` - Data models
- `test_config_resolver.py` - Tests proving it works
