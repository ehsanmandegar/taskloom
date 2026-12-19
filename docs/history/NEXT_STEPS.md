# Next Steps: Local Model Support Implementation

## ✅ Completed (Commit: f3ba0a8 + 6a0a3a8)

### Backend Implementation
- ✅ Extended `StageRunner` enum with `opencode` and `hermes`
- ✅ Rewrote `codex_runtime_adapter.py` for v0.172 syntax
  - Profile support (`~/.codex/<name>.config.toml`)
  - Auto-detect profile from model name
  - `NO_PROXY=localhost` injection for proxy bypass
  - Supported providers: `openai`, `ollama`, `avalai`, `codex`
- ✅ Rewrote `claude_runtime_adapter.py` for v2.1 syntax
  - `-p` print mode, `--permission-mode acceptEdits`
  - `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` injection for AvalAI
  - Supported providers: `anthropic`, `claude`, `avalai`, `anthropic_avalai`
- ✅ Fixed `opencode_runtime_adapter.py`
  - Removed unnecessary `--archived` flag
  - Fixed `_get_models_internal` for plain-text output
- ✅ Created `execution_combos.py`
  - Unified catalog of runtime+model combinations
  - Sources: codex profiles, App Server, Ollama, `opencode models`
  - Flags unavailable combos (missing credentials)
  - `apply_combo_env()` for gateway credential injection
- ✅ Updated `execution_manager.py` to call `apply_combo_env()`
- ✅ Updated `config_resolver.py` with opencode/hermes in legacy_map
- ✅ Added API endpoints:
  - `GET /api/execution/combo-models` (catalog with 30s cache)
  - `POST /api/execution/combos/{id}/apply` (apply to all project agents)

### Local Configuration (Windows 11)
- ✅ `~/.codex/config.toml`: avalai provider with `wire_api = "responses"`
- ✅ `~/.codex/qwen35.config.toml`: qwen35-16k (ollama, ctx=16384)
- ✅ `~/.codex/llama31.config.toml`: llama31-16k (ollama, ctx=16384)
- ✅ `~/.config/opencode/opencode.jsonc`: ollama provider + 4 models
- ✅ Ollama models: `qwen35-16k`, `llama31-16k` (num_ctx=16384)

### Testing
- ✅ `codex exec --profile qwen35 "say hi"` → "hello from qwen" (4958 tokens)
- ✅ `opencode run -m ollama/qwen3.5:0.8b "..."` → working
- ✅ `pytest backend/tests/test_api.py::test_health` → passed
- ✅ Import test: `from backend.app.execution_combos import ...` → OK

### Issues Fixed
- ✅ Local proxy `fg805p.exe` intercepting localhost → fixed with `NO_PROXY`
- ✅ Ollama default context (4096) too small → created 16k-ctx models

---

## 🔄 Pending: Frontend UI Integration

### 1. Combo Selector Component (Priority: High)

Create `frontend/src/combo_selector.jsx`:

```jsx
import React, { useState, useEffect } from 'react';

/**
 * Execution Combo Selector - "Who writes the code?"
 * 
 * Displays runtime+model combinations (codex/claude/opencode + local/cloud models)
 * and allows applying them to a project.
 */
export default function ComboSelector({ project, onApply }) {
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [selectedComboId, setSelectedComboId] = useState('');

  useEffect(() => {
    loadCombos();
  }, []);

  async function loadCombos(force = false) {
    setLoading(true);
    setError('');
    try {
      const url = `/api/execution/combo-models${force ? '?force=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(await response.text());
      const data = await response.json();
      setCombos(data.combos || []);
      
      // Auto-select first available combo
      const firstAvailable = data.combos.find(c => c.available);
      if (firstAvailable && !selectedComboId) {
        setSelectedComboId(firstAvailable.id);
      }
    } catch (err) {
      setError(`Failed to load combos: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    if (!selectedComboId || !project?.id) return;
    
    setApplying(true);
    setError('');
    try {
      const response = await fetch(`/api/execution/combos/${selectedComboId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: project.id }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to apply combo');
      }
      
      const result = await response.json();
      if (onApply) onApply(result);
      
    } catch (err) {
      setError(`Failed to apply: ${err.message}`);
    } finally {
      setApplying(false);
    }
  }

  function getComboIcon(runtime) {
    const icons = {
      codex: '🤖',
      claude: '🎭',
      opencode: '🔧',
      hermes: '🏛️',
      native: '⚙️',
    };
    return icons[runtime] || '•';
  }

  function getSourceBadge(combo) {
    const labels = {
      codex_profile: 'Profile',
      codex_app_server: 'OpenAI Account',
      claude_builtin: 'Anthropic',
      claude_avalai: 'AvalAI',
      opencode_models: 'Provider',
      hermes_ollama: 'Local',
      native_ollama: 'Local',
    };
    return labels[combo.source] || combo.source;
  }

  if (loading) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#6b7280' }}>
        در حال بارگذاری...
      </div>
    );
  }

  return (
    <div style={{ padding: '16px', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
      {/* Header */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        marginBottom: '16px' 
      }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#374151' }}>
          Runtime + Model Selection
        </h3>
        <button
          onClick={() => loadCombos(true)}
          style={{
            padding: '4px 8px',
            fontSize: '11px',
            background: '#f3f4f6',
            color: '#374151',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          🔄 Refresh
        </button>
      </div>

      {/* Combo List */}
      {combos.length === 0 ? (
        <div style={{ color: '#6b7280', fontSize: '12px', padding: '12px' }}>
          هیچ combination موجود نیست
        </div>
      ) : (
        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {combos.map(combo => (
            <div
              key={combo.id}
              onClick={() => combo.available && setSelectedComboId(combo.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                marginBottom: '6px',
                borderRadius: '6px',
                background: selectedComboId === combo.id ? '#eff6ff' : 'transparent',
                border: `1px solid ${selectedComboId === combo.id ? '#3b82f6' : '#e5e7eb'}`,
                cursor: combo.available ? 'pointer' : 'not-allowed',
                opacity: combo.available ? 1 : 0.5,
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="radio"
                    name="combo"
                    checked={selectedComboId === combo.id}
                    disabled={!combo.available}
                    onChange={() => {}}
                    style={{ cursor: combo.available ? 'pointer' : 'not-allowed' }}
                  />
                  <span style={{ fontSize: '16px' }}>{getComboIcon(combo.runtime)}</span>
                  <span style={{ fontSize: '12px', fontWeight: 500, color: '#111827' }}>
                    {combo.label}
                  </span>
                </div>
                {combo.requires && (
                  <div style={{ 
                    marginTop: '4px', 
                    marginLeft: '32px',
                    fontSize: '10px', 
                    color: '#dc2626' 
                  }}>
                    ⚠️ Missing: {combo.requires}
                  </div>
                )}
              </div>
              <span style={{
                fontSize: '10px',
                padding: '2px 6px',
                borderRadius: '4px',
                background: '#f3f4f6',
                color: '#6b7280',
                fontWeight: 500,
              }}>
                {getSourceBadge(combo)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div style={{ 
          marginTop: '12px',
          padding: '10px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          fontSize: '11px',
          color: '#dc2626',
        }}>
          {error}
        </div>
      )}

      {/* Apply Button */}
      <button
        onClick={handleApply}
        disabled={!selectedComboId || applying || !project?.id}
        style={{
          marginTop: '12px',
          width: '100%',
          padding: '10px',
          fontSize: '13px',
          fontWeight: 600,
          background: selectedComboId && !applying ? '#3b82f6' : '#d1d5db',
          color: '#fff',
          border: 'none',
          borderRadius: '6px',
          cursor: selectedComboId && !applying ? 'pointer' : 'not-allowed',
        }}
      >
        {applying ? 'در حال اعمال...' : 'اعمال روی تمام Agent های پروژه'}
      </button>
    </div>
  );
}
```

### 2. Integration into Model Settings

Update `frontend/src/model_settings.jsx`:

```jsx
// Add import at the top
import ComboSelector from './combo_selector.jsx';

// Add after the "Execution Profile" section (around line 320):

<section className="combo-selector">
  <h3>🚀 Quick Model Selection (Runtime + Model)</h3>
  <p className="section-description">
    Choose who writes the code: select a runtime (codex, claude, opencode) 
    combined with a model (OpenAI, local Ollama, AvalAI gateway).
  </p>
  <ComboSelector 
    project={{ id: projectId, name: 'Current Project' }}
    onApply={(result) => {
      setSuccess(`Applied combo: ${result.combo.label}`);
      setTimeout(() => {
        setSuccess('');
        loadData(); // Refresh settings
      }, 2000);
    }}
  />
</section>
```

### 3. Standalone Combo Management Page (Optional)

Create `frontend/src/combo_management.jsx`:

```jsx
import React, { useState, useEffect } from 'react';
import ComboSelector from './combo_selector.jsx';

/**
 * Standalone page for managing execution combos across projects
 */
export default function ComboManagement() {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [combos, setCombos] = useState([]);

  useEffect(() => {
    loadProjects();
    loadCombos();
  }, []);

  async function loadProjects() {
    try {
      const response = await fetch('/api/sdlc/projects');
      if (response.ok) {
        const data = await response.json();
        setProjects(data);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    }
  }

  async function loadCombos() {
    try {
      const response = await fetch('/api/execution/combo-models');
      if (response.ok) {
        const data = await response.json();
        setCombos(data.combos || []);
      }
    } catch (err) {
      console.error('Failed to load combos:', err);
    }
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '8px' }}>
        Execution Combo Management
      </h1>
      <p style={{ color: '#6b7280', fontSize: '14px', marginBottom: '24px' }}>
        Manage runtime and model combinations for your projects
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        {/* Left: Available Combos */}
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>
            Available Combinations
          </h2>
          <div style={{ 
            border: '1px solid #e5e7eb', 
            borderRadius: '8px',
            padding: '16px',
            background: '#fff',
          }}>
            <div style={{ marginBottom: '12px', fontSize: '12px', color: '#6b7280' }}>
              Total: {combos.length} | 
              Available: {combos.filter(c => c.available).length} |
              Needs Config: {combos.filter(c => !c.available).length}
            </div>
            
            {combos.map(combo => (
              <div 
                key={combo.id}
                style={{
                  padding: '10px',
                  marginBottom: '8px',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  background: combo.available ? '#f9fafb' : '#fef2f2',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 500 }}>
                  {combo.label}
                </div>
                <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '2px' }}>
                  {combo.runtime_name} · {combo.source}
                  {combo.requires && ` · Missing: ${combo.requires}`}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Apply to Project */}
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>
            Apply to Project
          </h2>
          
          <select
            value={selectedProject?.id || ''}
            onChange={(e) => {
              const proj = projects.find(p => p.id === e.target.value);
              setSelectedProject(proj);
            }}
            style={{
              width: '100%',
              padding: '8px',
              marginBottom: '16px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '13px',
            }}
          >
            <option value="">انتخاب پروژه...</option>
            {projects.map(proj => (
              <option key={proj.id} value={proj.id}>
                {proj.name || proj.id}
              </option>
            ))}
          </select>

          {selectedProject && (
            <ComboSelector
              project={selectedProject}
              onApply={(result) => {
                alert(`✅ Applied ${result.combo.label} to ${selectedProject.name}`);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
```

---

## 🔧 Additional Configuration Steps

### 1. Enable AvalAI Gateway

Create `.env` file in project root:

```env
AVALAI_API_KEY=your-avalai-key-here
```

Or set system environment variable:
```powershell
[System.Environment]::SetEnvironmentVariable('AVALAI_API_KEY', 'your-key', 'User')
```

### 2. Install Hermes Agent (Optional)

```bash
npm install -g hermes-agent
hermes setup --portal
```

### 3. Add Deepseek Model (Optional)

```bash
ollama pull deepseek-r1:8b
# Then create 16k context variant:
echo "FROM deepseek-r1:8b
PARAMETER num_ctx 16384" | ollama create deepseek-16k -f -
```

Add to `~/.codex/deepseek.config.toml`:
```toml
model = "deepseek-16k"
model_provider = "ollama"
model_context_window = 16384
```

---

## 📝 Testing Checklist

### Backend API
- [ ] `GET /api/execution/combo-models` returns catalog
- [ ] Catalog includes codex profiles (qwen35, llama31)
- [ ] Catalog includes opencode models
- [ ] Catalog flags unavailable combos (missing AVALAI_KEY)
- [ ] `POST /api/execution/combos/{id}/apply` updates project agents
- [ ] Applied combo persists after server restart

### Frontend UI
- [ ] ComboSelector loads and displays combos
- [ ] Radio selection works
- [ ] Unavailable combos are disabled with reason
- [ ] Apply button updates all project agents
- [ ] Success/error messages display correctly
- [ ] Refresh button updates catalog

### End-to-End
- [ ] Select "codex · qwen35-16k (local)" combo
- [ ] Apply to project
- [ ] Create new SDLC task
- [ ] Task executes with correct runtime+model
- [ ] Check task output contains expected model name

---

## 🐛 Known Issues / Edge Cases

### Issue 1: Windows Proxy Interference
**Problem:** Local proxy (e.g., fg805p.exe on port 8580) intercepts localhost traffic  
**Solution:** `NO_PROXY=localhost,127.0.0.1` is now injected by codex adapter  
**Status:** ✅ Fixed

### Issue 2: Ollama Default Context Too Small
**Problem:** Codex system prompt (~4900 tokens) exceeds Ollama default (4096)  
**Solution:** Created 16k-ctx model variants (qwen35-16k, llama31-16k)  
**Status:** ✅ Fixed

### Issue 3: Claude AvalAI Requires Multiple Env Vars
**Problem:** Claude needs ANTHROPIC_BASE_URL + ANTHROPIC_AUTH_TOKEN  
**Solution:** `apply_combo_env()` injects both when provider=avalai  
**Status:** ✅ Fixed

### Issue 4: OpenCode Models Output Format
**Problem:** `opencode models --format json` not supported  
**Solution:** Parse plain-text output (one provider/model per line)  
**Status:** ✅ Fixed

---

## 🚀 Future Enhancements

### 1. Per-Stage Model Selection (Medium Priority)
Allow different models for different SDLC stages:
- Analysis: fast model (qwen3.5:0.8b)
- Backend: smart model (llama3.1 or deepseek)
- QA: verification-focused model

**Implementation:**
- Add `stage_combos` field to `ProjectAISettings`
- Update `config_resolver` to check stage-level combo first
- Add UI section in model settings for per-stage selection

### 2. Model Performance Metrics (Low Priority)
Track and display model performance:
- Average completion time per stage
- Token usage statistics
- Success/failure rates
- Cost estimation (for cloud models)

**Implementation:**
- Add `model_metrics` table in database
- Record metrics in `execution_manager` after each run
- Create `/api/execution/metrics` endpoint
- Add dashboard widget showing model comparison

### 3. Custom Model Profiles (Medium Priority)
Allow users to create custom combos through UI:
- Select runtime + provider + model
- Set custom options (context window, temperature)
- Save as named profile
- Share profiles between projects

**Implementation:**
- Add `/api/execution/profiles` CRUD endpoints
- Store profiles in `data/profiles/` directory
- Update `execution_combos` to include user profiles
- Add profile editor UI component

### 4. Automatic Model Recommendation (Low Priority)
Suggest best model based on task characteristics:
- Task complexity (file count, description length)
- Historical performance data
- Available resources (RAM, context window)
- Cost constraints

**Implementation:**
- Add ML-based task classifier
- Build recommendation engine
- Add "Auto-Select" button to combo selector
- Log recommendations and outcomes for improvement

---

## 📚 Documentation Updates Needed

### 1. User Guide
- [ ] Add "Execution Combos" section to README.md
- [ ] Document profile creation for codex/opencode
- [ ] Explain AvalAI gateway setup
- [ ] Add troubleshooting section

### 2. Developer Guide
- [ ] Document `execution_combos.py` architecture
- [ ] Add runtime adapter development guide
- [ ] Document env injection mechanism
- [ ] Add combo discovery workflow diagram

### 3. Configuration Reference
- [ ] Document all supported env vars
- [ ] List all runtime-specific options
- [ ] Provide example config files
- [ ] Document combo ID format

---

## 🎯 Success Metrics

After full implementation, users should be able to:

1. ✅ See all available runtime+model combinations in one place
2. ✅ Switch entire project to local Ollama models with one click
3. ✅ Use AvalAI gateway for cost-effective cloud models
4. ✅ Mix different runtimes per stage (codex for backend, claude for QA)
5. ✅ Understand why a combo is unavailable and how to fix it
6. ✅ Test new models without manual configuration editing

---

## 📞 Support & Contact

For questions or issues:
- GitHub Issues: https://github.com/ehsanmandegar/taskloom/issues
- Commit Reference: f3ba0a8 (runtime), 6a0a3a8 (cleanup)
- Implementation Date: 2025-01-08
- Tested On: Windows 11, Python 3.12.4, Node.js latest

---

**Last Updated:** 2025-01-08 (after commits f3ba0a8 + 6a0a3a8)  
**Status:** Backend complete, Frontend UI pending  
**Next Session:** Continue with frontend integration (combo_selector.jsx)
