import Skeleton from './skeleton.jsx';
import { t } from './i18n';
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, GitBranch, RefreshCw } from 'lucide-react';
import { gitlabRequest } from './gitlab.js';

export default function GitLabBranchPicker({ connection, revision, repo, stage, onChange }) {
  const [branches, setBranches] = useState([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [moreLoading, setMoreLoading] = useState(false);
  const [nextPage, setNextPage] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const request = useRef(null);
  const list = useRef(null);
  const enabled = !!(connection.token_saved && repo.gitlab_project_id && repo.gitlab_url === connection.url);
  const endpoint = `/projects/${repo.gitlab_project_id}/branches`;
  const path = page => {
    const query = new URLSearchParams();
    if (search) query.set('search', search);
    if (page > 1) query.set('page', page);
    return endpoint + (query.size ? `?${query}` : '');
  };

  useEffect(() => { setOpen(false); setSearch(''); }, [repo.gitlab_project_id, connection.url]);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setBranches([]); setNextPage(null); setActive(0); setError(''); setMoreLoading(false); setLoading(enabled);
    if (!enabled) return () => controller.abort();
    const timer = setTimeout(() => {
      gitlabRequest(path(1), { signal: controller.signal }).then(data => {
        if (!controller.signal.aborted) { setBranches(data.items); setNextPage(data.next_page); }
      }).catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, search ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [enabled, connection.url, revision, repo.gitlab_project_id, search, reload]);
  useEffect(() => { if (open) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' }); }, [open, active]);

  const choose = branch => { onChange({ default_branch: branch.name }); setOpen(false); setSearch(''); };
  const more = async () => {
    const controller = request.current;
    setMoreLoading(true);
    try {
      const data = await gitlabRequest(path(nextPage), { signal: controller.signal });
      if (!controller.signal.aborted) {
        setBranches(rows => [...rows, ...data.items.filter(item => !rows.some(row => row.name === item.name))]);
        setNextPage(data.next_page);
      }
    } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    finally { if (!controller.signal.aborted) setMoreLoading(false); }
  };

  return (
    <div className="sdlc-form-group gitlab-branch-picker">
      <div className="gitlab-project-combobox" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setSearch(''); }
      }}>
        <label htmlFor={`gitlab-branch-${stage}`}>{t('gitlab_branch_clone_start')}</label>
        <div className="gitlab-project-input">
          <GitBranch size={16} aria-hidden="true" />
          <input id={`gitlab-branch-${stage}`} role="combobox" dir="ltr" autoComplete="off" disabled={!enabled}
            aria-autocomplete="list" aria-expanded={open} aria-haspopup="listbox" aria-controls={`gitlab-branches-${stage}`}
            aria-activedescendant={open && !loading && branches[active] ? `gitlab-branch-option-${stage}-${active}` : undefined}
            value={open ? search : enabled ? repo.default_branch || '' : ''}
            placeholder={enabled ? t('gitlab_branch_select_or_search') : t('gitlab_branch_select_repo_first')}
            onFocus={() => { setOpen(true); setActive(0); }} onClick={() => setOpen(true)}
            onChange={event => { setSearch(event.target.value); setOpen(true); }}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); setSearch(''); }
              if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault();
                if (!open) { setOpen(true); setActive(0); return; }
                setActive(index => Math.max(0, Math.min(branches.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
              }
              if (event.key === 'Enter' && open) { event.preventDefault(); if (!loading && branches[active]) choose(branches[active]); }
            }} />
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        {open && <div className="gitlab-project-dropdown">
          <div className="gitlab-project-dropdown-heading">{t('gitlab_branch_repo_branches_hint')}</div>
          {loading && <Skeleton />}
          {!loading && !branches.length && !error && <p role="status">{t('gitlab_no_branches_found')}</p>}
          <div ref={list} id={`gitlab-branches-${stage}`} role="listbox" aria-label={t('gitlab_gitlab_branches')} aria-busy={loading}>
            {!loading && branches.map((branch, index) => <button key={branch.name} id={`gitlab-branch-option-${stage}-${index}`}
              type="button" role="option" tabIndex={-1} aria-selected={branch.name === repo.default_branch}
              className={`gitlab-project-option ${active === index ? 'active' : ''}`}
              onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(branch)}>
              <GitBranch size={15} aria-hidden="true" /><span><strong dir="ltr">{branch.name}</strong>{branch.default && <small>{t('gitlab_repo_default_branch')}</small>}</span>
            </button>)}
          </div>
          {moreLoading && <Skeleton count={1} />}
          {nextPage && !loading && <button type="button" className="sdlc-action-btn gitlab-project-more" disabled={moreLoading} onClick={more}>{moreLoading ? t('release_refreshing') : t('gitlab_more_branches')}</button>}
        </div>}
      </div>
      <div className="sdlc-gitlab-actions">
        <button type="button" className="sdlc-action-btn" disabled={!enabled || loading || moreLoading} onClick={() => setReload(value => value + 1)}><RefreshCw size={13} /> {t('gitlab_refresh_branches')}</button>
        {enabled && !loading && !error && <small className="sdlc-form-hint">{branches.length} {t('git_tasks_col_branch')}{nextPage ? t('gitlab_more_items_in_list') : ''}</small>}
      </div>
      {error && <p className="sdlc-error" role="alert">{t('gitlab_branches_load_failed')} {error}</p>}
      <small className="sdlc-form-hint">{t('gitlab_clone_branch_hint')}</small>
    </div>
  );
}
