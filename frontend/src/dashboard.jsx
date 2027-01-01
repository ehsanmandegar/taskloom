import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Folder, AlertCircle, ArrowRight, CheckCircle2, ClipboardList, Eye, FileCode, GitBranch, LayoutDashboard,
  MessageCircle, Pause, Play, RefreshCw, XCircle,
} from 'lucide-react';
import { useTranslation } from './translation_context';
import { authHeaders } from './auth.js';
import { DEFAULT_STAGE_CATALOG, pipelineStages, pipelineStatus } from './workflow_stages.js';
import { loadSharedStages } from './workflow_stages.jsx';
import { Badge, SectionLabel, StatusDot, toneForStatus } from './ui_kit.jsx';
import './dashboard.css';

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

export default function DashboardOverview({onNavigate,onTask,canChat=true}) {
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
  }), [tasks]);

  const needsAttention = useMemo(() => tasks
    .filter(task => ['failed', 'blocked'].includes(task.sdlc_status) || HUMAN_STATUSES.includes(task.sdlc_status))
    .sort((a, b) => (['failed', 'blocked'].includes(b.sdlc_status) ? 1 : 0) - (['failed', 'blocked'].includes(a.sdlc_status) ? 1 : 0))
    .slice(0, 5), [tasks]);

  const recentTasks = useMemo(() => [...tasks]
    .sort((left, right) => new Date(right.updated_at || right.created_at || 0) - new Date(left.updated_at || left.created_at || 0))
    .slice(0, 6), [tasks]);

  const projectName = id => projects.find(project => project.id === id)?.name || id || t('dashboard_project_unknown');
  const taskTitle = task => task.title || task.base_task?.session_name || task.base_task?.task_id || task.id || t('dashboard_task_untitled');
  const taskId = task => task.base_task?.task_id || task.id || '—';
  const stageName = task => stageMap[pipelineStatus(task)]?.label || statusFallback(task.sdlc_status, t);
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
  const inspect = task => onTask && (task.base_task?.task_id || task.id)
    ? onTask({taskId:task.base_task?.task_id || task.id,projectId:task.project_config_id}) : goto('sdlc');
  const statCards = [
    { key:'projects', label:t('projects'), value:projects.length, Icon:Folder, tone:'idle' },
    { key: 'total', label: t('dashboard_stats_total'), value: stats.total, Icon: ClipboardList, tone: 'idle' },
    { key: 'active', label: t('dashboard_stats_active'), value: stats.active, Icon: Play, tone: 'info' },
    { key: 'human', label: t('dashboard_stats_human'), value: stats.human, Icon: Eye, tone: 'warning' },
    { key: 'done', label: t('dashboard_stats_done'), value: stats.done, Icon: CheckCircle2, tone: 'success' },
    { key: 'failed', label: t('dashboard_stats_failed'), value: stats.failed, Icon: XCircle, tone: 'danger' },
  ];

  const pending = loading && !tasks.length && !projects.length;
  const goto = view => onNavigate && onNavigate(view);

  return <main className="dashboard-page" aria-label={heading}>
    <header className="tl-page-head">
      <div>
        <SectionLabel>{t('dashboard_kicker')}</SectionLabel>
        <h1>{heading}</h1>
        <p>{t('dashboard_overview_description')}</p>
      </div>
      <div className="tl-page-head-actions">
        <button type="button" className="tl-btn" onClick={() => load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
          {loading ? t('release_refreshing') : t('release_refresh')}
        </button>
        {canChat && onNavigate && <button type="button" className="tl-btn tl-btn-primary" onClick={() => goto('create-task')}>
          <MessageCircle size={15} aria-hidden="true" />{t('create_task')}
        </button>}
      </div>
    </header>

    {error && <p className="dashboard-error" role="alert">{error}</p>}

    {pending ? <Skeleton variant="cards" count={statCards.length} /> : (
    <div className="dashboard-stats tl-stat-grid">
      {statCards.map(({ key, label, value, Icon, tone }) => <article key={key} className={`tl-stat tl-tone-${tone}`}>
        <span className="tl-stat-icon" aria-hidden="true"><Icon size={17} /></span>
        <div className="tl-stat-body">
          <span className="tl-stat-label">{label}</span>
          <strong className="tl-stat-value">{formatNumber(value)}</strong>
        </div>
      </article>)}
    </div>)}

    <div className="tl-dash-columns">
      <section className="tl-panel" aria-label={t('dashboard_attention_title')}>
        <header className="tl-panel-head">
          <div>
            <h2>{t('dashboard_attention_title')}</h2>
            <p>{t('dashboard_attention_description')}</p>
          </div>
          {needsAttention.length > 0 && <Badge tone="warning" dot>{formatNumber(needsAttention.length)}</Badge>}
        </header>
        {pending ? <Skeleton variant="list" count={3} /> : needsAttention.length === 0
          ? <div className="tl-empty"><CheckCircle2 size={22} aria-hidden="true" /><strong>{t('shell_status_ok')}</strong><span>{t('dashboard_attention_empty')}</span></div>
          : <ul className="tl-attention-list">
            {needsAttention.map(task => {
              const danger = ['failed', 'blocked'].includes(task.sdlc_status);
              return <li key={task.id || taskId(task)}>
                <button type="button" className="tl-attention-row" onClick={() => inspect(task)}>
                  <StatusDot tone={danger ? 'danger' : 'warning'} pulse={!danger} />
                  <span className="tl-attention-main">
                    <strong dir="auto">{taskTitle(task)}</strong>
                    <small dir="auto">{projectName(task.project_config_id)} · {stageName(task)}</small>
                  </span>
                  <Badge tone={danger ? 'danger' : 'warning'}>{statusFallback(task.sdlc_status, t)}</Badge>
                </button>
              </li>;
            })}
          </ul>}
      </section>

      <section className="tl-panel" aria-label={t('dashboard_recent_tasks')}>
        <header className="tl-panel-head">
          <div>
            <h2>{t('dashboard_recent_tasks')}</h2>
            <p>{t('dashboard_recent_tasks_description')}</p>
          </div>
          {goto && <button type="button" className="tl-link" onClick={() => goto('sdlc')}>{t('shell_notifications_more')}<ArrowRight size={13} /></button>}
        </header>
        {pending ? <Skeleton variant="table" /> : recentTasks.length === 0
          ? <div className="tl-empty"><ClipboardList size={22} aria-hidden="true" /><strong>{t('dashboard_no_tasks')}</strong></div>
          : <ul className="tl-activity-list">
            {recentTasks.map(task => {
              const statusId = pipelineStatus(task);
              const tone = toneForStatus(task.sdlc_status);
              const label = statusId?.startsWith('stage:') ? t('dashboard_status_stage_running') : statusFallback(task.sdlc_status, t);
              return <li key={task.base_task?.task_id || task.id}>
                <button type="button" className="tl-activity-row" onClick={() => inspect(task)}>
                  <StatusDot tone={tone} pulse={ACTIVE_STATUSES.includes(task.sdlc_status)} />
                  <span className="tl-activity-main">
                    <strong dir="auto">{taskTitle(task)}</strong>
                    <small><code dir="ltr">{taskId(task)}</code> · {projectName(task.project_config_id)}</small>
                  </span>
                  <span className="tl-activity-meta">
                    <Badge tone={tone}>{label}</Badge>
                    <time dateTime={task.updated_at || task.created_at || undefined}>{updatedLabel(task.updated_at || task.created_at)}</time>
                  </span>
                </button>
              </li>;
            })}
          </ul>}
      </section>
    </div>
  </main>;
}
