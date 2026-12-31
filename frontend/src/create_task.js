// API client for the independent Create Task flow (project -> Jira -> analyst -> pipeline).

import { storedAdminHeaders } from './releases.js';
import { authHeaders } from './auth.js';
import { t } from './i18n';

const API = import.meta.env.VITE_API_URL || '';

export function apiError(detail, fallback) {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    return detail
      .map(item => {
        const field = Array.isArray(item?.loc) ? item.loc.slice(1).join(' / ') : t('main_input_field');
        return `${field}: ${item?.msg || t('main_invalid_value')}`;
      })
      .join(' | ') || fallback;
  }
  if (typeof detail?.message === 'string') return detail.message;
  return fallback;
}

async function read(response, fallback) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) throw new Error(apiError(data?.detail, fallback));
  return data;
}

function json(method, body, admin = true) {
  return {
    method,
    headers: authHeaders(admin ? storedAdminHeaders() : { 'Content-Type': 'application/json' }),
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export const taskDiscoveryApi = {
  async projects() {
    const response = await fetch(`${API}/api/task-discovery/projects`, { headers: authHeaders() });
    const rows = await read(response, t('create_task_err_load_projects'));
    return Array.isArray(rows) ? rows.filter(project => project.enabled && project.sdlc_enabled) : [];
  },

  async combos(force = false) {
    const response = await fetch(`${API}/api/execution/combo-models${force ? '?force=1' : ''}`, { headers: authHeaders() });
    return read(response, t('create_task_err_load_combos'));
  },

  async jiraStatus(verify = false) {
    const query = verify ? '?verify=true' : '';
    return read(await fetch(`${API}/api/integrations/jira${query}`, { headers: authHeaders() }), t('create_task_err_jira_connection_read'));
  },

  async connectJira({ url, auth_mode, username, secret }) {
    return read(await fetch(`${API}/api/integrations/jira`, json('PUT', { url, auth_mode, username, secret })), t('create_task_err_jira_connection_failed'));
  },

  async jiraProjects(search = '') {
    const params = new URLSearchParams({ search });
    return read(await fetch(`${API}/api/integrations/jira/projects?${params}`, { headers: authHeaders() }), t('create_task_err_load_jira_projects'));
  },

  async jiraIssueTypes(projectKey) {
    return read(
      await fetch(`${API}/api/integrations/jira/projects/${encodeURIComponent(projectKey)}/issue-types`, { headers: authHeaders() }),
      t('create_task_err_load_jira_issue_types'),
    );
  },

  async jiraIssues(query = '') {
    const params = new URLSearchParams({ query, max_results: '25' });
    return read(await fetch(`${API}/api/integrations/jira/issues?${params}`, { headers: authHeaders() }), t('create_task_err_search_jira_issues'));
  },

  async projectSources(projectId) {
    return read(
      await fetch(`${API}/api/task-discovery/projects/${encodeURIComponent(projectId)}/sources`, { headers: authHeaders() }),
      t('create_task_err_load_sources'),
    );
  },

  async createSession({ project_id, priority, initial_request = '', knowledge_sources = [] }) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions`, json('POST', { project_id, priority, initial_request, knowledge_sources })),
      t('create_task_err_start_session'),
    );
  },

  async history(projectId, archived = false) {
    const query = new URLSearchParams({ project_id: projectId });
    if (archived) query.set('archived', 'true');
    return read(await fetch(`${API}/api/task-discovery/sessions?${query}`, { headers: authHeaders() }), t('create_task_err_load_session'));
  },

  async setArchived(sessionId, archived) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${encodeURIComponent(sessionId)}/archive`, json('PUT', { archived }, false)),
      t('discovery_archive_failed'),
    );
  },

  async session(sessionId) {
    return read(await fetch(`${API}/api/task-discovery/sessions/${sessionId}`, { headers: authHeaders() }), t('create_task_err_load_session'));
  },

  async selectJiraIssue(sessionId, key) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/jira/select`, json('POST', { key })),
      t('create_task_err_select_jira_issue'),
    );
  },

  async useNewJiraIssue(sessionId, body) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/jira/new`, json('POST', body)),
      t('create_task_err_continue_jira'),
    );
  },

  async skipJira(sessionId) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/jira/skip`, json('POST', {})),
      t('create_task_err_skip_jira'),
    );
  },

  async selectRunner(sessionId, body) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/runner`, json('POST', body)),
      t('create_task_err_attach_runner'),
    );
  },

  async startChat(sessionId) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/chat/start`, json('POST', {})),
      t('create_task_err_analyst_open'),
    );
  },

  async transcribe(sessionId, audio, signal) {
    if (audio.size > 10 * 1024 * 1024) throw Error('voice_size');
    const types = {wav:'audio/wav', mp3:'audio/mpeg', m4a:'audio/mp4', mp4:'audio/mp4', webm:'audio/webm', ogg:'audio/ogg'};
    const mime = types[audio.name?.split('.').pop().toLowerCase()] || audio.type;
    const headers = authHeaders({...storedAdminHeaders(), 'Content-Type': mime});
    const response = await fetch(API + '/api/task-discovery/sessions/' + encodeURIComponent(sessionId) + '/transcribe',
      {method: 'POST', headers, body: audio, signal});
    const data = await response.json();
    if (!response.ok) throw Error(/^voice_[a-z]+$/.test(data.detail) ? data.detail : 'voice_failed');
    return data.text;
  },

  async speak(sessionId, text, signal) {
    const response = await fetch(API + '/api/task-discovery/sessions/' + encodeURIComponent(sessionId) + '/speech',
      {...json('POST', {text}), signal});
    if (!response.ok) {
      const {detail} = await response.json();
      throw Error(/^voice_[a-z]+$/.test(detail) ? detail : 'voice_playback');
    }
    return response.arrayBuffer();
  },

  async chat(sessionId, message) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/chat`, json('POST', { message })),
      t('create_task_err_analyst_no_answer'),
    );
  },

  async finalize(sessionId) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/final`, json('POST', {})),
      t('create_task_err_generate_task'),
    );
  },

  async updateDraft(sessionId, { title, final_text }) {
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/draft`, json('PUT', { title, final_text })),
      t('create_task_err_save_task'),
    );
  },

  async approve(sessionId, options = {}) {
    const body = typeof options === 'boolean'
      ? { split_task: options }
      : { split_task: false, ...(options || {}) };
    return read(
      await fetch(`${API}/api/task-discovery/sessions/${sessionId}/approve`, json('POST', body)),
      t('create_task_err_create_issue'),
    );
  },
};
