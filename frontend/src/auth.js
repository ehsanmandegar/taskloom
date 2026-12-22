import { t } from './i18n.ts';
const API = import.meta.env?.VITE_API_URL || '';
const SESSION_KEY = 'taskloom.session.v1';

export function loadSession() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return value && typeof value === 'object' && value.token ? value : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // A private browsing session may reject storage; the in-memory session still works until reload.
  }
  return session;
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem('taskloom.reviewerToken');
    sessionStorage.removeItem('taskloom.adminToken');
    sessionStorage.removeItem('taskloom.adminUser');
  } catch {
    // ignore
  }
}

export async function revokeSession(session) {
  if (!session?.token) return;
  try {
    await fetch(`${API}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
    });
  } catch {
    // Local storage is not written for denied logins, so the token is simply discarded.
  }
}

export function authHeaders(extra = {}) {
  const headers = { ...extra };
  const session = loadSession();
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  return headers;
}

export async function authFetch(path, options = {}) {
  const headers = authHeaders(options.headers || {});
  return fetch(`${API}${path}`, { ...options, headers });
}

export async function authJson(path, options = {}) {
  const response = await authFetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.detail;
    if (typeof detail === 'string') throw new Error(detail);
    if (Array.isArray(detail)) throw new Error(detail.map(item => item?.msg || t('auth_invalid_value')).join(' | '));
    throw new Error(`HTTP ${response.status}`);
  }
  return data;
}

export function isTeamAdmin(session = loadSession()) {
  if (!session) return false;
  if (session.user?.is_super_admin) return true;
  return (session.memberships || []).some(item => item.is_active !== false && item.membership_role === 'team_admin');
}

export function isSuperAdmin(session = loadSession()) {
  return Boolean(session?.user?.is_super_admin);
}

export function hasAnyPermission(session, permission) {
  if (!session) return false;
  if (isSuperAdmin(session) || isTeamAdmin(session)) return true;
  return (session.access || []).some(row => (row.permissions || []).includes(permission));
}

export function canAccessProject(session, projectId) {
  if (!session || !projectId) return false;
  return hasPermission(session, 'sdlc.view', { projectId, anyStage: true });
}

export function hasPermission(session, permission, { projectId = null, stageId = null, anyStage = false } = {}) {
  if (!session) return false;
  if (isSuperAdmin(session)) return true;
  const memberships = (session.memberships || []).filter(item => item?.is_active !== false);
  const access = session.access || [];
  const stageMatches = row => (
    anyStage || (stageId ? row.stage_id == null || row.stage_id === stageId : row.stage_id == null)
  );
  if (projectId) {
    if ((session.team_admin_projects || []).includes(projectId)) return true;
    const membership = memberships.find(item =>
      (session.team_projects?.[item.team_id] || []).includes(projectId));
    if (!membership) return false;
    return access.some(row =>
      row.team_id === membership.team_id
      && (row.permissions || []).includes(permission)
      && (row.project_id == null || row.project_id === projectId)
      && stageMatches(row)
    );
  }
  if (memberships.some(item => item?.membership_role === 'team_admin')) return true;
  return access.some(row =>
    row.project_id == null
    && (row.permissions || []).includes(permission)
    && stageMatches(row)
  );
}
