import { authHeaders } from './auth.js';
import { t, tf } from './i18n.ts';
import { storedAdminHeaders } from './releases.js';

const API = import.meta.env?.VITE_API_URL || '';

async function integrationRequest(provider, name, path, options) {
  const response = await fetch(`${API}/api/integrations/${provider}${path}`, {
    ...options, headers: authHeaders({ ...storedAdminHeaders(), ...options.headers }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : tf('gitlab_connection_error', name, response.status));
  return data;
}

export function gitlabRequest(path = '', options = {}) {
  return integrationRequest('gitlab', 'GitLab', path, options);
}

export function githubRequest(path = '', options = {}) {
  return integrationRequest('github', 'GitHub', path, options);
}

export function gitlabRepositorySelection(project, instance, { install = true } = {}) {
  return {
    provider: 'gitlab', mode: 'existing', gitlab_url: instance,
    gitlab_project_id: project.id, url: project.url, name: project.path_with_namespace,
    default_branch: project.default_branch || 'main', github_token: '', clear_token: false,
    prepare_on_save: true, install_on_prepare: install, start_after_prepare: false,
  };
}
