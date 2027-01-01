import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Folder, Grid2x2, List, RefreshCw, Search, Sparkles} from 'lucide-react';
import {useTranslation} from './translation_context';
import {authHeaders} from './auth.js';
import {Badge, SectionLabel, StatusDot} from './ui_kit.jsx';
import Skeleton from './skeleton.jsx';
import './projects.css';

const API = import.meta.env.VITE_API_URL || '';
const ACTIVE = ['analyzing', 'backend_running', 'n8n_running', 'frontend_running', 'testing', 'stage_running'];
const HUMAN = ['human_review', 'human_qa', 'pending_approval'];

function projectState(tasks) {
  if (!tasks.length) return 'idle';
  if (tasks.some(t => t.sdlc_status === 'failed')) return 'failed';
  if (tasks.some(t => ACTIVE.includes(t.sdlc_status))) return 'running';
  if (tasks.some(t => HUMAN.includes(t.sdlc_status))) return 'waiting';
  return 'done';
}

export default function ProjectsPage({onOpen}) {
  const {t, formatNumber, language} = useTranslation();
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status,setStatus] = useState('');
  const [view, setView] = useState(()=>localStorage.getItem('taskloom.projectView')==='list'?'list':'grid');
  useEffect(()=>{localStorage.setItem('taskloom.projectView',view)},[view]);
  const fmt = new Intl.DateTimeFormat(language==='fa'?'fa-IR':'en-US',{dateStyle:'medium',timeStyle:'short'});

  const load = useCallback(async ({quiet = false} = {}) => {
    if (!quiet) setLoading(true);
    try {
      const [p, tk, ow] = await Promise.all([
        fetch(`${API}/api/sdlc/projects`, {headers: authHeaders()}).then(r => r.json()),
        fetch(`${API}/api/sdlc/tasks`, {headers: authHeaders()}).then(r => r.json()),
        fetch(`${API}/api/sdlc/stage-owners`, {headers: authHeaders()}).then(r => r.json()).catch(() => []),
      ]);
      setProjects(Array.isArray(p) ? p : []);
      setTasks(Array.isArray(tk) ? tk : []);
      setOwners(Array.isArray(ow) ? ow : []);
      setError('');
    } catch (err) {
      if (!quiet) setError(err.message || String(err));
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const byProject = useMemo(() => {
    const map = {};
    tasks.forEach(task => {
      const key = task.project_config_id || '';
      (map[key] = map[key] || []).push(task);
    });
    return map;
  }, [tasks]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter(project => !q || `${project.name} ${project.description || ''}`.toLowerCase().includes(q))
      .map(project => {
        const list = byProject[project.id] || [];
        const last = list.reduce((max,task)=>Math.max(max,Date.parse(task.updated_at)||0),0);
        return {...project, tasks: list, state: projectState(list),latest:last?fmt.format(last):'—'};
      })
      .filter(project=>!status || project.state===status)
      .sort((a, b) => b.tasks.length - a.tasks.length);
  }, [projects, byProject, query, status, language]);

  const membersFor = projectId => {
    const names = new Set();
    owners.filter(row => row.project_id === projectId || !row.project_id)
      .forEach(row => (row.owner_name || row.owner_id || row.member_name || row.name) && names.add(row.owner_name || row.owner_id || row.member_name || row.name));
    return [...names].slice(0, 5);
  };
  const reposFor = project => {
    const repos = [];
    Object.entries(project.agents || {}).forEach(([stage, agent]) => {
      const repo = agent?.repository;
      if (repo && repo.mode && repo.mode !== 'none') repos.push({stage, name: repo.name || repo.url || repo.local_path || stage});
    });
    if (project.monorepo?.repository?.mode && project.monorepo.repository.mode !== 'none') {
      const r = project.monorepo.repository;
      repos.push({stage: 'monorepo', name: r.name || r.url || r.local_path || 'monorepo'});
    }
    return repos.slice(0, 4);
  };

  const tone = {running: 'info', waiting: 'warning', failed: 'danger', done: 'success', idle: 'idle'};

  return <main className="tl-page-headless projects-page" aria-label={t('projects')}>
    <header className="tl-page-head">
      <div>
        <SectionLabel>{t('projects_kicker')}</SectionLabel>
        <h1>{t('projects')}</h1>
        <p>{t('projects_description')}</p>
      </div>
      <div className="tl-page-head-actions">
        <button type="button" className="tl-btn" onClick={() => load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
          {loading ? t('release_refreshing') : t('release_refresh')}
        </button>
      </div>
    </header>

    {error && <p className="dashboard-error" role="alert">{error}</p>}

    <div className="projects-toolbar">
      <div className="projects-search">
        <Search size={14} aria-hidden="true" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('project_search')} aria-label={t('project_search')} />
      </div>
      <select className="tl-btn" value={status} aria-label={t('project_status')} onChange={event=>setStatus(event.target.value)}>
        <option value="">{t('all_statuses')}</option>
        {Object.keys(tone).map(key=><option key={key} value={key}>{t('exec_state_'+key)}</option>)}
      </select>
      <div className="projects-view-toggle" role="group" aria-label={t('projects_view_mode')}>
        <button type="button" aria-pressed={view === 'grid'} className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} aria-label={t('projects_view_grid')}><Grid2x2 size={15} /></button>
        <button type="button" aria-pressed={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label={t('projects_view_list')}><List size={15} /></button>
      </div>
    </div>

    {loading && projects.length === 0 ? <Skeleton variant="cards" count={6} /> : rows.length === 0
      ? <div className="tl-empty"><Folder size={22} aria-hidden="true" /><strong>{t(query||status?'cmd_empty':'projects_empty')}</strong></div>
      : view === 'grid'
        ? <div className="projects-grid">
          {rows.map(project => <article key={project.id} className="tl-panel project-card">
            <header className="project-card-head">
              <span className="project-card-icon" aria-hidden="true"><Folder size={16} /></span>
              <div>
                <h3>{project.name}</h3>
                <p>{project.description || t('projects_no_description')}</p>
              </div>
              <Badge tone={tone[project.state]} dot>{t(`exec_state_${project.state}`)}</Badge>
            </header>
            <dl className="project-card-stats">
              <div><dt>{t('dashboard_stats_total')}</dt><dd>{formatNumber(project.tasks.length)}</dd></div>
              <div><dt>{t('dashboard_stats_active')}</dt><dd>{formatNumber(project.tasks.filter(x => ACTIVE.includes(x.sdlc_status)).length)}</dd></div>
              <div><dt>{t('dashboard_stats_failed')}</dt><dd>{formatNumber(project.tasks.filter(x => x.sdlc_status === 'failed').length)}</dd></div>
            </dl>
            <div className="project-card-lists">
              {membersFor(project.id).length > 0 && <div className="project-card-list">
                <span className="project-card-list-label">{t('projects_members')}</span>
                <span className="project-card-chips">{membersFor(project.id).map(name => <span key={name} className="project-chip">{name}</span>)}</span>
              </div>}
              {reposFor(project).length > 0 && <div className="project-card-list">
                <span className="project-card-list-label">{t('projects_repos')}</span>
                <span className="project-card-chips">{reposFor(project).map(repo => <span key={repo.stage} className="project-chip" dir="ltr">{repo.name}</span>)}</span>
              </div>}
            </div>
            <div className="project-card-meta">{t('project_latest')} · {project.latest}</div>
            <footer className="project-card-foot">
              <span className="project-card-meta">{Object.keys(project.agents || {}).length} {t('projects_agents')}</span>
              <button type="button" className="tl-link" onClick={() => onOpen && onOpen(project.id)}>{t('projects_open')}</button>
            </footer>
          </article>)}
        </div>
        : <div className="tl-panel">
          <table className="projects-table">
            <thead><tr>
              <th>{t('project')}</th><th>{t('project_status')}</th><th>{t('project_latest')}</th><th>{t('dashboard_stats_total')}</th><th>{t('projects_agents')}</th><th />
            </tr></thead>
            <tbody>
              {rows.map(project => <tr key={project.id}>
                <td><strong>{project.name}</strong><small>{project.description || ''}</small></td>
                <td><Badge tone={tone[project.state]} dot>{t(`exec_state_${project.state}`)}</Badge></td>
                <td>{project.latest}</td><td>{formatNumber(project.tasks.length)}</td>
                <td>{Object.keys(project.agents || {}).length}</td>
                <td><button type="button" className="tl-link" onClick={() => onOpen && onOpen(project.id)}>{t('projects_open')}</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
  </main>;
}
