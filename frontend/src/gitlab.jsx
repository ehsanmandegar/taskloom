import Skeleton from './skeleton.jsx';
import { t, tf } from './i18n';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, GitBranch, Link, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { githubRequest, gitlabRequest, gitlabRepositorySelection } from './gitlab.js';
import './gitlab_project_picker.css';
import GitLabBranchPicker from './gitlab_branch_picker.jsx';

export function useGitLabConnection(enabled) {
  return useRepositoryConnection(enabled, gitlabRequest, 'https://gp.devpod.ir');
}

export function useGitHubConnection(enabled) {
  return useRepositoryConnection(enabled, githubRequest);
}

function useRepositoryConnection(enabled, request, url = '') {
  const [pending, setPending] = useState(enabled);
  const [connection, setConnection] = useState({ url, token_saved: false });
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const statusRequest = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    setPending(true);
    const controller = new AbortController();
    statusRequest.current = controller;
    request('', { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      setConnection(data); setError('');
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [enabled, request]);
  return { pending, connection, error, revision, update: data => {
    setPending(false);
    statusRequest.current?.abort();
    setConnection(data); setError(''); setRevision(value => value + 1);
  } };
}

export function GitLabConnection({ state }) {
  return <RepositoryConnection state={state} name="GitLab" request={gitlabRequest} hasServer />;
}

export function GitHubConnection({ state }) {
  return <RepositoryConnection state={state} name="GitHub" request={githubRequest} startCollapsed />;
}

function RepositoryConnection({ state, name, request, hasServer, startCollapsed = false }) {
  const { connection, update } = state;
  const panelId = useId();
  const toggleButton = useRef(null);
  const [expanded, setExpanded] = useState(null);
  const isExpanded = expanded ?? (!startCollapsed && !connection.token_saved);
  const [url, setUrl] = useState(connection.url);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const serverChanged = hasServer && url.trim().replace(/\/$/, '') !== connection.url;
  const canSave = (!hasServer || url.trim()) && (token.trim() || (connection.token_saved && !serverChanged));
  useEffect(() => { setUrl(connection.url); }, [connection.url]);
  const save = async () => {
    setBusy(true); setError('');
    try {
      update(await request('', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hasServer ? { url, token } : { token }) }));
      setToken('');
      setExpanded(null);
      toggleButton.current?.focus();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const disconnect = async () => {
    setBusy(true); setError('');
    try {
      update(await request('', { method: 'DELETE' }));
      setToken('');
      setExpanded(true);
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  if (state.pending) return <Skeleton variant="field" />;
  };
  return (
    <section className="sdlc-gitlab-connection" aria-label={tf('gitlab_connection_named', name)}>
      <button type="button" className="sdlc-gitlab-heading" ref={toggleButton}
        aria-expanded={isExpanded} aria-controls={panelId} onClick={() => setExpanded(!isExpanded)}>
        <GitBranch size={18} aria-hidden="true" />
        <strong>{t('gitlab_connect_to')} {name}</strong>
        {connection.token_saved && (
          <span className="sdlc-gitlab-connected">
            <Check size={16} aria-hidden="true" />
            <span>{t('gitlab_connected')}</span>
            {connection.username && <bdi>{connection.username}</bdi>}
          </span>
        )}
        <ChevronDown className="sdlc-gitlab-chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panelId} className="sdlc-gitlab-panel" hidden={!isExpanded}>
        <p className="sdlc-form-hint">{hasServer
          ? t('gitlab_connection_intro')
          : t('gitlab_github_shared_connection')}</p>
        <div className="sdlc-form-row">
          {hasServer && (
            <div className="sdlc-form-group">
              <label htmlFor={`${panelId}-server`}>{t('gitlab_server_url')}</label>
              <input id={`${panelId}-server`} dir="ltr" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://gp.devpod.ir" disabled={busy} />
            </div>
          )}
          <div className="sdlc-form-group">
            <label htmlFor={`${panelId}-token`}>{t('gitlab_personal_access_token')}</label>
            <input id={`${panelId}-token`} type="password" dir="ltr" autoComplete="new-password" value={token}
              onChange={event => setToken(event.target.value)} disabled={busy}
              placeholder={connection.token_saved ? t('gitlab_token_saved_hint') : hasServer ? 'glpat-…' : t('gitlab_token_placeholder')} />
          </div>
        </div>
        {hasServer && <small className="sdlc-form-hint">{t('gitlab_token_permissions_hint')}</small>}
        <div className="sdlc-gitlab-actions">
          <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy || !canSave} onClick={save}>
            <Link size={14} />{busy ? t('gitlab_connecting') : t('gitlab_save_and_test')}
          </button>
          {connection.token_saved && <button type="button" className="sdlc-action-btn" disabled={busy} onClick={disconnect}>{t('gitlab_remove_connection')}</button>}
        </div>
      </div>
      {(error || state.error) && <p className="sdlc-error" role="alert">{error || state.error}</p>}
    </section>
  );
}

export function GitLabProjectPicker({ state, repo, stage, onChange, reportOnly = ['analysis', 'qa'].includes(stage) }) {
  const { connection, revision } = state;
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [nextPage, setNextPage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestScope = useRef('');
  const projectList = useRef(null);
  requestScope.current = JSON.stringify([connection.url, connection.token_saved, revision, search, reload, repo.gitlab_project_id]);
  const matchingHost = repo.gitlab_url === connection.url;
  useEffect(() => {
    setProjects([]); setNextPage(null); setError(''); setActiveIndex(0); setBusy(false);
    if (!connection.token_saved) return;
    const controller = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      gitlabRequest(`/projects?${new URLSearchParams({ search })}`, { signal: controller.signal })
        .then(data => { if (!controller.signal.aborted) { setProjects(data.items); setNextPage(data.next_page); } })
        .catch(err => { if (!controller.signal.aborted && err.name !== 'AbortError') setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [connection.url, connection.token_saved, revision, search, reload]);
  useEffect(() => { setLoadingMore(false); }, [connection.url, connection.token_saved, revision, search, reload, repo.gitlab_project_id]);
  useEffect(() => {
    if (open) projectList.current?.children[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex]);
  const loadMore = async () => {
    if (loadingMore) return;
    const scope = requestScope.current;
    setLoadingMore(true);
    try {
      const path = `/projects?${new URLSearchParams({ search, page: nextPage })}`;
      const data = await gitlabRequest(path);
      if (requestScope.current !== scope) return;
      setProjects(rows => [...rows, ...data.items.filter(item => !rows.some(row => row.id === item.id))]); setNextPage(data.next_page);
    } catch (err) { if (requestScope.current === scope) setError(err.message); }
    finally { if (requestScope.current === scope) setLoadingMore(false); }
  };
  const selected = matchingHost ? String(repo.gitlab_project_id || '') : '';
  const selectedName = selected ? repo.name || repo.url : '';
  const chooseProject = project => {
    onChange(gitlabRepositorySelection(project, connection.url, { install: !reportOnly }));
    setSearch(''); setOpen(false);
  };
  const openProjects = () => { setOpen(true); setActiveIndex(0); };
  return (
    <div className="sdlc-gitlab-picker">
      {!connection.token_saved && <p className="sdlc-form-hint">{t('gitlab_register_token_first')}</p>}
      {repo.url && !matchingHost && <p className="sdlc-error">{t('gitlab_repo_other_connection')}</p>}
      <div className="sdlc-form-group gitlab-project-combobox" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setSearch(''); }
      }}>
        <label htmlFor={`gitlab-project-${stage}`}>{t('gitlab_stage_repo_label')}</label>
        <div className="gitlab-project-input">
          <Search size={16} aria-hidden="true" />
          <input id={`gitlab-project-${stage}`} role="combobox" dir="ltr" autoComplete="off"
            aria-autocomplete="list" aria-expanded={open} aria-haspopup="listbox"
            aria-controls={`gitlab-project-list-${stage}`}
            aria-activedescendant={open && !busy && projects[activeIndex] ? `gitlab-project-option-${stage}-${projects[activeIndex].id}` : undefined}
            value={open ? search : selectedName} disabled={!connection.token_saved}
            placeholder={t('gitlab_select_or_search_projects')}
            onFocus={openProjects} onClick={() => { if (!open) openProjects(); }}
            onChange={event => { setSearch(event.target.value); setOpen(true); setActiveIndex(0); }}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); setSearch(''); }
              if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault();
                if (!open) { openProjects(); return; }
                setActiveIndex(index => Math.max(0, Math.min(projects.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
              }
              if (event.key === 'Enter' && open) { event.preventDefault(); if (!busy && projects[activeIndex]) chooseProject(projects[activeIndex]); }
            }} />
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        {open && <div className="gitlab-project-dropdown">
          <div className="gitlab-project-dropdown-heading">{t('gitlab_account_projects')} {connection.username || 'GitLab'} {t('gitlab_type_to_search')}</div>
          {busy && <Skeleton />}
          {!busy && !projects.length && !error && <p role="status">{t('gitlab_no_projects_found')}</p>}
          <div ref={projectList} id={`gitlab-project-list-${stage}`} role="listbox" aria-label={t('gitlab_gitlab_projects')} aria-busy={busy}>
            {!busy && projects.map((project, index) => <button key={project.id} type="button" role="option" tabIndex={-1}
              id={`gitlab-project-option-${stage}-${project.id}`} aria-selected={String(project.id) === selected}
              className={`gitlab-project-option ${index === activeIndex ? 'active' : ''}`}
              onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActiveIndex(index)} onClick={() => chooseProject(project)}>
              <GitBranch size={16} aria-hidden="true" />
              <span><strong dir="ltr">{project.path_with_namespace}</strong><small dir="ltr">{project.default_branch}</small></span>
              {String(project.id) === selected && <ShieldCheck size={16} aria-label={t('gitlab_selected')} />}
            </button>)}
          </div>
          {error && <p className="sdlc-error">{error}</p>}
          {loadingMore && <Skeleton count={1} />}
          {nextPage && !busy && <button type="button" className="sdlc-action-btn gitlab-project-more" disabled={loadingMore} onClick={() => loadMore()}> {loadingMore ? t('release_refreshing') : t('gitlab_more_projects')} </button>}
        </div>}
        <small className="sdlc-form-hint">{t('gitlab_projects_connection_hint')}</small>
      </div>
      {selected && <div className="gitlab-project-selected">
        <strong>{t('gitlab_selected_repo')}</strong>
        <a href={repo.url?.replace(/\.git$/, '')} target="_blank" rel="noreferrer" dir="ltr">{repo.url}</a>
        {stage === 'analysis' && <small>{t('gitlab_analysis_repo_hint')}</small>}
      </div>}
      <div className="sdlc-gitlab-actions">
        <button type="button" className="sdlc-action-btn" disabled={!connection.token_saved || busy} onClick={() => setReload(value => value + 1)}><RefreshCw size={13} /> {t('gitlab_refresh')}</button>
      </div>
      <GitLabBranchPicker connection={connection} revision={revision} repo={repo} stage={stage} onChange={onChange} />
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </div>
  );
}
