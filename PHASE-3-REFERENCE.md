# Phase 3 Quick Reference Card

**Keep this handy while working on Phase 3!**

---

## 📄 Documents

| Document | Purpose |
|----------|---------|
| **PHASE-3-SUMMARY.md** | High-level overview, start here |
| **PHASE-3-PLAN.md** | Complete plan, all tasks, detailed specs |
| **PHASE-3-QUICKSTART.md** | Step-by-step Task 1 guide |
| **PHASE-3-ROADMAP.md** | Visual timeline, day-by-day plan |
| **PHASE-3-REFERENCE.md** | This quick reference |

---

## 🎯 10 Tasks at a Glance

| # | Task | Files | Priority | Time |
|---|------|-------|----------|------|
| 1 | API Client | `api_client.js` | ⭐ High | 0.5d |
| 2 | Runtime Selector | `runtime_selector.jsx` | ⭐ High | 1d |
| 3 | Profile Selector | `profile_selector.jsx` | ⭐ High | 1d |
| 4 | Runtime Status | `runtime_status.jsx` | 🟡 Med | 0.5d |
| 5 | Config Viewer | `config_viewer.jsx` | 🔵 Low | 0.5d |
| 6 | Project Builder | Modify `project_builder.jsx` | ⭐ High | 1d |
| 7 | SDLC Dashboard | Modify `sdlc_dashboard.jsx` | ⭐ High | 1d |
| 8 | Settings Page | `settings.jsx` | 🟡 Med | 0.5d |
| 9 | Model Settings | Modify `model_settings.jsx` | 🟡 Med | 0.5d |
| 10 | Testing & Docs | Various test files | ⭐ High | 2d |

---

## 🔌 Phase 2 API Endpoints

```javascript
// Runtime endpoints
GET    /api/execution/runtimes
GET    /api/execution/runtimes/:id
GET    /api/execution/runtimes/:id/validate
GET    /api/execution/providers/:id/runtimes
POST   /api/execution/resolve

// Profile endpoints
GET    /api/execution/profiles
GET    /api/execution/profiles/:id
POST   /api/execution/profiles/:id/apply
```

---

## 🧩 Component API Quick Reference

### RuntimeSelector
```jsx
<RuntimeSelector
  value={selectedRuntime}
  onChange={handleRuntimeChange}
  scope="project|stage|agent|task"
  disabled={false}
/>
```

### ProfileSelector
```jsx
<ProfileSelector
  project={project}
  onApply={handleProfileApply}
  disabled={false}
/>
```

### RuntimeStatus
```jsx
<RuntimeStatus
  autoRefresh={true}
  refreshInterval={30000}
/>
```

### ConfigViewer
```jsx
<ConfigViewer
  project={project}
  taskId={taskId}
  agentName={agentName}
  stageName={stageName}
/>
```

---

## 📦 Built-in Execution Profiles

| Profile | Provider | Model | Use Case |
|---------|----------|-------|----------|
| fast | Ollama | qwq:0.8b | Quick iterations |
| accurate | Anthropic | Claude | Important tasks |
| local-only | Ollama | qwq:4b | No cloud APIs |
| cost-effective | Ollama | qwq:4b | Minimize cost |
| development | Ollama | qwq:0.8b | Local dev |
| production | Anthropic | Claude | Production |
| balanced | Ollama | qwq:4b | Speed + quality |
| analysis-focused | Mixed | Various | High-quality analysis |

---

## 🚀 Common Commands

```powershell
# Start backend
cd c:\taskloom
.venv\Scripts\python.exe main.py

# Start frontend dev (with hot reload)
cd c:\taskloom\frontend
npm run dev

# Run all tests
npm test

# Run specific test
npm test api_client.test.js

# Run tests in watch mode
npm test -- --watch

# Build production
npm run build

# Verify Phase 2 (backend)
cd c:\taskloom\backend
..\..venv\Scripts\python.exe -m pytest test_phase2_integration.py -v
```

---

## 🧪 Testing Quick Reference

### Component Test Template
```javascript
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import MyComponent from './MyComponent.jsx';

describe('MyComponent', () => {
  it('renders correctly', () => {
    render(<MyComponent />);
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('handles user interaction', () => {
    const handleClick = vi.fn();
    render(<MyComponent onClick={handleClick} />);
    screen.getByRole('button').click();
    expect(handleClick).toHaveBeenCalled();
  });
});
```

### API Mock Template
```javascript
global.fetch = vi.fn();

beforeEach(() => {
  fetch.mockClear();
});

it('calls API correctly', async () => {
  fetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: 'value' })
  });

  const result = await API.getData();
  
  expect(fetch).toHaveBeenCalledWith('/api/endpoint');
  expect(result.data).toBe('value');
});
```

---

## 🎨 UI Component Pattern

```jsx
import React, { useState, useEffect } from 'react';
import { ExecutionAPI } from './api_client.js';

function MyComponent({ value, onChange }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const result = await ExecutionAPI.getSomething();
        setData(result);
        setError(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error}</div>;
  if (!data) return null;

  return (
    <div>
      {/* Your UI here */}
    </div>
  );
}

export default MyComponent;
```

---

## 🐛 Troubleshooting

### API Returns 404
**Solution:** Backend not running
```powershell
cd c:\taskloom
.venv\Scripts\python.exe main.py
```

### CORS Errors
**Solution:** Use Vite dev server (npm run dev)

### Tests Fail
**Solution:** Install test dependencies
```powershell
npm install --save-dev vitest @vitest/ui
```

### Component Not Updating
**Solution:** Check state management, useEffect dependencies

### Hot Reload Not Working
**Solution:** Restart Vite dev server

---

## 📁 File Locations

```
c:\taskloom\
├── PHASE-3-SUMMARY.md           ← Start here
├── PHASE-3-PLAN.md              ← Complete plan
├── PHASE-3-QUICKSTART.md        ← Task 1 guide
├── PHASE-3-ROADMAP.md           ← Visual timeline
├── PHASE-3-REFERENCE.md         ← This file
│
├── backend\
│   ├── app\
│   │   ├── main.py              ← API endpoints
│   │   ├── runtime_registry.py  ← Runtime management
│   │   ├── config_resolver.py   ← Config resolution
│   │   └── execution_profiles.py← Profile definitions
│   └── tests\
│       └── test_phase2_integration.py
│
└── frontend\
    ├── src\
    │   ├── api_client.js        ← Task 1 (create)
    │   ├── runtime_selector.jsx ← Task 2 (create)
    │   ├── profile_selector.jsx ← Task 3 (create)
    │   ├── runtime_status.jsx   ← Task 4 (create)
    │   ├── config_viewer.jsx    ← Task 5 (create)
    │   ├── project_builder.jsx  ← Task 6 (modify)
    │   ├── sdlc_dashboard.jsx   ← Task 7 (modify)
    │   └── model_settings.jsx   ← Task 9 (modify)
    └── tests\
        └── ...                  ← Task 10 (create)
```

---

## ✅ Daily Checklist

```
Day 1: Foundation Setup
[ ] Read Phase 3 docs
[ ] Verify Phase 2 working
[ ] Complete Task 1 (API Client)

Day 2: Core Components (Part 1)
[ ] Complete Task 2 (Runtime Selector)
[ ] Complete Task 3 (Profile Selector)

Day 3: Core Components (Part 2)
[ ] Complete Task 4 (Runtime Status)
[ ] Complete Task 5 (Config Viewer)
[ ] ✅ Milestone 1: Foundation Complete

Day 4: Integration (Part 1)
[ ] Complete Task 6 (Project Builder)

Day 5: Integration (Part 2)
[ ] Complete Task 7 (SDLC Dashboard)

Day 6: Integration (Part 3)
[ ] Complete Task 8 (Settings Page)
[ ] Complete Task 9 (Model Settings)
[ ] ✅ Milestone 2: Integration Complete

Day 7: Testing
[ ] Run all tests
[ ] Fix failing tests
[ ] Regression testing

Day 8: Documentation & Polish
[ ] Write documentation
[ ] Final polish
[ ] ✅ Milestone 3: Phase 3 Complete!
```

---

## 🎓 Learning Resources

**React Hooks:**
- useState: State management
- useEffect: Side effects (API calls)
- useCallback: Memoize functions
- useMemo: Memoize values

**Vitest (Testing):**
- describe: Test suite
- it/test: Individual test
- expect: Assertions
- vi.fn(): Mock functions
- beforeEach: Setup

**Radix UI (Components):**
- Already used in TaskLoom
- Check existing components for patterns

---

## 💡 Tips

1. **Start Small:** Complete Task 1 fully before Task 2
2. **Test Early:** Write tests as you code
3. **Use Console:** Browser console for quick API tests
4. **Check Backend:** Verify Phase 2 APIs work first
5. **Follow Patterns:** Match existing component style
6. **Ask Questions:** Review docs when stuck
7. **Git Commits:** Commit after each task
8. **Take Breaks:** Don't rush, stay focused

---

## 🎯 Success Criteria Checklist

```
Phase 3A: Foundation (Days 1-3)
[ ] API client working
[ ] All 5 components built
[ ] Component tests pass
[ ] Manual testing successful

Phase 3B: Integration (Days 4-6)
[ ] Project Builder enhanced
[ ] SDLC Dashboard enhanced
[ ] Settings Page enhanced
[ ] Model Settings enhanced
[ ] Integration tests pass
[ ] No regressions

Phase 3C: Testing & Docs (Days 7-8)
[ ] 100% test pass rate
[ ] User guides complete
[ ] Developer guides complete
[ ] Code clean and documented

✅ Phase 3 Complete!
```

---

## 🚀 Next Action

**Now:** Open `PHASE-3-QUICKSTART.md` and start Task 1!

**Keep This File Open:** Refer to it throughout Phase 3

---

**Good luck! You've got this!** 💪

