/**
 * Presentation metadata for the runtime statuses returned by
 * GET /api/execution/runtimes (RuntimeStatus in backend/app/runtime_adapter.py).
 *
 * The helpers stay free of React and i18n imports so the runtime status panel,
 * the runtime selector, and node tests share one mapping.
 */

const STATUS_META = {
  available: { labelKey: 'runtime_available', icon: '✅', tone: 'ok' },
  not_installed: { labelKey: 'runtime_not_installed', icon: '❌', tone: 'missing' },
  not_configured: { labelKey: 'runtime_not_configured', icon: '⚠️', tone: 'warning' },
  version_incompatible: { labelKey: 'runtime_version_incompatible', icon: '⚠️', tone: 'warning' },
  error: { labelKey: 'runtime_error', icon: '⚠️', tone: 'warning' },
  unavailable: { labelKey: 'runtime_unavailable', icon: '⚠️', tone: 'warning' },
};

const UNKNOWN_META = { labelKey: 'unknown', icon: '❓', tone: 'warning' };

const TONE_COLORS = {
  ok: {
    badge: { background: '#22c55e', color: '#fff' },
    pill: { background: '#d1fae5', color: '#065f46' },
    row: { background: '#f0fdf4', border: '1px solid #bbf7d0' },
  },
  missing: {
    badge: { background: '#ef4444', color: '#fff' },
    pill: { background: '#fee2e2', color: '#dc2626' },
    row: { background: '#fef2f2', border: '1px solid #fecaca' },
  },
  warning: {
    badge: { background: '#f59e0b', color: '#fff' },
    pill: { background: '#fef3c7', color: '#92400e' },
    row: { background: '#fffbeb', border: '1px solid #fde68a' },
  },
};

export function runtimeStatusMeta(status) {
  return STATUS_META[status] || UNKNOWN_META;
}

export function runtimeStatusLabelKey(status) {
  return runtimeStatusMeta(status).labelKey;
}

export function runtimeStatusIcon(status) {
  return runtimeStatusMeta(status).icon;
}

export function runtimeStatusTone(status) {
  return runtimeStatusMeta(status).tone;
}

export function runtimeStatusColors(status) {
  return TONE_COLORS[runtimeStatusTone(status)] || TONE_COLORS.warning;
}

export function displayableRuntimeVersion(version) {
  if (version === null || version === undefined) {
    return '';
  }
  const text = String(version).trim();
  if (!text || text.toLowerCase() === 'unknown') {
    return '';
  }
  return text;
}
