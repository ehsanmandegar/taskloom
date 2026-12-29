import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { taskDiscoveryApi } from './create_task.js';
import { useTranslation } from './translation_context';
import './gitlab_project_picker.css';

// TaskDiscoveryService.jira_projects caps each filtered response at 200.
const PROJECT_LIMIT = 200;
const projectLabel = project => `${project.key} — ${project.name}`;

export default function JiraProjectPicker({ connection, disabled, selected, onChange }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [projects, setProjects] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const query = search.trim().toLowerCase();
  const remoteQuery = projects?.length >= PROJECT_LIMIT ? query : '';
  const loading = !error && (!projects || (remoteQuery !== '' && result?.query !== remoteQuery));
  const options = remoteQuery && result?.query === remoteQuery
    ? result.rows
    : (projects || []).filter(project =>
      project.key.toLowerCase().includes(query) || project.name.toLowerCase().includes(query));

  function close() {
    setOpen(false);
    setSearch('');
    setActive(0);
    setError('');
    setResult(null);
  }

  useEffect(() => {
    close();
    setProjects(null);
  }, [connection, disabled]);

  useEffect(() => {
    setError('');
    if (!open || (projects && !remoteQuery)) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      taskDiscoveryApi.jiraProjects(remoteQuery).then(rows => {
        if (cancelled) return;
        if (remoteQuery) setResult({ query: remoteQuery, rows });
        else setProjects(rows);
      }).catch(err => {
        if (!cancelled) setError(err.message);
      });
    }, remoteQuery ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, projects, remoteQuery]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, query, result]);

  function choose(project) {
    onChange(project);
    close();
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (open) setActive(index => Math.max(0, Math.min(options.length - 1, index + step)));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (options[active]) choose(options[active]);
    }
  }

  return (
    <div>
      <label htmlFor="jira-target-project">{t('create_task_jira_project')}</label>
      <div className="jira-project-picker" onBlur={close}>
        <input id="jira-target-project" role="combobox" autoComplete="off" disabled={disabled}
          aria-autocomplete="list" aria-expanded={open} aria-controls={open ? 'jira-project-options' : undefined}
          aria-activedescendant={open && options[active] ? `jira-project-${active}` : undefined}
          value={open ? search : selected ? projectLabel(selected) : ''}
          placeholder={t(open ? 'create_task_jira_project_search_placeholder' : 'create_task_jira_project_placeholder')}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={event => {
            setSearch(!open && selected ? event.nativeEvent.data || '' : event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown} />
        <ChevronDown size={16} aria-hidden="true" />
        {open && <div className="gitlab-project-dropdown">
          <div ref={list} id="jira-project-options" role="listbox" aria-label={t('create_task_jira_project_search')} aria-busy={loading}>
            {options.map((project, index) => (
              <button key={project.key} id={`jira-project-${index}`} type="button" role="option" tabIndex={-1}
                aria-selected={selected?.key === project.key}
                className={`gitlab-project-option ${active === index ? 'active' : ''}`}
                onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)}
                onClick={() => choose(project)}>
                <bdi>{projectLabel(project)}</bdi>
              </button>
            ))}
          </div>
          {loading && <p role="status">{t('create_task_loading')}</p>}
          {error && <p role="alert">{error}</p>}
          {!loading && !error && !options.length && <p role="status">{t('no_projects')}</p>}
        </div>}
      </div>
    </div>
  );
}
