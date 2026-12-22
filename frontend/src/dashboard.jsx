import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, BarChart3, CheckCircle2, ClipboardList, Eye, FileCode, GitBranch, LayoutDashboard,
  MessageCircle, Pause, Play, RefreshCw, XCircle,
} from 'lucide-react';
import { useTranslation } from './translation_context';
import { authHeaders } from './auth.js';
import { DEFAULT_STAGE_CATALOG, pipelineStages, pipelineStatus } from './workflow_stages.js';
import { loadSharedStages } from './workflow_stages.jsx';

const API = import.meta.env.VITE_API_URL || '';
const ACTIVE_STATUSES = ['analyzing', 'backend_running', 'n8n_running', 'frontend_running', 'testing', 'stage_running'];
const HUMAN_STATUSES = ['human_review', 'human_qa', 'pending_approval'];

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : `HTTP ${response.status}`);
  return data;
}

function statusFallback(status, t) {
  const key = `dashboard_status_${status}`;
  const translated = t(key);
  if (translated !== key) return translated;
  return status || t('dashboard_status_unknown');
}

export default function DashboardOverview() {
  const { t, language, formatNumber } = useTranslation();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [catalog, setCatalog] = useState(DEFAULT_STAGE_CATALOG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const [taskRows, projectRows, stageRows] = await Promise.all([
        fetch(`${API}/api/sdlc/tasks`, { headers: authHeaders() }).then(readJson),
        fetch(`${API}/api/sdlc/projects`, { headers: authHeaders() }).then(readJson),
        loadSharedStages().catch(() => null),
      ]);
      setTasks(Array.isArray(taskRows) ? taskRows : []);
      setProjects(Array.isArray(projectRows) ? projectRows : []);
      if (Array.isArray(stageRows) && stageRows.length) {
        setCatalog(stageRows);
      }
      setError('');
    } catch (err) {
      if (!quiet) setError(err.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useLive('sdlc projects', () => load({quiet: true}));

  const baseStages = useMemo(() => [
    { id: 'stage_completed', label: t('cell_complete'), icon: CheckCircle2 },
    { id: 'created', label: t('stage_created'), icon: FileCode },
    { id: 'analyzing', label: t('stage_analyzing'), icon: MessageCircle },
    { id: 'human_review', label: t('stage_human_review'), icon: Eye },
    { id: 'analysis_approved', label: t('stage_analysis_approved'), icon: CheckCircle2 },
    { id: 'backend_running', label: t('stage_backend_running'), icon: FileCode },
    { id: 'n8n_running', label: t('stage_n8n_running'), icon: GitBranch },
    { id: 'frontend_running', label: t('stage_frontend_running'), icon: FileCode },
    { id: 'testing', label: t('stage_testing'), icon: AlertCircle },
    { id: 'human_qa', label: t('stage_human_qa'), icon: Eye },
    { id: 'revision', label: t('stage_revision'), icon: RefreshCw },
    { id: 'pending_approval', label: t('stage_pending_approval'), icon: Eye },
    { id: 'done', label: t('stage_done'), icon: CheckCircle2 },
    { id: 'failed', label: t('stage_failed'), icon: XCircle },
    { id: 'blocked', label: t('stage_blocked'), icon: Pause },
  ], [t]);

  const stages = useMemo(
    () => pipelineStages(baseStages, projects, '', catalog, tasks),
    [baseStages, projects, catalog, tasks],
  );
  const stageMap = useMemo(() => Object.fromEntries(stages.map(stage => [stage.id, stage])), [stages]);

  const stats = useMemo(() => ({
    total: tasks.length,
    active: tasks.filter(task => ACTIVE_STATUSES.includes(task.sdlc_status)).length,
    human: tasks.filter(task => HUMAN_STATUSES.includes(task.sdlc_status)).length,
    done: tasks.filter(task => task.sdlc_status === 'done').length,
    failed: tasks.filter(task => task.sdlc_status === 'failed').length,
    revisions: tasks.reduce((sum, task) => sum + (task.revision_count || 0), 0),
  }), [tasks]);

  const distribution = useMemo(() => {
    const rows = stages.map(stage => ({
      ...stage,
      count: tasks.filter(task => pipelineStatus(task) === stage.id).length,
    }));
    const nonEmpty = rows.filter(row => row.count > 0);
    return nonEmpty.length ? nonEmpty : rows.slice(0, 5);
  }, [stages, tasks]);
  const maximum = Math.max(1, ...distribution.map(row => row.count));

  const recentTasks = useMemo(() => [...tasks]
    .sort((left, right) => new Date(right.updated_at || right.created_at || 0) - new Date(left.updated_at || left.created_at || 0))
    .slice(0, 8), [tasks]);

  const projectName = id => projects.find(project => project.id === id)?.name || id || t('dashboard_project_unknown');
  const taskTitle = task => task.title || task.base_task?.session_name || task.base_task?.task_id || task.id || t('dashboard_task_untitled');
  const taskId = task => task.base_task?.task_id || task.id || '—';
  const stageName = task => stageMap[pipelineStatus(task)]?.label || statusFallback(task.sdlc_status, t);
  const priorityLabel = priority => t(`priority_${priority || 'medium'}`);
  const updatedLabel = value => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  };

  const heading = t('dashboard_overview_heading');
  const statCards = [
    { key: 'total', label: t('dashboard_stats_total'), value: stats.total, Icon: ClipboardList },
    { key: 'active', label: t('dashboard_stats_active'), value: stats.active, Icon: Play },
    { key: 'human', label: t('dashboard_stats_human'), value: stats.human, Icon: Eye },
    { key: 'done', label: t('dashboard_stats_done'), value: stats.done, Icon: CheckCircle2 },
    { key: 'failed', label: t('dashboard_stats_failed'), value: stats.failed, Icon: XCircle },
    { key: 'revisions', label: t('dashboard_stats_revisions'), value: stats.revisions, Icon: RefreshCw },
  ];

  const pending = loading && !tasks.length && !projects.length;
  return <main className="dashboard-page" aria-label={heading}>
    <header className="page-hero">
      <div className="page-hero-main">
        <div className="page-hero-meta">
          <span className="page-hero-kicker">{t('dashboard_kicker')}</span>
          <span className="page-hero-pill"><LayoutDashboard size={12} aria-hidden="true" />{heading}</span>
        </div>
        <h1>{heading}</h1>
        <p>{t('dashboard_overview_description')}</p>
      </div>
      <div className="page-heading-actions">
        <button type="button" className="dashboard-refresh" onClick={() => load()} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} aria-hidden="true" />
          {loading ? t('release_refreshing') : t('release_refresh')}
        </button>
      </div>
    </header>

    {error && <p className="dashboard-error" role="alert">{error}</p>}

    {pending ? <Skeleton variant="cards" count={statCards.length} /> : (
    <div className="dashboard-stats">
      {statCards.map(({ key, label, value, Icon }) => <article key={key}>
        <Icon size={19} aria-hidden="true" />
        <div><span>{label}</span><strong>{formatNumber(value)}</strong></div>
      </article>)}
    </div>)}

    <section className="dashboard-chart" aria-label={t('dashboard_stage_distribution')}>
      <div className="dashboard-section-heading">
        <div>
          <h2>{t('dashboard_stage_distribution')}</h2>
          <p>{t('dashboard_stage_distribution_description')}</p>
        </div>
        <BarChart3 size={19} aria-hidden="true" />
      </div>
      <div className="dashboard-chart-bars">
        {pending ? <Skeleton variant="chart" count={6} /> : distribution.map(row => <div className="dashboard-chart-row" key={row.id}>
          <span>{row.label}</span>
          <div className="dashboard-chart-track">
            <div style={{ width: `${row.count ? Math.max(7, row.count / maximum * 100) : 0}%` }} />
          </div>
          <strong>{formatNumber(row.count)}</strong>
        </div>)}
      </div>
    </section>

    <section className="dashboard-board-section" aria-label={t('dashboard_recent_tasks')}>
      <div className="dashboard-section-heading">
        <div>
          <h2>{t('dashboard_recent_tasks')}</h2>
          <p>{t('dashboard_recent_tasks_description')}</p>
        </div>
      </div>
      {pending ? <Skeleton variant="table" /> : recentTasks.length === 0
        ? <div className="dashboard-empty">{t('dashboard_no_tasks')}</div>
        : <div className="dashboard-table-wrap">
          <table className="dashboard-recent-table">
            <thead>
              <tr>
                <th scope="col">{t('dashboard_task_col_task')}</th>
                <th scope="col">{t('dashboard_task_col_project')}</th>
                <th scope="col">{t('dashboard_task_col_stage')}</th>
                <th scope="col">{t('dashboard_task_col_status')}</th>
                <th scope="col">{t('dashboard_task_col_priority')}</th>
                <th scope="col">{t('dashboard_task_col_updated')}</th>
              </tr>
            </thead>
            <tbody>
              {recentTasks.map(task => {
                const statusId = pipelineStatus(task);
                const statusKey = statusId?.startsWith('stage:') ? 'stage_running' : (task.sdlc_status || 'unknown');
                const statusLabel = statusId?.startsWith('stage:')
                  ? t('dashboard_status_stage_running')
                  : statusFallback(task.sdlc_status, t);
                return <tr key={task.base_task?.task_id || task.id}>
                  <td><code dir="ltr">{taskId(task)}</code><strong dir="auto">{taskTitle(task)}</strong></td>
                  <td dir="auto">{projectName(task.project_config_id)}</td>
                  <td><span className="dashboard-stage-badge">{stageName(task)}</span></td>
                  <td><span className={`dashboard-task-status status-${statusKey}`}>{statusLabel}</span></td>
                  <td>{priorityLabel(task.priority)}</td>
                  <td><time dateTime={task.updated_at || task.created_at || undefined}>{updatedLabel(task.updated_at || task.created_at)}</time></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>}
    </section>
  </main>;
}