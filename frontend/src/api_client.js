import { authHeaders } from './auth.js';
/**
 * API Client for Phase 2 Execution APIs
 * Provides methods to interact with runtime and profile endpoints
 */

import { t } from './i18n.ts';

const API_BASE = '/api/execution';

/**
 * Handle API errors consistently
 */
async function handleResponse(response) {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: t('api_unknown_error') }));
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
      headers: authHeaders({ 'Content-Type': 'application/json' }),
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
  async applyProfile(profileId, project, options = {}) {
    const projectId = typeof project === 'string' ? project : (project && project.id);
    const response = await fetch(`${API_BASE}/profiles/${profileId}/apply`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ project_id: projectId, project, ...options })
    });
    return handleResponse(response);
  }
};

// Combined export
export const ExecutionAPI = {
  async previewConfiguration(draft, signal) {
    const response = await fetch(`${API_BASE}/preview`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(draft),
      signal
    });
    return handleResponse(response);
  },

  ...RuntimeAPI,
  ...ProfileAPI
};
