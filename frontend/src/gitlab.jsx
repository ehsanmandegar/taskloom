import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, GitBranch, Link, RefreshCw, Search } from 'lucide-react';
import { githubRequest, gitlabRequest, gitlabRepositorySelection } from './gitlab.js';
import './gitlab_project_picker.css';
import GitLabBranchPicker from './gitlab_branch_picker.jsx';

export function useGitLabConnection(enabled) {
  return useRepositoryConnection(enabled, gitlabRequest, 'https://gitlab.com');
}

export function useGitHubConnection(enabled) {
  return useRepositoryConnection(enabled, githubRequest);
}

function useRepositoryConnection(enabled, request, url = '') {
  const [connection, setConnection] = useState({ url, token_saved: false });
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const statusRequest = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    statusRequest.current = controller;
    request('', { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      setConnection(data); setError('');
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [enabled, request]);
  return { connection, error, revision, update: data => {
    statusRequest.current?.abort();
    setConnection(data); setError(''); setRevision(value => value + 1);
  } };
}

export function GitLabConnection({ state }) {
  return <RepositoryConnection state={state} name="GitLab" request={gitlabRequest} hasServer />;
}

export function GitHubConnection({ state }) {
  return <RepositoryConnection state={state} name="GitHub" request={githubRequest} />;
}

function RepositoryConnection({ state, name, request, hasServer }) {
  const { connection, update } = state;
  const panelId = useId();
  const toggleButton = useRef(null);
  const [expanded, setExpanded] = useState(null);
  const isExpanded = expanded ?? !connection.token_saved;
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
  };
  return (
    <section className="sdlc-gitlab-connection" aria-label={`اتصال ${name}`}>
      <button type="button" className="sdlc-gitlab-heading" ref={toggleButton}
        aria-expanded={isExpanded} aria-controls={panelId} onClick={() => setExpanded(!isExpanded)}>
        <GitBranch size={18} aria-hidden="true" />
        <strong>اتصال به {name}</strong>
        {connection.token_saved && (
          <span className="sdlc-gitlab-connected">
            <Check size={16} aria-hidden="true" />
            <span>متصل</span>
            {connection.username && <bdi>{connection.username}</bdi>}
          </span>
        )}
        <ChevronDown className="sdlc-gitlab-chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panelId} className="sdlc-gitlab-panel" hidden={!isExpanded}>
        <p className="sdlc-form-hint">{hasServer
          ? 'یک‌بار متصل شوید، سپس ریپوی هر مرحله را از فهرست پروژه‌های خود انتخاب کنید. این اتصال بین پروژه‌های برنامه مشترک است.'
          : 'مرحله‌های GitHub که توکن اختصاصی ندارند از این اتصال مشترک استفاده می‌کنند.'}</p>
        <div className="sdlc-form-row">
          {hasServer && (
            <div className="sdlc-form-group">
              <label htmlFor={`${panelId}-server`}>آدرس سرور GitLab</label>
              <input id={`${panelId}-server`} dir="ltr" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://gitlab.com" disabled={busy} />
            </div>
          )}
          <div className="sdlc-form-group">
            <label htmlFor={`${panelId}-token`}>توکن دسترسی شخصی (PAT)</label>
            <input id={`${panelId}-token`} type="password" dir="ltr" autoComplete="new-password" value={token}
              onChange={event => setToken(event.target.value)} disabled={busy}
              placeholder={connection.token_saved ? 'ذخیره شده؛ برای تعویض توکن وارد کنید' : hasServer ? 'glpat-…' : 'ghp_… یا github_pat_…'} />
          </div>
        </div>
        {hasServer && <small className="sdlc-form-hint">برای فهرست و کلون: read_api و read_repository؛ برای Push: write_repository. برای Merge Request دسترسی api لازم است. توکن جدا از فایل پروژه نگهداری می‌شود و بین مراحل مشترک است.</small>}
        <div className="sdlc-gitlab-actions">
          <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy || !canSave} onClick={save}>
            <Link size={14} />{busy ? 'در حال اتصال…' : 'ذخیره و بررسی اتصال'}
          </button>
          {connection.token_saved && <button type="button" className="sdlc-action-btn" disabled={busy} onClick={disconnect}>حذف اتصال</button>}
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
      {!connection.token_saved && <p className="sdlc-form-hint">ابتدا توکن را در بخش «اتصال به GitLab» بالای تب‌های مراحل ثبت کنید.</p>}
      {repo.url && !matchingHost && <p className="sdlc-error">این ریپو متعلق به اتصال قبلی است؛ به سرور مربوط متصل شوید یا ریپوی جدید انتخاب کنید.</p>}
      <div className="sdlc-form-group gitlab-project-combobox" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setSearch(''); }
      }}>
        <label htmlFor={`gitlab-project-${stage}`}>ریپوی GitLab برای این مرحله</label>
        <div className="gitlab-project-input">
          <Search size={16} aria-hidden="true" />
          <input id={`gitlab-project-${stage}`} role="combobox" dir="ltr" autoComplete="off"
            aria-autocomplete="list" aria-expanded={open} aria-haspopup="listbox"
            aria-controls={`gitlab-project-list-${stage}`}
            aria-activedescendant={open && !busy && projects[activeIndex] ? `gitlab-project-option-${stage}-${projects[activeIndex].id}` : undefined}
            value={open ? search : selectedName} disabled={!connection.token_saved}
            placeholder="انتخاب یا جست‌وجوی پروژه‌های GitLab…"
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
          <div className="gitlab-project-dropdown-heading">پروژه‌های حساب {connection.username || 'GitLab'} — برای جست‌وجو تایپ کنید</div>
          {busy && <p role="status">در حال دریافت پروژه‌ها…</p>}
          {!busy && !projects.length && !error && <p role="status">پروژه‌ای یافت نشد؛ نام پروژه یا گروه را جست‌وجو کنید.</p>}
          <div ref={projectList} id={`gitlab-project-list-${stage}`} role="listbox" aria-label="پروژه‌های GitLab" aria-busy={busy}>
            {!busy && projects.map((project, index) => <button key={project.id} type="button" role="option" tabIndex={-1}
              id={`gitlab-project-option-${stage}-${project.id}`} aria-selected={String(project.id) === selected}
              className={`gitlab-project-option ${index === activeIndex ? 'active' : ''}`}
              onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActiveIndex(index)} onClick={() => chooseProject(project)}>
              <GitBranch size={16} aria-hidden="true" />
              <span><strong dir="ltr">{project.path_with_namespace}</strong><small dir="ltr">{project.default_branch}</small></span>
              {String(project.id) === selected && <ShieldCheck size={16} aria-label="انتخاب شده" />}
            </button>)}
          </div>
          {error && <p className="sdlc-error">{error}</p>}
          {nextPage && !busy && <button type="button" className="sdlc-action-btn gitlab-project-more" disabled={loadingMore} onClick={() => loadMore()}> {loadingMore ? 'در حال دریافت…' : 'پروژه‌های بیشتر'} </button>}
        </div>}
        <small className="sdlc-form-hint">پروژه‌های قابل‌دسترسی از اتصال GitLab خوانده می‌شوند. انتخاب فقط برای همین مرحله ذخیره می‌شود.</small>
      </div>
      {selected && <div className="gitlab-project-selected">
        <strong>مخزن انتخاب‌شده</strong>
        <a href={repo.url?.replace(/\.git$/, '')} target="_blank" rel="noreferrer" dir="ltr">{repo.url}</a>
        {stage === 'analysis' && <small>پس از ذخیره و آماده‌سازی، عامل تحلیل فایل‌های این مخزن را در پوشهٔ محلی آن بررسی می‌کند.</small>}
      </div>}
      <div className="sdlc-gitlab-actions">
        <button type="button" className="sdlc-action-btn" disabled={!connection.token_saved || busy} onClick={() => setReload(value => value + 1)}><RefreshCw size={13} /> تازه‌سازی</button>
      </div>
      <GitLabBranchPicker connection={connection} revision={revision} repo={repo} stage={stage} onChange={onChange} />
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </div>
  );
}
