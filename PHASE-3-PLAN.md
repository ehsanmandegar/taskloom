# Phase 3: Frontend Integration Plan

**Date:** 2024  
**Status:** 📋 Planning  
**Prerequisites:** Phase 2 Complete ✅

---

## Executive Summary

Phase 3 connects the Phase 2 backend (runtime adapters, configuration resolver, execution profiles) to the TaskLoom frontend UI, giving users control over AI provider selection, execution profiles, and runtime configuration through the interface.

**Goals:**
- Integrate Phase 2 APIs into existing UI
- Add runtime/provider selection controls
- Add execution profile selector
- Display runtime status and information
- Maintain existing functionality
- Zero regressions

**Scope:**
- Frontend only (no backend changes required)
- UI enhancements to existing dashboards
- New configuration components
- API client integration
- State management updates

---

## Overview

### What Phase 2 Built (Backend)

Phase 2 delivered a complete backend system:

1. **Runtime Adapters** - Abstract interface for Codex, Claude, Ollama
2. **Runtime Registry** - Centralized runtime discovery and management
3. **Configuration Resolver** - Hierarchical config resolution (task → agent → stage → project → global)
4. **Execution Profiles** - 8 built-in profiles (fast, accurate, local-only, etc.)
5. **REST API** - 8 endpoints for runtime/profile management

### What Phase 3 Will Build (Frontend)

Phase 3 adds UI components to expose these capabilities:

1. **Runtime Selector** - UI for choosing AI provider per stage/task
2. **Profile Selector** - UI for selecting execution profiles
3. **Runtime Status Display** - Show runtime availability and info
4. **Configuration Viewer** - Display resolved configuration
5. **Integration** - Connect to Phase 2 APIs
6. **Testing** - Component and integration tests

---

## Phase 2 API Endpoints (Available)

### Runtime Management

```
GET    /api/execution/runtimes
       Returns: List of all available runtimes with info

GET    /api/execution/runtimes/:id
       Returns: Detailed info for specific runtime

GET    /api/execution/runtimes/:id/validate
       Returns: Validation result for runtime

GET    /api/execution/providers/:id/runtimes
       Returns: Runtimes for specific provider

POST   /api/execution/resolve
       Body: { project, task_id?, agent_name?, stage_name? }
       Returns: Resolved configuration with hierarchy
```

### Profile Management

```
GET    /api/execution/profiles
       Returns: List of all execution profiles

GET    /api/execution/profiles/:id
       Returns: Detailed info for specific profile

POST   /api/execution/profiles/:id/apply
       Body: { project }
       Returns: Updated project with profile applied
```

---

## Tasks

### Task 1: API Client Integration ✅ (Foundation)

**Goal:** Add Phase 2 API calls to frontend client

**Files to Create/Modify:**
- `frontend/src/api_client.js` - New API client module

**Implementation:**

```javascript
// frontend/src/api_client.js

export const ExecutionAPI = {
  // Runtime endpoints
  async getRuntimes() {
    const response = await fetch('/api/execution/runtimes');
    if (!response.ok) throw new Error('Failed to fetch runtimes');
    return await response.json();
  },

  async getRuntime(runtimeId) {
    const response = await fetch(`/api/execution/runtimes/${runtimeId}`);
    if (!response.ok) throw new Error(`Failed to fetch runtime ${runtimeId}`);
    return await response.json();
  },

  async validateRuntime(runtimeId) {
    const response = await fetch(`/api/execution/runtimes/${runtimeId}/validate`);
    if (!response.ok) throw new Error(`Failed to validate runtime ${runtimeId}`);
    return await response.json();
  },

  async getProviderRuntimes(providerId) {
    const response = await fetch(`/api/execution/providers/${providerId}/runtimes`);
    if (!response.ok) throw new Error(`Failed to fetch runtimes for provider ${providerId}`);
    return await response.json();
  },

  async resolveConfiguration(project, taskId = null, agentName = null, stageName = null) {
    const response = await fetch('/api/execution/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project,
        task_id: taskId,
        agent_name: agentName,
        stage_name: stageName
      })
    });
    if (!response.ok) throw new Error('Failed to resolve configuration');
    return await response.json();
  },

  // Profile endpoints
  async getProfiles() {
    const response = await fetch('/api/execution/profiles');
    if (!response.ok) throw new Error('Failed to fetch profiles');
    return await response.json();
  },

  async getProfile(profileId) {
    const response = await fetch(`/api/execution/profiles/${profileId}`);
    if (!response.ok) throw new Error(`Failed to fetch profile ${profileId}`);
    return await response.json();
  },

  async applyProfile(profileId, project) {
    const response = await fetch(`/api/execution/profiles/${profileId}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project })
    });
    if (!response.ok) throw new Error(`Failed to apply profile ${profileId}`);
    return await response.json();
  }
};
```

**Success Criteria:**
- ✅ All 8 Phase 2 endpoints accessible from frontend
- ✅ Proper error handling
- ✅ Type safety (JSDoc or TypeScript)
- ✅ Reusable across components

**Testing:**
- Unit tests for API client
- Mock API responses
- Error handling tests

---

### Task 2: Runtime Selector Component ⭐ (High Priority)

**Goal:** Create UI component for selecting AI runtime/provider

**Files to Create:**
- `frontend/src/runtime_selector.jsx` - Runtime selector component
- `frontend/src/runtime_selector.test.js` - Component tests

**UI Design:**

```
┌─────────────────────────────────────┐
│ AI Runtime / Provider               │
├─────────────────────────────────────┤
│ ○ Codex (OpenAI)      [Available]   │
│ ○ Claude (Anthropic)  [Available]   │
│ ● Ollama (Local)      [Available]   │
│                                     │
│ ℹ Selected: Ollama (qwq:0.8b)       │
│   Status: Available                 │
│   Location: Local                   │
└─────────────────────────────────────┘
```

**Component API:**

```jsx
<RuntimeSelector
  value={selectedRuntime}
  onChange={handleRuntimeChange}
  scope="project|stage|agent|task"
  disabled={false}
/>
```

**Features:**
- Radio buttons for runtime selection
- Show availability status (available/unavailable/not installed)
- Display runtime information (provider, model, location)
- Tooltips with runtime details
- Responsive design
- RTL support (Persian)
- Keyboard navigation

**Integration Points:**
- Project Builder (project-level runtime)
- Stage Configuration (stage-level override)
- Agent Configuration (agent-level override)
- Task Form (task-level override)

**Success Criteria:**
- ✅ Displays all available runtimes
- ✅ Shows runtime status (available/unavailable)
- ✅ Updates configuration on selection
- ✅ Integrates with existing forms
- ✅ Passes component tests

---

### Task 3: Execution Profile Selector ⭐ (High Priority)

**Goal:** Create UI component for selecting execution profiles

**Files to Create:**
- `frontend/src/profile_selector.jsx` - Profile selector component
- `frontend/src/profile_selector.test.js` - Component tests

**UI Design:**

```
┌─────────────────────────────────────┐
│ Execution Profile                   │
├─────────────────────────────────────┤
│ [Fast ▼]                            │
│                                     │
│ Profile: Fast                       │
│ Description: Quick iterations with  │
│              smallest model         │
│                                     │
│ Stages:                             │
│ • Analysis: Ollama (qwq:0.8b)       │
│ • Backend: Ollama (qwq:0.8b)        │
│ • Frontend: Ollama (qwq:0.8b)       │
│ • QA: Ollama (qwq:0.8b)             │
│                                     │
│ [Apply Profile]                     │
└─────────────────────────────────────┘
```

**Built-in Profiles:**

| Profile | Description | Use Case |
|---------|-------------|----------|
| fast | Smallest model (0.8b) | Quick iterations |
| accurate | Claude Sonnet | Important tasks |
| local-only | Ollama only | No cloud APIs |
| cost-effective | Ollama | Minimize cost |
| development | Ollama (0.8b) | Local dev |
| production | Claude | Production work |
| balanced | Ollama (4b) | Speed + quality |
| analysis-focused | Mixed | High-quality analysis |

**Component API:**

```jsx
<ProfileSelector
  project={project}
  onApply={handleProfileApply}
  disabled={false}
/>
```

**Features:**
- Dropdown list of profiles
- Profile details display
- Stage-by-stage runtime breakdown
- Apply button with confirmation
- Loading state during apply
- Success/error feedback
- RTL support

**Integration Points:**
- Project Builder (initial profile selection)
- Project Settings (change profile)
- SDLC Dashboard (quick profile switch)

**Success Criteria:**
- ✅ Lists all 8 built-in profiles
- ✅ Displays profile details
- ✅ Applies profile to project
- ✅ Updates UI after apply
- ✅ Passes component tests

---

### Task 4: Runtime Status Display 📊 (Medium Priority)

**Goal:** Show runtime availability and status information

**Files to Create:**
- `frontend/src/runtime_status.jsx` - Runtime status component
- `frontend/src/runtime_status.test.js` - Component tests

**UI Design:**

```
┌─────────────────────────────────────┐
│ Runtime Status                      │
├─────────────────────────────────────┤
│ ✅ Codex      Available (v2.1.0)    │
│ ✅ Claude     Available (v3.5)      │
│ ✅ Ollama     Available (12 models) │
│                                     │
│ [Refresh Status]                    │
└─────────────────────────────────────┘
```

**Component API:**

```jsx
<RuntimeStatus
  autoRefresh={true}
  refreshInterval={30000}
/>
```

**Features:**
- List all runtimes with status
- Show version information
- Indicate availability (✅ available, ❌ unavailable, ⚠️ warning)
- Auto-refresh every 30s (optional)
- Manual refresh button
- Tooltips with detailed info
- Compact mode for dashboard

**Integration Points:**
- Main dashboard header
- Settings page
- Project Builder

**Success Criteria:**
- ✅ Displays runtime availability
- ✅ Shows version information
- ✅ Updates on refresh
- ✅ Auto-refresh works
- ✅ Passes component tests

---

### Task 5: Configuration Viewer 🔍 (Low Priority)

**Goal:** Display resolved configuration hierarchy

**Files to Create:**
- `frontend/src/config_viewer.jsx` - Configuration viewer component
- `frontend/src/config_viewer.test.js` - Component tests

**UI Design:**

```
┌─────────────────────────────────────┐
│ Resolved Configuration              │
├─────────────────────────────────────┤
│ 1. Task Override                    │
│    Provider: anthropic              │
│    Runtime: claude                  │
│    ✓ Applied                        │
│                                     │
│ 2. Agent Override                   │
│    Provider: openai                 │
│    Runtime: codex                   │
│    ✗ Overridden by task             │
│                                     │
│ 3. Stage Override                   │
│    Provider: ollama                 │
│    Runtime: ollama                  │
│    ✗ Overridden by agent            │
│                                     │
│ 4. Project Default                  │
│    Provider: ollama                 │
│    Runtime: ollama                  │
│    ✗ Overridden by stage            │
│                                     │
│ 5. Global Default                   │
│    Provider: ollama                 │
│    Runtime: ollama                  │
│    ✗ Overridden by project          │
│                                     │
│ Final Configuration:                │
│ Provider: anthropic (Task Override) │
│ Runtime: claude                     │
└─────────────────────────────────────┘
```

**Component API:**

```jsx
<ConfigViewer
  project={project}
  taskId={taskId}
  agentName={agentName}
  stageName={stageName}
/>
```

**Features:**
- Show full configuration hierarchy
- Indicate which level is applied
- Collapsible sections
- Copy configuration as JSON
- Refresh button
- Loading state

**Integration Points:**
- Settings page
- Task detail view
- Debug panel

**Success Criteria:**
- ✅ Displays full hierarchy
- ✅ Shows applied configuration
- ✅ Indicates overrides
- ✅ Refreshes on demand
- ✅ Passes component tests

---

### Task 6: Project Builder Integration 🏗️ (High Priority)

**Goal:** Add runtime/profile selection to project creation flow

**Files to Modify:**
- `frontend/src/project_builder.jsx` - Add runtime/profile selection

**Changes:**

1. **Add Profile Selection Step:**
   - After stack selection
   - Before autonomy level
   - Use `<ProfileSelector />` component

2. **Add Runtime Override Option:**
   - Optional section
   - Use `<RuntimeSelector />` per stage
   - Defaults from selected profile

3. **Show Configuration Summary:**
   - Review step
   - Display selected profile
   - Show runtime per stage
   - Use `<ConfigViewer />` component

**UI Flow:**

```
Step 1: Project Details
  ↓
Step 2: Stack Selection
  ↓
Step 3: Execution Profile ← NEW
  ↓
Step 4: Runtime Overrides (Optional) ← NEW
  ↓
Step 5: Autonomy Level
  ↓
Step 6: Repository Strategy
  ↓
Step 7: Review & Create (shows config) ← ENHANCED
```

**Success Criteria:**
- ✅ Profile selection integrated
- ✅ Runtime overrides optional
- ✅ Configuration shown in review
- ✅ Creates project with correct config
- ✅ Passes integration tests

---

### Task 7: SDLC Dashboard Integration 📊 (High Priority)

**Goal:** Add runtime/profile controls to SDLC dashboard

**Files to Modify:**
- `frontend/src/sdlc_dashboard.jsx` - Add runtime/profile controls

**Changes:**

1. **Add Runtime Status Widget:**
   - Top bar or sidebar
   - Use `<RuntimeStatus />` component
   - Compact mode

2. **Add Profile Quick Switch:**
   - Project settings panel
   - Use `<ProfileSelector />` component
   - Apply and refresh

3. **Show Runtime per Stage:**
   - Stage cards/tabs
   - Display current runtime
   - Click to override

**UI Additions:**

```
┌─────────────────────────────────────┐
│ SDLC Dashboard                      │
├─────────────────────────────────────┤
│ Project: MyApp                      │
│ Profile: Fast         [Change ▼]    │  ← NEW
│ Runtime Status: ✅✅✅              │  ← NEW
│                                     │
│ Stages:                             │
│ ┌─────────────────┐                │
│ │ Analysis        │ Ollama (0.8b)  │  ← ENHANCED
│ └─────────────────┘                │
│ ┌─────────────────┐                │
│ │ Backend         │ Ollama (0.8b)  │  ← ENHANCED
│ └─────────────────┘                │
│ ...                                 │
└─────────────────────────────────────┘
```

**Success Criteria:**
- ✅ Runtime status visible
- ✅ Profile quick switch works
- ✅ Runtime shown per stage
- ✅ No regression in existing features
- ✅ Passes integration tests

---

### Task 8: Settings Page Enhancement ⚙️ (Medium Priority)

**Goal:** Add runtime/profile management to settings

**Files to Create/Modify:**
- `frontend/src/settings.jsx` - New settings component (or enhance existing)

**Sections:**

1. **Runtime Configuration:**
   - List all runtimes
   - Show status
   - Validate runtimes
   - Refresh status

2. **Profile Management:**
   - List all profiles
   - View profile details
   - Apply to current project
   - Custom profiles (future)

3. **Default Configuration:**
   - Set default runtime
   - Set default profile
   - Save preferences

**UI Design:**

```
┌─────────────────────────────────────┐
│ Settings                            │
├─────────────────────────────────────┤
│ ▸ Runtime Configuration             │
│ ▸ Execution Profiles                │
│ ▸ Default Settings                  │
│ ▸ Advanced                          │
└─────────────────────────────────────┘
```

**Success Criteria:**
- ✅ Runtime configuration accessible
- ✅ Profile management accessible
- ✅ Defaults can be set
- ✅ Settings persist
- ✅ Passes component tests

---

### Task 9: Model Settings Integration 🤖 (Medium Priority)

**Goal:** Enhance existing model settings with Phase 2 capabilities

**Files to Modify:**
- `frontend/src/model_settings.jsx` - Enhance with runtime/profile

**Changes:**

1. **Replace hardcoded provider list:**
   - Use runtime data from API
   - Show availability status

2. **Add profile selector:**
   - Quick apply profile
   - Override if needed

3. **Show resolved configuration:**
   - Display hierarchy
   - Use `<ConfigViewer />` component

**Success Criteria:**
- ✅ Uses runtime API data
- ✅ Profile integration works
- ✅ Configuration visible
- ✅ No regression
- ✅ Passes integration tests

---

### Task 10: Testing & Documentation 📝 (High Priority)

**Goal:** Comprehensive testing and documentation

**Files to Create:**

1. **Component Tests:**
   - `frontend/src/runtime_selector.test.js`
   - `frontend/src/profile_selector.test.js`
   - `frontend/src/runtime_status.test.js`
   - `frontend/src/config_viewer.test.js`

2. **Integration Tests:**
   - `frontend/tests/phase3_integration.test.js`
   - End-to-end workflow tests

3. **Documentation:**
   - `frontend/docs/runtime-configuration.md` - User guide
   - `frontend/docs/profile-management.md` - Profile guide
   - `PHASE-3-COMPLETE.md` - Final summary

**Test Coverage:**

- ✅ Component rendering
- ✅ User interactions
- ✅ API integration
- ✅ Error handling
- ✅ State management
- ✅ End-to-end workflows

**Documentation:**

- ✅ User guides
- ✅ Developer guides
- ✅ API documentation
- ✅ Component API docs
- ✅ Integration examples

**Success Criteria:**
- ✅ 100% test pass rate
- ✅ Complete documentation
- ✅ User guides ready
- ✅ Developer guides ready

---

## Task Summary

| Task | Priority | Complexity | Dependencies | Status |
|------|----------|------------|--------------|--------|
| 1. API Client | High | Low | None | 📋 Planned |
| 2. Runtime Selector | High | Medium | Task 1 | 📋 Planned |
| 3. Profile Selector | High | Medium | Task 1 | 📋 Planned |
| 4. Runtime Status | Medium | Low | Task 1 | 📋 Planned |
| 5. Config Viewer | Low | Low | Task 1 | 📋 Planned |
| 6. Project Builder | High | Medium | Task 2, 3 | 📋 Planned |
| 7. SDLC Dashboard | High | Medium | Task 2, 3, 4 | 📋 Planned |
| 8. Settings Page | Medium | Medium | Task 2, 3, 4 | 📋 Planned |
| 9. Model Settings | Medium | Low | Task 2, 3 | 📋 Planned |
| 10. Testing & Docs | High | Medium | All | 📋 Planned |

**Total Tasks:** 10  
**High Priority:** 6 tasks  
**Medium Priority:** 3 tasks  
**Low Priority:** 1 task

---

## Implementation Strategy

### Phase 3A: Foundation (Tasks 1-5)
**Goal:** Build reusable components

1. Task 1: API Client Integration
2. Task 2: Runtime Selector Component
3. Task 3: Profile Selector Component
4. Task 4: Runtime Status Display
5. Task 5: Configuration Viewer

**Timeline:** 2-3 days  
**Output:** Reusable components ready for integration

### Phase 3B: Integration (Tasks 6-9)
**Goal:** Integrate components into existing UI

6. Task 6: Project Builder Integration
7. Task 7: SDLC Dashboard Integration
8. Task 8: Settings Page Enhancement
9. Task 9: Model Settings Integration

**Timeline:** 2-3 days  
**Output:** Complete UI integration

### Phase 3C: Testing & Documentation (Task 10)
**Goal:** Ensure quality and document

10. Task 10: Testing & Documentation

**Timeline:** 1-2 days  
**Output:** Production-ready Phase 3

**Total Timeline:** 5-8 days

---

## Technical Decisions

### 1. Component Architecture
**Decision:** Build standalone, reusable components  
**Benefit:** Easy to test, maintain, and reuse

### 2. State Management
**Decision:** Use React hooks (useState, useEffect)  
**Benefit:** Simple, consistent with existing code

### 3. API Integration
**Decision:** Centralized API client module  
**Benefit:** Single source of truth, easy to mock

### 4. Error Handling
**Decision:** Graceful degradation with user feedback  
**Benefit:** Better UX, clear error messages

### 5. Testing Strategy
**Decision:** Component tests + integration tests  
**Benefit:** Confidence in correctness, catch regressions

### 6. Documentation
**Decision:** User guides + developer guides  
**Benefit:** Easy onboarding, maintainability

---

## User Impact

### Immediate Benefits
✅ **Runtime Selection:** Choose AI provider per stage/task  
✅ **Execution Profiles:** Quick switch between profiles  
✅ **Status Visibility:** See runtime availability  
✅ **Configuration Control:** Fine-grained control over execution  
✅ **Better UX:** Clear, intuitive interface

### User Workflows

#### Workflow 1: Create Project with Profile
```
1. Open Project Builder
2. Fill project details
3. Select execution profile (e.g., "Fast")
4. (Optional) Override runtime for specific stages
5. Review configuration
6. Create project
```

#### Workflow 2: Switch Profile for Existing Project
```
1. Open SDLC Dashboard
2. Click profile dropdown
3. Select new profile (e.g., "Accurate")
4. Click "Apply"
5. Confirm changes
6. Runtimes updated
```

#### Workflow 3: Check Runtime Status
```
1. Open any dashboard
2. View runtime status widget
3. See availability for each runtime
4. Click refresh if needed
```

---

## Success Metrics

| Metric | Target | Verification |
|--------|--------|--------------|
| Component Tests Pass | 100% | npm test |
| Integration Tests Pass | 100% | npm test |
| Zero Regressions | Yes | Regression suite |
| Documentation Complete | Yes | Manual review |
| User Guides Ready | Yes | Manual review |
| All 8 APIs Integrated | Yes | Code review |
| All 10 Tasks Complete | Yes | Checklist |

---

## Risks & Mitigation

### Risk 1: Breaking Existing Features
**Mitigation:** 
- Incremental integration
- Regression testing after each task
- Code reviews

### Risk 2: API Errors
**Mitigation:**
- Comprehensive error handling
- Graceful degradation
- User-friendly error messages

### Risk 3: Performance Issues
**Mitigation:**
- Lazy loading
- Caching runtime data
- Throttled API calls

### Risk 4: UX Complexity
**Mitigation:**
- Simple, intuitive design
- Tooltips and help text
- User testing

---

## Dependencies

### Phase 2 (Complete) ✅
- Runtime adapters implemented
- Runtime registry working
- Configuration resolver working
- Execution profiles defined
- REST API endpoints functional

### Frontend (Current)
- React application running
- Existing dashboards working
- API client exists
- Component library available

### External
- Backend server running
- Runtimes installed (Codex/Claude/Ollama)
- Node.js 18+
- React 18+

---

## Post-Phase 3

### Immediate Next Steps
1. User acceptance testing
2. Bug fixes and polish
3. Performance optimization
4. User documentation finalization

### Future Enhancements (Phase 4+)
1. Custom execution profiles
2. Runtime plugins
3. Cost tracking
4. Performance metrics
5. Automatic failover
6. Runtime comparison

---

## Conclusion

Phase 3 connects the powerful Phase 2 backend to an intuitive frontend interface. Users will be able to:

- **Choose** AI providers for each stage
- **Switch** execution profiles quickly
- **See** runtime status at a glance
- **Control** configuration hierarchy
- **Create** projects with the right profile

The implementation is **incremental**, **testable**, and **low-risk**. Each task builds on the previous, with clear success criteria and testing requirements.

**Phase 3 is ready to begin.**

---

**Next Action:** Start Task 1 (API Client Integration)

---

## Related Documents

- **Phase 2 Complete:** `PHASE-2-COMPLETE.md`
- **Backend API:** `backend/app/main.py`
- **Runtime Adapters:** `backend/app/*_runtime_adapter.py`
- **Configuration Resolver:** `backend/app/config_resolver.py`
- **Execution Profiles:** `backend/app/execution_profiles.py`
- **Frontend README:** `frontend/README.md`

