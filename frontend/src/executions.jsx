import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity, AlertTriangle, UserRound, Bot, CheckCircle2, ChevronRight, Clock, Filter, PlayCircle,
  RefreshCw, Search, Square, Terminal, XCircle,
} from 'lucide-react';
import { useTranslation } from './translation_context';
import { authHeaders } from './auth.js';
import { Badge, SectionLabel, StatusDot, toneForStatus } from './ui_kit.jsx';
import { pipelineStatus } from './workflow_stages.js';
import Skeleton from './skeleton.jsx';
import './executions.css';

const API = import.meta.env.VITE_API_URL || '';

function fmtDuration(seconds) {
  if (seconds == null || Number.isNaN(Number(seconds))) return '—';
  const s = Math.max(0, Math.round(Number(seconds)));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

function runState(task) {
  const status = task.sdlc_status || '';
  if (['analyzing', 'backend_running', 'n8n_running', 'frontend_running', 'testing', 'stage_running'].includes(status)) return 'running';
  if (status === 'failed') return 'failed';
  if (status === 'blocked') return 'blocked';
  if (status === 'done') return 'done';
  if (['human_review', 'human_qa', 'pending_approval'].includes(status)) return 'waiting';
  return 'idle';
}

function taskTitle(task) {
  return task.title || task.base_task?.session_name || task.base_task?.task_id || task.id || '—';
}

export default function ExecutionsPage() {
  const { t, language } = useTranslation();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [ctxMenu, setCtxMenu] = useState(null);
  const [savedFilters, setSavedFilters] = useState(() => {
    try { return JSON.parse(localStorage.getItem('taskloom-exec-filters') || '[]'); } catch { return []; }
  });

  const load = useCallback(async ({quiet = false} = {}) => {
    if (!quiet) setLoading(true);
    try {
      const response = await fetch(`${API}/api/sdlc/tasks`, {headers: authHeaders()});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const rows = await response.json();
      setTasks(Array.isArray(rows) ? rows : []);
      setError('');
    } catch (err) {
      if (!quiet) setError(err.message || String(err));
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  const persistFilters = next => {
    setSavedFilters(next);
    try { localStorage.setItem('taskloom-exec-filters', JSON.stringify(next)); } catch {}
  };
  const saveFilter = () => {
    if (!query.trim() && !stateFilter) return;
    const name = `${query.trim() || t('all_statuses')} · ${stateFilter || t('all_statuses')}`;
    if (savedFilters.some(f => f.query === query && f.state === stateFilter)) return;
    persistFilters([...savedFilters.slice(-7), {name, query, state: stateFilter}]);
  };
  const applyFilter = filter => { setQuery(filter.query || ''); setStateFilter(filter.state || ''); };
  const removeFilter = index => persistFilters(savedFilters.filter((_, i) => i !== index));

  useEffect(() => {
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => load({quiet: true}), 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter(task => {
        if (stateFilter && runState(task) !== stateFilter) return false;
        if (!q) return true;
        return `${taskTitle(task)} ${task.base_task?.task_id || ''} ${task.project_config_id || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));
  }, [tasks, query, stateFilter]);

  const selected = useMemo(() => tasks.find(task => (task.base_task?.task_id || task.id) === selectedId) || rows[0], [tasks, rows, selectedId]);

  const counts = useMemo(() => {
    const base = {running: 0, waiting: 0, failed: 0, done: 0, idle: 0};
    tasks.forEach(task => { base[runState(task)] += 1; });
    return base;
  }, [tasks]);

  const [eventQuery,setEventQuery] = useState('');
  const [expanded,setExpanded] = useState(false);
  const currentId = selected?.base_task?.task_id || selected?.id;
  useEffect(()=>{setExpanded(false);setEventQuery('')},[currentId]);
  const selectedEvents = useMemo(() => {
    if (!selected) return [];
    const term=eventQuery.trim().toLowerCase();
    return (selected.timeline || []).filter(event=>[event.message,event.actor,event.kind].some(value=>String(value||'').toLowerCase().includes(term))).sort((a, b) => new Date(b.at) - new Date(a.at));
  }, [selected,eventQuery]);

  const fmtTime = value => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US', {dateStyle: 'short', timeStyle: 'medium'}).format(d);
  };

  const stateTone = {running: 'info', waiting: 'warning', failed: 'danger', blocked: 'danger', done: 'success', idle: 'idle'};

  return <main className="tl-page-headless exec-page" aria-label={t('exec_title')}>
    <header className="tl-page-head">
      <div>
        <SectionLabel>{t('exec_kicker')}</SectionLabel>
        <h1>{t('exec_title')}</h1>
        <p>{t('exec_description')}</p>
      </div>
      <div className="tl-page-head-actions">
        <button type="button" className="tl-btn" onClick={() => load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
          {loading ? t('release_refreshing') : t('release_refresh')}
        </button>
      </div>
    </header>

    {error && <p className="dashboard-error" role="alert">{error}</p>}

    <div className="exec-stats">
      {[
        ['running', t('exec_state_running'), counts.running],
        ['waiting', t('exec_state_waiting'), counts.waiting],
        ['failed', t('exec_state_failed'), counts.failed],
        ['done', t('exec_state_done'), counts.done],
      ].map(([key, label, value]) => <div key={key} className={`tl-stat tl-tone-${stateTone[key]}`}>
        <span className="tl-stat-icon" aria-hidden="true"><StatusDot tone={stateTone[key]} pulse={key === 'running'} /></span>
        <div className="tl-stat-body"><span className="tl-stat-label">{label}</span><strong className="tl-stat-value">{value}</strong></div>
      </div>)}
    </div>

    <div className="exec-layout">
      <section className="tl-panel exec-list-panel" aria-label={t('exec_title')}>
        <div className="exec-toolbar">
          <div className="exec-search">
            <Search size={14} aria-hidden="true" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('search_tasks')} aria-label={t('search_tasks')} />
          </div>
          <select value={stateFilter} onChange={e => setStateFilter(e.target.value)} aria-label={t('all_statuses')}>
            <option value="">{t('all_statuses')}</option>
            <option value="running">{t('exec_state_running')}</option>
            <option value="waiting">{t('exec_state_waiting')}</option>
            <option value="failed">{t('exec_state_failed')}</option>
            <option value="done">{t('exec_state_done')}</option>
          </select>
          <button type="button" className="tl-btn" onClick={saveFilter} title={t('filters_save')}>{t('filters_save_short')}</button>
        </div>
        {savedFilters.length > 0 && <div className="exec-saved-filters">
          {savedFilters.map((filter, index) => <span key={filter.name + index} className="exec-saved-chip">
            <button type="button" onClick={() => applyFilter(filter)}>{filter.name}</button>
            <button type="button" className="exec-saved-remove" onClick={() => removeFilter(index)} aria-label={t('filters_remove')}>×</button>
          </span>)}
        </div>}
        {loading && tasks.length === 0 ? <Skeleton variant="list" count={6} /> : rows.length === 0
          ? <div className="tl-empty"><Terminal size={22} aria-hidden="true" /><strong>{t('exec_empty')}</strong></div>
          : <ul className="exec-list">
            {rows.map(task => {
              const id = task.base_task?.task_id || task.id;
              const state = runState(task);
              const active = selected && (selected.base_task?.task_id || selected.id) === id;
              return <li key={id}>
                <button type="button" className={`exec-row ${active ? 'active' : ''}`} onClick={() => setSelectedId(id)}
                  onContextMenu={e => { e.preventDefault(); setCtxMenu({x: Math.min(e.clientX, window.innerWidth - 220), y: e.clientY, task}); }}>
                  <StatusDot tone={stateTone[state]} pulse={state === 'running'} />
                  <span className="exec-row-main">
                    <strong dir="auto">{taskTitle(task)}</strong>
                    <small><code dir="ltr">{id}</code> · {task.current_stage || '—'}</small>
                  </span>
                  <span className="exec-row-meta">
                    <Badge tone={stateTone[state]}>{t(`exec_state_${state}`)}</Badge>
                    <time dateTime={task.updated_at || undefined}>{fmtTime(task.updated_at)}</time>
                  </span>
                  <ChevronRight size={14} className="exec-row-chevron" aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul>}
        {ctxMenu && <div className="exec-ctx" role="menu" style={{left: ctxMenu.x, top: ctxMenu.y}} onClick={e => e.stopPropagation()}>
          <button type="button" role="menuitem" onClick={() => { setSelectedId(ctxMenu.task.base_task?.task_id || ctxMenu.task.id); setCtxMenu(null); }}>{t('ctx_open')}</button>
          <button type="button" role="menuitem" onClick={() => { navigator.clipboard?.writeText(ctxMenu.task.base_task?.task_id || ctxMenu.task.id || ''); setCtxMenu(null); }}>{t('ctx_copy_id')}</button>
          <button type="button" role="menuitem" onClick={() => { navigator.clipboard?.writeText(taskTitle(ctxMenu.task)); setCtxMenu(null); }}>{t('ctx_copy_title')}</button>
        </div>}
      </section>

      <section className="tl-panel exec-detail-panel" aria-label={t('exec_detail')}>
        {!selected ? <div className="tl-empty"><Activity size={22} aria-hidden="true" /><strong>{t('exec_pick_hint')}</strong></div> : <>
          <header className="exec-detail-head">
            <div>
              <SectionLabel>{t('exec_detail')}</SectionLabel>
              <h2 dir="auto">{taskTitle(selected)}</h2>
              <p><code dir="ltr">{selected.base_task?.task_id}</code> · {selected.project_config_id} · {selected.current_stage || '—'}</p>
            </div>
            <Badge tone={stateTone[runState(selected)]} dot>{t(`exec_state_${runState(selected)}`)}</Badge>
          </header>

          <div className="exec-kv">
            <div><span>{t('exec_current_stage')}</span><strong>{selected.current_stage || '—'}</strong></div>
            <div><span>{t('exec_agent')}</span><strong>{selected.current_agent || '—'}</strong></div>
            <div><span>{t('exec_attempt')}</span><strong>{selected.execution_attempt ?? 0}</strong></div>
            <div><span>{t('exec_revisions')}</span><strong>{selected.revision_count ?? 0}</strong></div>
            <div><span>{t('exec_created')}</span><strong>{fmtTime(selected.created_at)}</strong></div>
            <div><span>{t('exec_updated')}</span><strong>{fmtTime(selected.updated_at)}</strong></div>
          </div>

          {(String(selected.base_task?.error||'').length>2000 || String(selected.base_task?.live_output||'').length>4000) &&
            <button type="button" className="tl-btn" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{t(expanded?'log_collapse':'log_expand')}</button>}
          {selected.base_task?.error && <pre className="exec-error-block" dir="ltr" role="alert">
            <AlertTriangle size={14} /> {expanded ? String(selected.base_task.error) : String(selected.base_task.error).slice(0, 2000)}
          </pre>}
          {selected.base_task?.live_output && <div className="exec-live">
            <div className="exec-log-head"><Terminal size={14} aria-hidden="true" /><span>{t('exec_live_output')}</span></div>
            <pre className="exec-live-output" dir="ltr">{expanded ? String(selected.base_task.live_output) : String(selected.base_task.live_output).slice(-4000)}</pre>
          </div>}

          <div className="exec-log-head"><Terminal size={14} aria-hidden="true" /><span>{t('exec_log')}</span><Badge tone="idle">{selectedEvents.length}</Badge></div>
          <input className="tl-log-search" type="search" aria-label={t('log_search')} placeholder={t('log_search')} value={eventQuery} onChange={event=>setEventQuery(event.target.value)}/>
          {selectedEvents.length === 0
            ? <div className="tl-empty"><Clock size={20} aria-hidden="true" /><strong>{t(eventQuery?'cmd_empty':'exec_no_events')}</strong></div>
            : <ol className="exec-log">
              {selectedEvents.map((event, index) => {
                const tone = /fail|error/i.test(event.kind) ? 'danger'
                  : /complet|approv|done|pass/i.test(event.kind) ? 'success'
                    : /human|review|wait/i.test(event.kind) ? 'warning' : 'info';
                return <li key={`${event.at}-${index}`} className={`exec-log-row tl-tone-${tone}`}>
                  <StatusDot tone={tone} />
                  <div className="exec-log-main">
                    <div className="exec-log-line">
                      <strong>{event.kind}</strong>
                      <span dir="auto">{event.message}</span>
                    </div>
                    <div className="exec-log-meta">
                      <span>{event.actor === 'human' ? <UserRound size={11} aria-hidden="true" /> : <Bot size={11} aria-hidden="true" />}{event.actor}</span>
                      {event.stage && <span>{event.stage}</span>}
                      {event.duration_seconds != null && <span><Clock size={11} aria-hidden="true" />{fmtDuration(event.duration_seconds)}</span>}
                      <time dateTime={event.at}>{fmtTime(event.at)}</time>
                    </div>
                  </div>
                </li>;
              })}
            </ol>}
        </>}
      </section>
    </div>
  </main>;
}
