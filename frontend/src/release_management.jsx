import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import {authHeaders} from './auth.js';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, GitBranch, GitMerge, Package, RefreshCw, Search, XCircle} from 'lucide-react';
import './release_management.css';
import {confirmDialog} from './ui.jsx';
import { t, tf, getLanguage } from "./i18n";
import {
  adminHeaders, createBlocker, filterTasks, gitIntegrationSummary, pruneSelection, releaseActions,
  releaseStatusLabel, releaseStatusTone, shortSha, toggleSelection,
} from './releases.js';

const API = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'taskloom.adminToken';
const USER_KEY = 'taskloom.adminUser';

function remember(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode: keep going */ } }
function recall(key) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } }

async function call(path, {method = 'GET', body, token, user} = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: authHeaders(adminHeaders(token, user)),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : Array.isArray(data.detail) ? data.detail.map(item => item.msg).join('; ') : '';
    throw new Error(detail || t('release_error_server').replace('{status}', response.status));
  }
  return data;
}

const formatDate = value => (value ? new Date(value).toLocaleString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US') : '—');
const localizeWarning = message => (/^No validation command is configured/i.test(message || '')
  ? t('release_validation_no_command_warning') : message);
const Badge = ({tone, children}) => <span className={`rm-badge rm-${tone}`}>{children}</span>;
const Sha = ({value}) => <code className="rm-sha" dir="ltr" title={value}>{shortSha(value) || '—'}</code>;

/** Git facts of one task in one repository, shown in task details (DWS and SDLC share it). */
export function GitPanel({taskId, repoPath = '', branch = '', baseBranch = 'sandbox', commitSha = '', integration}) {
  const [releases, setReleases] = useState([]);
  const [loadedTask, setLoadedTask] = useState(null);
  useEffect(() => {
    let cancelled = false;
    if (!taskId) return undefined;
    call(`/api/releases/by-task/${encodeURIComponent(taskId)}`).then(items => { if (!cancelled) setReleases(items); }).catch(() => { if (!cancelled) setReleases([]); })
      .finally(() => { if (!cancelled) setLoadedTask(taskId); });
    return () => { cancelled = true; };
  }, [taskId, integration?.merge_commit_sha, integration?.status]);
  const summary = gitIntegrationSummary(integration);
  const latest = integration?.merge_commit_sha || '';
  return (
    <section className="rm-git-panel" aria-label={t('release_git_panel_title')}>
      <h4><GitBranch size={14} /> Git <Badge tone={summary.tone}>{summary.label}</Badge></h4>
      <dl>
        <dt>{t('release_task_id')}</dt><dd dir="ltr">{taskId}</dd>
        <dt>{t('release_repository')}</dt><dd dir="ltr">{repoPath || '—'}</dd>
        <dt>{t('release_task_branch')}</dt><dd dir="ltr"><code>{branch || '—'}</code></dd>
        <dt>{t('release_base_branch')}</dt><dd dir="ltr"><code>{baseBranch}</code></dd>
        <dt>{t('release_last_commit')}</dt><dd><Sha value={integration?.merged_branch_head || commitSha} /></dd>
        <dt>{t('release_merge_develop')}</dt><dd>{integration?.merged_into_develop ? <>{t('release_merge_yes').replace('{sha}', '').replace('{date}', '')} <Sha value={latest} />{t('separator_comma')} {formatDate(integration.merged_at)}</> : t('release_merge_no')}</dd>
        <dt>{t('release_versions')}</dt>
        <dd>{taskId && loadedTask !== taskId ? <Skeleton variant="field" /> : releases.length ? releases.map(item => <Badge key={item.id} tone={releaseStatusTone(item.status)}>{item.version} · {releaseStatusLabel(item.status)}</Badge>) : '—'}</dd>
      </dl>
      {integration?.error && <p className="rm-error" role="alert">{integration.error}</p>}
      {integration?.conflicts?.length > 0 && <p className="rm-error">{t('release_conflicts').replace('{files}', integration.conflicts.join(', '))}</p>}
    </section>
  );
}

export default function ReleaseManagement() {
  const [token, setToken] = useState(() => recall(TOKEN_KEY));
  const [user, setUser] = useState(() => recall(USER_KEY));
  const [repositories, setRepositories] = useState([]);
  const [repositoryId, setRepositoryId] = useState('');
  const [rows, setRows] = useState([]);
  const [releases, setReleases] = useState([]);
  const [openId, setOpenId] = useState('');
  const [version, setVersion] = useState('');
  const [selected, setSelected] = useState([]);
  const [reviewing, setReviewing] = useState(false);
  const [filters, setFilters] = useState({q: '', workflow: '', status: '', eligibleOnly: true});
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const credentials = {token, user};
  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [repos, tasks, history] = await Promise.all([
        call('/api/releases/repositories'),
        call(`/api/releases/eligible-tasks${repositoryId ? `?repository_id=${encodeURIComponent(repositoryId)}` : ''}`),
        call('/api/releases'),
      ]);
      setRepositories(repos);
      setRows(tasks);
      setReleases(history);
      setSelected(current => pruneSelection(current, tasks));
      setRepositoryId(current => current || repos[0]?.id || '');
      if (!quiet) setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [repositoryId]);

  useEffect(() => { refresh(); }, [refresh]);
  useLive('releases sdlc projects tasks', () => refresh(true));

  const visibleRows = useMemo(() => filterTasks(rows, filters), [rows, filters]);
  const workflows = useMemo(() => [...new Set(rows.map(row => row.workflow))].sort(), [rows]);
  const taskStatuses = useMemo(() => [...new Set(rows.map(row => row.status))].filter(Boolean).sort(), [rows]);
  const chosen = rows.filter(row => selected.includes(row.task_id));
  const blocker = createBlocker({repositoryId, version, selected});
  const open = releases.find(release => release.id === openId);

  async function act(label, path, body, success) {
    setBusy(label); setError(''); setNotice('');
    try {
      const result = await call(path, {method: 'POST', body, ...credentials});
      setNotice(success(result));
      await refresh(true);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy('');
    }
  }

  async function createRelease() {
    const created = await act('create', '/api/releases', {version: version.trim(), repository_id: repositoryId, task_ids: selected, start: true},
      result => t('release_created_message').replace('{version}', result.version).replace('{branch}', result.release_branch));
    if (created) { setOpenId(created.id); setSelected([]); setVersion(''); setReviewing(false); }
  }

  async function approve(release) {
    const ids = release.tasks.map(task => task.task_id).join(', ');
    const question = t('release_approve_confirm').replace('{version}', release.version)
      .replace('{tasks}', ids).replace('{branch}', release.target_branch);
    if (!await confirmDialog(question)) return;
    act('approve', `/api/releases/${release.id}/approve`, null, () => t('release_approved_message').replace('{version}', release.version).replace('{branch}', release.target_branch));
  }

  const saveToken = value => { setToken(value); remember(TOKEN_KEY, value); };
  const saveUser = value => { setUser(value); remember(USER_KEY, value); };

  return (
    <main className="dashboard-page rm" aria-label={t('release_management_title')}>
      <header className="page-hero">
        <div className="page-hero-main">
          <div className="page-hero-meta">
            <span className="page-hero-kicker">{t('release_kicker')}</span>
            <span className="page-hero-pill"><Package size={12} aria-hidden="true" />{t('release_management_title')}</span>
          </div>
          <h1>{t('release_management_title')}</h1>
          <p>{t('release_management_description')}</p>
        </div>
        <div className="page-heading-actions">
          <button type="button" className="dashboard-refresh" onClick={() => refresh()} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} />{loading ? t('release_refreshing') : t('release_refresh')}</button>
        </div>
      </header>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {notice && <p className="rm-notice" role="status">{notice}</p>}

      <details className="rm-card rm-auth">
        <summary>{t('release_admin_identity')}</summary>
        <div className="rm-form-row">
          <label>{t('release_admin_name')}<input value={user} onChange={event => saveUser(event.target.value)} placeholder="admin" autoComplete="off" /></label>
          <label>{t('release_admin_token')}<small>{t('release_admin_token_hint')}</small><input type="password" dir="ltr" value={token} onChange={event => saveToken(event.target.value)} autoComplete="off" /></label>
        </div>
      </details>

      {loading && !repositories.length ? <Skeleton variant="form" /> : <>
      <section className="rm-card" aria-label={t('release_create_new')}>
        <div className="rm-card-title"><Package size={17} /><h2>{t('release_create_new')}</h2></div>
        <div className="rm-form-row">
          <label>{t('repository')}<select value={repositoryId} onChange={event => { setRepositoryId(event.target.value); setSelected([]); }}>
              {repositories.length === 0 && <option value="">{t('release_no_repository')}</option>}
              {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.name} ({repo.tasks})</option>)}
            </select>
          </label>
          <label>{t('release_version_label')}<input dir="ltr" value={version} onChange={event => setVersion(event.target.value)} placeholder="1.0.1" aria-invalid={!!version && !!createBlocker({repositoryId: 'x', version, selected: ['x']})} /></label>
        </div>

        <div className="rm-filters" role="search">
          <label className="rm-search"><Search size={14} /><input value={filters.q} onChange={event => setFilters({...filters, q: event.target.value})} placeholder={t('release_search_placeholder')} aria-label={t('release_search_aria')} /></label>
          <select aria-label={t('workflow')} value={filters.workflow} onChange={event => setFilters({...filters, workflow: event.target.value})}>
            <option value="">{t('release_all_workflows')}</option>{workflows.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          <select aria-label={t('release_task_status')} value={filters.status} onChange={event => setFilters({...filters, status: event.target.value})}>
            <option value="">{t('release_all_statuses')}</option>{taskStatuses.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          <label className="rm-check"><input type="checkbox" checked={filters.eligibleOnly} onChange={event => setFilters({...filters, eligibleOnly: event.target.checked})} />{t('release_eligible_only')}</label>
        </div>

        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th></th><th>{t('table_header_id')}</th><th>{t('workflow')}</th><th>{t('table_header_title')}</th><th>{t('status')}</th><th>{t('release_table_col_pending')}</th><th>{t('releases')}</th></tr></thead>
            <tbody>
              {!loading && visibleRows.map(row => (
                <tr key={`${row.repository_id}:${row.task_id}`} className={row.eligible ? '' : 'rm-disabled'}>
                  <td><input type="checkbox" aria-label={tf('release_select_named', row.task_id)} checked={selected.includes(row.task_id)} disabled={!row.eligible} onChange={() => setSelected(toggleSelection(selected, row.task_id))} /></td>
                  <td dir="ltr"><code>{row.task_id}</code></td>
                  <td>{row.workflow}</td>
                  <td dir="auto">{row.title}</td>
                  <td>{row.status}</td>
                  <td>{row.eligible ? tf('release_merged_named', row.pending_merges.length) : <span title={row.reason}>{row.reason || '—'}</span>}</td>
                  <td>{row.releases.map(item => <Badge key={item.id} tone={releaseStatusTone(item.status)}>{item.version}</Badge>)}</td>
                </tr>
              ))}
              {loading ? <tr><td colSpan={7}><Skeleton variant="table" /></td></tr> : visibleRows.length === 0 && <tr><td colSpan={7} className="rm-empty">{rows.length ? t('release_table_no_tasks_filter') : t('release_table_no_tasks')}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="rm-actions">
          <span>{selected.length} {t('release_task_selected')}</span>
          <button type="button" className="rm-btn" disabled={!!blocker || !!busy} title={blocker} onClick={() => setReviewing(true)}>{t('release_review_button')}</button>
        </div>
        {blocker && <p className="rm-hint">{blocker}</p>}

        {reviewing && !blocker && (
          <div className="rm-review" role="region" aria-label={t('release_review_heading')}>
            <h3>{t('release_review_title')}</h3>
            <p>{t('release_version_prefix')} <b dir="ltr">{version.trim()}</b> {t('release_from_branch')} <code>sandbox</code> {t('release_created_from')} <code>develop</code> {t('release_into_branch')}</p>
            <ul>{chosen.map(row => <li key={row.task_id}><code dir="ltr">{row.task_id}</code> — {row.title} ({row.pending_merges.length} {t('release_merged_paren')}</li>)}</ul>
            <p>{t('release_review_note')}</p>
            <div className="rm-actions">
              <button type="button" className="rm-btn rm-primary" disabled={!!busy} onClick={createRelease}>{busy === 'create' ? t('release_starting') : t('release_start_button')}</button>
              <button type="button" className="rm-btn" disabled={!!busy} onClick={() => setReviewing(false)}>{t('back')}</button>
            </div>
          </div>
        )}
      </section>

      <section className="rm-card" aria-label={t('release_history_title')}>
        <div className="rm-card-title"><GitMerge size={17} /><h2>{t('release_history_title')}</h2></div>
        <div className="rm-table-wrap">
          <table className="rm-table">
            <thead><tr><th>{t('version')}</th><th>{t('status')}</th><th>{t('tasks')}</th><th>{t('release_history_col_creator')}</th><th>{t('release_history_col_created')}</th><th>{t('release_history_col_merge_commit')}</th></tr></thead>
            <tbody>
              {releases.map(release => (
                <tr key={release.id} className={`rm-row ${release.id === openId ? 'rm-open' : ''}`} onClick={() => setOpenId(release.id === openId ? '' : release.id)}>
                  <td dir="ltr"><button type="button" className="rm-link" aria-expanded={release.id === openId}>{release.version}</button></td>
                  <td><Badge tone={releaseStatusTone(release.status)}>{releaseStatusLabel(release.status)}</Badge></td>
                  <td dir="ltr">{release.tasks.map(task => task.task_id).join(', ')}</td>
                  <td>{release.created_by}</td>
                  <td>{formatDate(release.created_at)}</td>
                  <td><Sha value={release.merge_commit_sha} /></td>
                </tr>
              ))}
              {releases.length === 0 && <tr><td colSpan={6} className="rm-empty">{t('release_history_no_releases')}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      </>}
      {open && <ReleaseDetails release={open} busy={busy} onApprove={() => approve(open)}
        onAct={(label, action, success) => act(label, `/api/releases/${open.id}/${action}`, null, success)} />}
    </main>
  );
}

function ReleaseDetails({release, busy, onApprove, onAct}) {
  const actions = releaseActions(release);
  return (
    <section className="rm-card rm-details" aria-label={tf('release_details_named', release.version)}>
      <div className="rm-card-title">
        <Package size={17} /><h2 dir="ltr">{release.version}</h2><Badge tone={releaseStatusTone(release.status)}>{releaseStatusLabel(release.status)}</Badge>
        <div className="rm-title-actions">
          {actions.approve && <button type="button" className="rm-btn rm-primary" disabled={!!busy} onClick={onApprove}><CheckCircle2 size={14} /> {t('release_confirm_merge_into')} {release.target_branch}</button>}
          {actions.start && <button type="button" className="rm-btn" disabled={!!busy} onClick={() => onAct('start', 'start', () => t('release_started_message'))}>{t('start')}</button>}
          {actions.retry && <button type="button" className="rm-btn" disabled={!!busy} onClick={() => onAct('retry', 'retry', () => t('release_retry_message'))}><RefreshCw size={14} />{t('retry')}</button>}
          {actions.rebuild && <button type="button" className="rm-btn" disabled={!!busy} onClick={() => onAct('rebuild', 'rebuild', () => t('release_rebuild_message'))}>{t('release_rebuild')}</button>}
          {actions.cancel && <button type="button" className="rm-btn rm-danger" disabled={!!busy} onClick={async () => (await confirmDialog(tf('release_cancel_release_confirm', release.version), {danger: true, confirmText: t('release_cancel_button')})) && onAct('cancel', 'cancel', () => t('release_cancelled_message'))}><XCircle size={14} />{t('cancel')}</button>}
        </div>
      </div>

      {release.error && <p className="rm-error" role="alert"><AlertTriangle size={14} /> {release.error}{release.failed_phase ? tf('release_stage_suffix', release.failed_phase) : ''}</p>}
      {release.validation_warning && <p className="rm-warning"><AlertTriangle size={14} /> {localizeWarning(release.validation_warning)}</p>}
      {release.status === 'waiting_approval' && <p className="rm-notice">{t('release_tests_finished')} <code>{release.target_branch}</code> {t('release_before_approval')}</p>}

      <dl className="rm-meta">
        <dt>{t('repository')}</dt><dd dir="ltr">{release.repository_name || release.repository_path}</dd>
        <dt>{t('release_meta_branches')}</dt><dd dir="ltr"><code>{release.source_branch}</code> → <code>{release.release_branch}</code> → <code>{release.target_branch}</code></dd>
        <dt>{t('release_meta_base')}</dt><dd><Sha value={release.base_sha} /></dd>
        <dt>{t('release_meta_final_commit')}</dt><dd><Sha value={release.final_commit_sha} /></dd>
        <dt>{t('release_meta_merge_commit')}</dt><dd><Sha value={release.merge_commit_sha} /></dd>
        <dt>{t('release_history_col_creator')}</dt><dd>{release.created_by} — {formatDate(release.created_at)}</dd>
        <dt>{t('release_meta_approver')}</dt><dd>{release.approved_by ? `${release.approved_by} — ${formatDate(release.approved_at)}` : '—'}</dd>
        <dt>{t('release_meta_released')}</dt><dd>{formatDate(release.released_at)}</dd>
      </dl>

      <h3>{t('release_tasks_title')}</h3>
      <ul className="rm-task-list">
        {release.tasks.map(task => (
          <li key={task.task_id}><code dir="ltr">{task.task_id}</code> <small>{task.workflow}</small> {task.title}
            {task.picks.length > 0 && <small dir="auto"> — {tf('release_task_files_count', task.picks.reduce((sum, pick) => sum + pick.files.length, 0))}</small>}</li>
        ))}
      </ul>

      <h3>{t('release_validation_title')}</h3>
      {release.validation.length === 0 ? <p className="rm-hint">{release.status === 'testing' ? t('release_validation_running') : t('release_validation_no_results')}</p> : (
        <ul className="rm-validation">
          {release.validation.map((step, index) => (
            <li key={index} className={step.passed ? 'rm-pass' : 'rm-fail'}>
              <span>{step.passed ? <CheckCircle2 size={14} /> : <XCircle size={14} />} <code dir="ltr">{step.command}</code>
                <small> {step.kind === 'setup' ? t('release_step_setup') : t('release_step_test')} {tf('release_step_meta', step.exit_code ?? '—', step.duration_seconds)}</small></span>
              {step.output && <details><summary>{t('release_validation_output')}</summary><pre dir="ltr">{step.output}</pre></details>}
            </li>
          ))}
        </ul>
      )}

      {release.logs.length > 0 && <details className="rm-logs"><summary>{t('release_git_operations_report')}{release.logs.length})</summary><pre dir="ltr">{release.logs.join('\n')}</pre></details>}
    </section>
  );
}
