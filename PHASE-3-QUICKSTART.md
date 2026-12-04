# Phase 3 Quick Start Guide

**Get started with Phase 3 Frontend Integration**

---

## 🎯 Goal

Connect Phase 2's backend APIs (runtime adapters, profiles, configuration) to the TaskLoom frontend UI.

---

## 📋 Prerequisites

Before starting Phase 3, verify:

✅ **Phase 2 Complete:**
```powershell
# Verify backend APIs are working
cd c:\taskloom\backend
..\..venv\Scripts\python.exe -m pytest test_phase2_integration.py -v
```

✅ **Frontend Running:**
```powershell
cd c:\taskloom\frontend
npm install
npm run dev
# Should open on http://localhost:5173
```

✅ **Backend Running:**
```powershell
cd c:\taskloom
.venv\Scripts\python.exe main.py
# Should open on http://localhost:8003
```

---

## 🚀 Start Here: Task 1 - API Client

### Step 1: Create API Client Module

Create `frontend/src/api_client.js`:

```javascript
/**
 * API Client for Phase 2 Execution APIs
 * Provides methods to interact with runtime and profile endpoints
 */

const API_BASE = '/api/execution';

/**
 * Handle API errors consistently
 */
async function handleResponse(response) {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || `HTTP ${response.status}`);
  }
  return await response.json();
}

/**
 * Runtime Management APIs
 */
export const RuntimeAPI = {
  /**
   * Get all available runtimes
   * @returns {Promise<Array>} List of runtime info objects
   */
  async getRuntimes() {
    const response = await fetch(`${API_BASE}/runtimes`);
    return handleResponse(response);
  },

  /**
   * Get specific runtime details
   * @param {string} runtimeId - Runtime identifier (e.g., 'codex', 'claude', 'ollama')
   * @returns {Promise<Object>} Runtime info
   */
  async getRuntime(runtimeId) {
    const response = await fetch(`${API_BASE}/runtimes/${runtimeId}`);
    return handleResponse(response);
  },

  /**
   * Validate runtime availability
   * @param {string} runtimeId - Runtime identifier
   * @returns {Promise<Object>} Validation result with available, message
   */
  async validateRuntime(runtimeId) {
    const response = await fetch(`${API_BASE}/runtimes/${runtimeId}/validate`);
    return handleResponse(response);
  },

  /**
   * Get runtimes for specific provider
   * @param {string} providerId - Provider identifier (e.g., 'openai', 'anthropic', 'ollama')
   * @returns {Promise<Array>} List of runtimes for that provider
   */
  async getProviderRuntimes(providerId) {
    const response = await fetch(`${API_BASE}/providers/${providerId}/runtimes`);
    return handleResponse(response);
  },

  /**
   * Resolve configuration for project/task/agent/stage
   * @param {Object} project - Project configuration
   * @param {string} [taskId] - Optional task ID
   * @param {string} [agentName] - Optional agent name
   * @param {string} [stageName] - Optional stage name
   * @returns {Promise<Object>} Resolved configuration with hierarchy
   */
  async resolveConfiguration(project, taskId = null, agentName = null, stageName = null) {
    const response = await fetch(`${API_BASE}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project,
        task_id: taskId,
        agent_name: agentName,
        stage_name: stageName
      })
    });
    return handleResponse(response);
  }
};

/**
 * Profile Management APIs
 */
export const ProfileAPI = {
  /**
   * Get all execution profiles
   * @returns {Promise<Array>} List of profile info objects
   */
  async getProfiles() {
    const response = await fetch(`${API_BASE}/profiles`);
    return handleResponse(response);
  },

  /**
   * Get specific profile details
   * @param {string} profileId - Profile identifier (e.g., 'fast', 'accurate', 'local-only')
   * @returns {Promise<Object>} Profile details
   */
  async getProfile(profileId) {
    const response = await fetch(`${API_BASE}/profiles/${profileId}`);
    return handleResponse(response);
  },

  /**
   * Apply profile to project
   * @param {string} profileId - Profile identifier
   * @param {Object} project - Project configuration to update
   * @returns {Promise<Object>} Updated project configuration
   */
  async applyProfile(profileId, project) {
    const response = await fetch(`${API_BASE}/profiles/${profileId}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project })
    });
    return handleResponse(response);
  }
};

// Combined export
export const ExecutionAPI = {
  ...RuntimeAPI,
  ...ProfileAPI
};
```

### Step 2: Test API Client

Create `frontend/src/api_client.test.js`:

```javascript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RuntimeAPI, ProfileAPI } from './api_client.js';

// Mock fetch globally
global.fetch = vi.fn();

describe('RuntimeAPI', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  it('getRuntimes should fetch all runtimes', async () => {
    const mockRuntimes = [
      { id: 'codex', provider: 'openai', available: true },
      { id: 'claude', provider: 'anthropic', available: true }
    ];
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockRuntimes
    });

    const runtimes = await RuntimeAPI.getRuntimes();
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/runtimes');
    expect(runtimes).toEqual(mockRuntimes);
  });

  it('validateRuntime should check availability', async () => {
    const mockValidation = {
      runtime_id: 'ollama',
      available: true,
      message: 'Ollama is available'
    };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockValidation
    });

    const result = await RuntimeAPI.validateRuntime('ollama');
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/runtimes/ollama/validate');
    expect(result.available).toBe(true);
  });

  it('should handle API errors', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ detail: 'Runtime not found' })
    });

    await expect(RuntimeAPI.getRuntime('invalid')).rejects.toThrow('Runtime not found');
  });
});

describe('ProfileAPI', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  it('getProfiles should fetch all profiles', async () => {
    const mockProfiles = [
      { id: 'fast', name: 'Fast', description: 'Quick iterations' },
      { id: 'accurate', name: 'Accurate', description: 'High quality' }
    ];
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockProfiles
    });

    const profiles = await ProfileAPI.getProfiles();
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/profiles');
    expect(profiles).toEqual(mockProfiles);
  });

  it('applyProfile should update project', async () => {
    const mockProject = { name: 'TestProject' };
    const mockUpdated = { ...mockProject, profile: 'fast' };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockUpdated
    });

    const result = await ProfileAPI.applyProfile('fast', mockProject);
    
    expect(fetch).toHaveBeenCalledWith(
      '/api/execution/profiles/fast/apply',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ project: mockProject })
      })
    );
    expect(result.profile).toBe('fast');
  });
});
```

### Step 3: Run Tests

```powershell
cd c:\taskloom\frontend
npm test api_client.test.js
```

**Expected:** All tests pass ✅

### Step 4: Manual Test in Console

Open browser console on http://localhost:5173:

```javascript
import { ExecutionAPI } from './src/api_client.js';

// Test 1: Get all runtimes
const runtimes = await ExecutionAPI.getRuntimes();
console.log('Runtimes:', runtimes);

// Test 2: Get profiles
const profiles = await ExecutionAPI.getProfiles();
console.log('Profiles:', profiles);

// Test 3: Validate Ollama
const validation = await ExecutionAPI.validateRuntime('ollama');
console.log('Ollama available:', validation.available);
```

**Expected:** Console shows runtime and profile data ✅

---

## ✅ Task 1 Complete Checklist

- [ ] Created `frontend/src/api_client.js`
- [ ] Created `frontend/src/api_client.test.js`
- [ ] All tests pass (`npm test`)
- [ ] Manual console test successful
- [ ] Code reviewed and clean

---

## 🎯 Next: Task 2 - Runtime Selector

After completing Task 1, move to Task 2: Create the Runtime Selector component.

See `PHASE-3-PLAN.md` Task 2 for detailed requirements.

---

## 📚 Resources

- **Phase 3 Plan:** `PHASE-3-PLAN.md` - Complete plan with all tasks
- **Phase 2 Summary:** `PHASE-2-COMPLETE.md` - Backend implementation details
- **Backend API:** `backend/app/main.py` - API endpoint definitions
- **Frontend README:** `frontend/README.md` - Frontend architecture

---

## 🆘 Troubleshooting

### API Returns 404
**Problem:** Backend not running or wrong URL  
**Solution:** 
```powershell
cd c:\taskloom
.venv\Scripts\python.exe main.py
```

### CORS Errors
**Problem:** Frontend and backend on different origins  
**Solution:** Use Vite dev server (npm run dev) which proxies API requests

### Tests Fail
**Problem:** Missing test dependencies  
**Solution:**
```powershell
cd c:\taskloom\frontend
npm install --save-dev vitest @vitest/ui
```

---

## 💡 Tips

1. **Start Small:** Complete Task 1 fully before moving to Task 2
2. **Test Early:** Write tests as you go, not at the end
3. **Use Console:** Browser console is great for quick API tests
4. **Check Backend:** Verify Phase 2 APIs work before frontend integration
5. **Ask Questions:** If stuck, refer to Phase 2 docs or ask for help

---

## 🎉 Ready to Start!

You have everything you need to begin Task 1. Follow the steps above, complete the checklist, and move on to Task 2.

**Good luck!** 🚀

