import { stageLabel } from './sdlc_automation.js';
import { projectCatalog } from './workflow_stages.js';
import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import { t, tf, formatNumber } from './i18n';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Check, Folder, Grid2x2, List, KeyRound, Link2, Lock, Pencil, Plus, RefreshCw,
  ShieldCheck, Trash2, UserRound, Users, X,
} from 'lucide-react';
import { ModalShell, confirmDialog, InfoHint } from './ui.jsx';
import { authJson, isSuperAdmin, isTeamAdmin, revokeSession, saveSession } from './auth.js';
import './projects.css';
import './team_admin.css';

const json = body => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const slugFromName = value => value.trim().toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 60);

const LOGIN_ROLES = [
  { id: 'member', get label() { return t('team_role_regular_user'); }, get description() { return t('team_role_regular_user_hint'); }, Icon: UserRound },
  { id: 'admin', get label() { return t('team_role_team_admin'); }, get description() { return t('team_role_team_admin_hint'); }, Icon: Users },
  { id: 'super', get label() { return t('team_role_super_admin'); }, get description() { return t('team_role_super_admin_hint'); }, Icon: ShieldCheck },
];

const ACCESS_DENIED = {
  get member() { return t('team_no_access_not_member'); },
  get admin() { return t('team_no_access_not_team_admin'); },
  get super() { return t('team_no_access_not_super_admin'); },
};

function canAccessPanel(session, targetMode) {
  if (!session) return false;
  if (targetMode === 'super') return isSuperAdmin(session);
  if (targetMode === 'admin') return isTeamAdmin(session);
  return isSuperAdmin(session) || (session.memberships || []).some(item => item?.is_active !== false);
}

export function AdminLoginModal({ mode = 'admin', onClose = () => {}, onSuccess, onSwitchMode, gate = false }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedMode, setSelectedMode] = useState(() => LOGIN_ROLES.some(role => role.id === mode) ? mode : 'member');

  useEffect(() => {
    setSelectedMode(LOGIN_ROLES.some(role => role.id === mode) ? mode : 'member');
  }, [mode]);

  useEffect(() => {
    setError('');
  }, [selectedMode]);

  const activeRole = LOGIN_ROLES.find(role => role.id === selectedMode) || LOGIN_ROLES[0];
  const ActiveIcon = activeRole.Icon;

  function switchMode(nextMode) {
    setSelectedMode(nextMode);
    onSwitchMode?.(nextMode);
  }

  async function submit(event) {
    event.preventDefault();
    const targetMode = selectedMode;
    setBusy(true);
    setError('');
    try {
      const session = await authJson('/api/auth/login', json({ username: username.trim(), password }));
      if (!canAccessPanel(session, targetMode)) {
        await revokeSession(session);
        throw new Error(ACCESS_DENIED[targetMode] || t('team_no_access'));
      }
      saveSession(session);
      onSuccess?.(session, targetMode);
      if (!gate) onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const label = tf('team_enter_panel_named', activeRole.label);
  const form = (
      <form className="team-admin-login" aria-label={label} onSubmit={submit}>
        {gate&&<div className="tl-login-brand" dir="ltr">TaskLoom</div>}
        <div className="team-admin-login-head">
          <span className="team-admin-login-icon"><ActiveIcon size={21}/></span>
          <div>
            <h2>{t('team_enter_panel')} {activeRole.label}</h2>
            <p>{activeRole.description}</p>
          </div>
        </div>
        <div className="team-admin-login-roles" role="group" aria-label={t('team_enter_as')}>
          {LOGIN_ROLES.map(item => {
            const RoleIcon = item.Icon;
            return (
              <button key={item.id} type="button" aria-pressed={selectedMode === item.id}
                className={`team-admin-login-role ${selectedMode === item.id ? 'active' : ''}`}
                disabled={busy} onClick={() => switchMode(item.id)}>
                <RoleIcon size={19}/>
                <strong>{item.label}</strong>
              </button>
            );
          })}
        </div>
        <label>{t('create_task_jira_username')}<input dir="ltr" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required autoFocus={!gate} />
        </label>
        <label>{t('create_task_jira_password')}<input dir="ltr" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
        </label>
        {error && <p className="sdlc-error" role="alert">{error}</p>}
        <div className="sdlc-form-row">
          <button className="sdlc-btn sdlc-btn-primary" disabled={busy}>{busy ? t('team_entering') : t('team_enter')}</button>
          {!gate && <button className="sdlc-btn sdlc-btn-secondary" type="button" onClick={onClose}>{t('dialog_cancel_button')}</button>}
        </div>
      </form>
  );

  // The sign-in page has no underlying workspace to lock or hide.
  if (gate) return form;
  return <ModalShell label={label} onClose={onClose}>{form}</ModalShell>;
}

function DirectorySearch({query,setQuery,total,count}) {
  return <div className="tl-directory-search">
    <input type="search" value={query} aria-label={t('directory_search')} placeholder={t('directory_search')}
      onChange={event=>setQuery(event.target.value)}/>
    <output dir="ltr">{formatNumber(count)} / {formatNumber(total)}</output>
  </div>;
}

function directoryMatches(query,...values) {
  const clean=value=>String(value??'').toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,'');
  return values.some(value=>clean(value).includes(clean(query)));
}

function TeamDirectory({teams, adminUsers, usersPending, projectTeams, teamView, openManagerEdit}) {
  const [query,setQuery]=useState('');
  if (!teams.length) return null;
  const rows = teams.filter(row=>directoryMatches(query,row.name,row.slug,row.id,row.owner_display_name,row.owner_username)).map(row => {
    const owner = adminUsers.find(user => user.id === row.owner_user_id);
    const username = row.owner_username || owner?.username;
    const name = row.owner_display_name || owner?.display_name || username || '\u2014';
    const members = adminUsers.filter(user => user.memberships?.some(link => link.team_id === row.id));
    const links = projectTeams?.filter(link => link.team_id === row.id);
    const users = usersPending ? '\u2026' : formatNumber(members.length);
    const projects = links ? formatNumber(links.length) : '\u2026';
    const manager = <div className="team-manager-name">
      <strong><bdi>{name}</bdi></strong>
      {username && username !== name && <small dir="ltr">{username}</small>}
    </div>;
    const edit = <button type="button" className="tl-link team-directory-edit" onClick={() => openManagerEdit(row)}
      title={t('team_edit_admin')} aria-label={tf('team_edit_admin_named', row.name)}><Pencil size={15}/></button>;

    if (teamView === 'grid') return (
      <article key={row.id} className="tl-panel project-card">
        <header className="project-card-head">
          <span className="project-card-icon"><Users size={16}/></span>
          <div><h3><bdi>{row.name}</bdi></h3><p><bdi>{row.slug}</bdi></p></div>
        </header>
        {row.description && <div className="project-card-meta">{row.description}</div>}
        <dl className="project-card-stats">
          <div><dt>{t('team_users')}</dt><dd>{users}</dd></div>
          <div><dt>{t('projects')}</dt><dd>{projects}</dd></div>
        </dl>
        <footer className="project-card-foot">
          <div><span className="project-card-meta">{t('team_role_team_admin')}</span>{manager}</div>
          {edit}
        </footer>
      </article>
    );
    return <tr key={row.id}>
      <td><strong><bdi>{row.name}</bdi></strong><small dir="ltr">{row.slug}</small></td>
      <td>{manager}</td><td>{users}</td><td>{projects}</td>
      <td>{row.description || '\u2014'}</td><td>{edit}</td>
    </tr>;
  });
  return <>
    <DirectorySearch query={query} setQuery={setQuery} total={teams.length} count={rows.length}/>
    {!rows.length ? <p className="team-admin-empty">{t('directory_empty')}</p>
    : teamView === 'grid' ? <div className="projects-grid team-directory">{rows}</div>
    : <div className="tl-panel team-directory">
    <table className="projects-table" aria-label={t('team_teams_title')}>
      <thead><tr>
        {['team_team_name', 'team_role_team_admin', 'team_users', 'projects', 'team_description'].map(key =>
          <th scope="col" key={key}>{t(key)}</th>)}
        <th scope="col" aria-label={t('team_edit_admin')}/>
      </tr></thead>
      <tbody>{rows}</tbody>
    </table>
  </div>}
  </>;
}

function useDirectoryView(section, viewer) {
  const key = 'taskloom.' + section + '.view.' + viewer;
  const [view, setView] = useState(() => localStorage.getItem(key) === 'list' ? 'list' : 'grid');
  return [view, mode => {
    localStorage.setItem(key, mode);
    setView(mode);
  }];
}

function ViewToggle({label, view, onChange}) {
  return <div className="projects-view-toggle" role="group" aria-label={label}>
    {['grid', 'list'].map(mode => (
      <button key={mode} type="button" className={view === mode ? 'active' : ''}
        title={t('projects_view_' + mode)} aria-label={t('projects_view_' + mode)}
        aria-pressed={view === mode} onClick={() => onChange(mode)}>
        {mode === 'grid' ? <Grid2x2 size={15}/> : <List size={15}/>}
      </button>
    ))}
  </div>;
}

function AdminDirectory({section, viewer, label, icon, hint, firstColumn, children}) {
  const [view, changeView] = useDirectoryView(section, viewer);
  const items = React.Children.toArray(children);
  const [query,setQuery]=useState('');
  const records = items.filter(item => item.type === AdminItemCard);
  const rows = records.filter(({props})=>directoryMatches(query,props.searchName||props.title,props.subtitle,props.searchId));
  const fields = React.Children.toArray(rows[0]?.props.children);
  const hasActions = rows.some(row => row.props.actions);
  return <>
    <div className="team-directory-head">
      <h2>{icon}{label}{hint}</h2>
      <ViewToggle label={label} view={view} onChange={changeView}/>
    </div>
    {records.length>0 && <DirectorySearch query={query} setQuery={setQuery} total={records.length} count={rows.length}/>}
    {!records.length ? children : !rows.length ? <p className="team-admin-empty">{t('directory_empty')}</p> : view === 'grid' ? <div className="team-admin-cards">{rows}</div> :
      <div className="tl-panel admin-directory-table">
        <table className="projects-table" aria-label={label}>
          <thead><tr>
            <th scope="col">{firstColumn}</th>
            {fields.map(({key, props: field}) => <th scope="col" key={key}>
              {field.label} {field.hint && <InfoHint label={field.label}>{field.hint}</InfoHint>}
            </th>)}
            {hasActions && <th scope="col">{t('table_header_actions')}</th>}
          </tr></thead>
          <tbody>{rows.map(({key, props: row}) => (
            <tr key={key} className={row.active ? 'admin-selected-role' : undefined}>
              <td><strong>{row.title}</strong>{row.subtitle && <small dir="ltr">{row.subtitle}</small>}</td>
              {React.Children.map(row.children, field => <td>{field.props.children}</td>)}
              {hasActions && <td><div className="team-admin-actions">{row.actions}</div></td>}
            </tr>
          ))}</tbody>
        </table>
      </div>}
  </>;
}

function AdminItemCard({ title, subtitle, actions, children, active }) {
  return (
    <article className="team-admin-item" data-selected={active || undefined}>
      <div className="team-admin-item-head">
        <div className="team-admin-item-title">
          <strong>{title}</strong>
          {subtitle ? <small dir="ltr">{subtitle}</small> : null}
        </div>
        {actions ? <div className="team-admin-actions" role="group" aria-label={t('table_header_actions')}>{actions}</div> : null}
      </div>
      {children ? <dl className="team-admin-item-fields">{children}</dl> : null}
    </article>
  );
}

function AdminItemField({ label, hint, wide, children }) {
  return (
    <div className={wide ? 'team-admin-field-wide' : undefined}>
      <dt className={hint ? 'team-admin-col-head' : undefined}>
        {label}
        {hint ? <InfoHint label={label}>{hint}</InfoHint> : null}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function adminStatusClass(active) {
  return active ? 'team-admin-status team-admin-status-active' : 'team-admin-status team-admin-status-inactive';
}

function MemberUsernameCombobox({ teamId, value, onChange }) {
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setOpen(false);
    setOptions([]);
    setActive(-1);
    setError('');
  }, [teamId]);

  useEffect(() => {
    if (!open || !teamId) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      setActive(-1);
      const params = new URLSearchParams();
      if (value.trim()) params.set('q', value.trim());
      const query = params.toString();
      authJson(`/api/team/${teamId}/user-options${query ? `?${query}` : ''}`, { signal: controller.signal })
        .then(rows => {
          if (controller.signal.aborted) return;
          setOptions(Array.isArray(rows) ? rows : []);
          setActive(-1);
        })
        .catch(err => {
          if (controller.signal.aborted) return;
          setOptions([]);
          setError(err.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, value.trim() ? 200 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [teamId, value, open]);

  function choose(option) {
    onChange(option.username);
    setOpen(false);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(-1);
        return;
      }
      if (!options.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(index => {
        if (index < 0) return step > 0 ? 0 : options.length - 1;
        return Math.max(0, Math.min(options.length - 1, index + step));
      });
      return;
    }
    if (event.key === 'Enter' && open && !loading && active >= 0 && options[active]) {
      event.preventDefault();
      choose(options[active]);
    }
  }

  return (
    <div className="team-admin-combobox-field">
      <label htmlFor="team-member-username">{t('create_task_jira_username')}</label>
      <div
        className="team-admin-combobox"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <input
          id="team-member-username"
          dir="ltr"
          role="combobox"
          autoComplete="off"
          required
          aria-autocomplete="list"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls="team-member-user-options"
          aria-activedescendant={open && active >= 0 && options[active] ? `team-member-user-option-${active}` : undefined}
          value={value}
          placeholder={t('team_username_placeholder')}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={event => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {open && (
          <div className="team-admin-combobox-dropdown">
            <div className="team-admin-combobox-heading">{t('team_username_suggestions_heading')}</div>
            {loading && <Skeleton />}
            {error && <p className="sdlc-error" role="alert">{error}</p>}
            {!loading && !error && !options.length && (
              <p className="team-admin-combobox-status" role="status">{t('team_username_no_suggestions')}</p>
            )}
            <div id="team-member-user-options" role="listbox" aria-label={t('team_username_suggestions_heading')} aria-busy={loading}>
              {!loading && options.map((option, index) => (
                <button
                  key={option.id}
                  id={`team-member-user-option-${index}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={active === index}
                  className={`team-admin-combobox-option ${active === index ? 'active' : ''}`}
                  onMouseDown={event => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(option)}
                >
                  <span>
                    <strong dir="ltr">{option.username}</strong>
                    {option.display_name && option.display_name !== option.username && <small>{option.display_name}</small>}
                  </span>
                  {option.is_active === false && <em>{t('disabled')}</em>}
                </button>
              ))}
            </div>
            <p className="team-admin-combobox-footnote">{t('team_username_existing_or_new_hint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TeamAdminPanel({ session, tab: controlledTab, onTabChange }) {
  const [teams, setTeams] = useState([]);
  const [teamId, setTeamId] = useState('');
  const [internalTab, setInternalTab] = useState(() => (isSuperAdmin(session) ? 'new-team' : 'members'));
  const tab = controlledTab ?? internalTab;
  const setTab = onTabChange ?? setInternalTab;
  const [members, setMembers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [linkedProjects, setLinkedProjects] = useState([]);
  const [projects, setProjects] = useState([]);
  const [stages, setStages] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const viewer = session?.user?.id || 'admin';
  const [teamView, setTeamView] = useDirectoryView('teams', viewer);
  const [teamsPending, setTeamsPending] = useState(true);
  const [loadedTeam, setLoadedTeam] = useState(null);
  const [usersPending, setUsersPending] = useState(true);
  const [tabPending, setTabPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [memberForm, setMemberForm] = useState({ username: '', display_name: '', password: '', membership_role: 'member', role_id: '' });
  const [roleForm, setRoleForm] = useState({ name: '', description: '' });
  const [assignmentForm, setAssignmentForm] = useState({ user_id: '', role_id: '', project_id: '', stage_id: '' });
  const scopeProject = projects.find(row => row.id === assignmentForm.project_id);
  const scopeStages = projectCatalog(stages, scopeProject)
    .filter(row => !row.archived && (!scopeProject || scopeProject.workflow?.stages?.includes(row.id)));

  const [projectToLink, setProjectToLink] = useState('');
  const [adminUsers, setAdminUsers] = useState([]);
  const [newTeamForm, setNewTeamForm] = useState({
    name: '', slug: '', description: '', owner_username: '', owner_display_name: '', owner_password: '',
  });
  const [creatingTeam, setCreatingTeam] = useState(false);
  // An owner that already exists can be picked without a password; a new username needs one.
  const existingOwner = adminUsers.some(u => u.username && u.username.toLowerCase() === newTeamForm.owner_username.trim().toLowerCase());
  const [managerEdit, setManagerEdit] = useState(null);
  const [managerForm, setManagerForm] = useState({ user_id: '', username: '', display_name: '', password: '', is_active: true });
  const [savingManager, setSavingManager] = useState(false);

  const team = useMemo(() => teams.find(row => row.id === teamId) || null, [teams, teamId]);
  const selectedRole = useMemo(() => roles.find(row => row.id === selectedRoleId) || null, [roles, selectedRoleId]);
  const availableProjects = useMemo(
    () => projects.filter(project => !linkedProjects.some(link => link.project_id === project.id)),
    [projects, linkedProjects],
  );
  const [projectTeams, setProjectTeams] = useState(null);
  const [unowned, setUnowned] = useState([]);
  const [draftId, setDraftId] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const managerOptions = useMemo(() => {
    if (!managerEdit) return adminUsers;
    if (!managerEdit.owner_user_id || adminUsers.some(user => user.id === managerEdit.owner_user_id)) return adminUsers;
    return [{
      id: managerEdit.owner_user_id,
      username: managerEdit.owner_username || '',
      display_name: managerEdit.owner_display_name || '',
      is_active: true,
    }, ...adminUsers];
  }, [adminUsers, managerEdit]);
  const canGrantTeamAdmin = isSuperAdmin(session);
  const superAdmin = canGrantTeamAdmin;

  useEffect(() => {
    if (!session?.token) return;
    refreshTeams().catch(err => setError(err.message)).finally(() => setTeamsPending(false));
  }, [session?.token]);

  useEffect(() => {
    if (!superAdmin) return;
    refreshAdminUsers().finally(() => setUsersPending(false));
  }, [superAdmin]);

  useEffect(() => {
    authJson('/api/sdlc/projects').then(setProjects).catch(() => {});
    authJson('/api/sdlc/stages').then(rows => setStages(rows.filter(row => !row.archived))).catch(() => {});
  }, []);

  useEffect(() => {
    if (superAdmin || !teamId) return;
    reload();
  }, [teamId, superAdmin]);

  async function refreshTeams(preferredId) {
    const rows = await authJson('/api/team');
    setTeams(rows);
    if (preferredId) setTeamId(preferredId);
    else if (rows.length && !rows.some(row => row.id === teamId)) setTeamId(rows[0].id);
    return rows;
  }

  useEffect(() => {
    if (!superAdmin || tab !== 'users') return;
    let active = true;
    setTabPending(true);
    authJson('/api/admin/unowned-conversations')
      .then(rows => { if (active) setUnowned(rows); })
      .catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setTabPending(false); });
    return () => { active = false; };
  }, [superAdmin, tab]);

  useEffect(() => {
    if (!superAdmin || !['projects', 'new-team'].includes(tab)) return;
    let active = true;
    setTabPending(true);
    authJson('/api/admin/project-teams').then(rows => { if (active) setProjectTeams(rows); })
      .catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setTabPending(false); });
    return () => { active = false; };
  }, [superAdmin, tab, projects]);

  async function assignConversation(event) {
    event.preventDefault();
    const user = adminUsers.find(u => u.id === newOwner);
    const item = unowned.find(row => row.id === draftId);
    if (!user || !item || !await confirmDialog(tf('assign_chat_confirm', item.title, user.username))) return;
    try {
      await authJson('/api/admin/unowned-conversations/' + encodeURIComponent(draftId) + '/' + newOwner, {method: 'PUT'});
      setUnowned(rows => rows.filter(row => row.id !== draftId));
      setDraftId('');
      setNewOwner('');
      setNotice(t('assign_chat_done'));
    } catch (err) { setError(err.message); }
  }

  function refreshAdminUsers() {
    return authJson('/api/admin/users').then(setAdminUsers).catch(() => {});
  }

  async function toggleAdminUser(user) {
    setError('');
    setNotice('');
    try {
      const updated = await authJson(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: user.is_active === false }),
      });
      setAdminUsers(rows => rows.map(row => (row.id === user.id ? { ...row, ...updated } : row)));
      setNotice(tf(user.is_active === false ? 'team_user_enabled_notice' : 'team_user_disabled_notice', user.username));
    } catch (err) {
      setError(err.message);
    }
  }

  useLive('access projects', refreshCurrent);

  async function refreshCurrent() {
    setError('');
    try {
      await refreshTeams(superAdmin ? undefined : teamId || undefined);
      if (superAdmin) {
        await Promise.all([
          refreshAdminUsers(),
          authJson('/api/admin/project-teams').then(setProjectTeams),
          authJson('/api/sdlc/projects').then(setProjects).catch(() => {}),
        ]);
      } else if (teamId) {
        await reload();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function createTeam(event) {
    event.preventDefault();
    if (creatingTeam) return;
    setCreatingTeam(true);
    setError('');
    setNotice('');
    const ownerUsername = newTeamForm.owner_username.trim();
    try {
      const slug = newTeamForm.slug.trim() || slugFromName(newTeamForm.name) || `team-${Date.now().toString(36)}`;
      const created = await authJson('/api/admin/teams', json({
        name: newTeamForm.name.trim(),
        slug,
        description: newTeamForm.description.trim(),
        owner_username: ownerUsername,
        owner_display_name: newTeamForm.owner_display_name.trim(),
        owner_password: newTeamForm.owner_password,
      }));
      setNewTeamForm({
        name: '', slug: '', description: '', owner_username: '', owner_display_name: '', owner_password: '',
      });
      await refreshTeams(created.id);
      await refreshAdminUsers();
      setNotice(tf('team_team_created', created.name, created.owner?.username || ownerUsername));
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingTeam(false);
    }
  }

  function openManagerEdit(teamRow) {
    const owner = adminUsers.find(user => user.id === teamRow.owner_user_id);
    setManagerForm({
      user_id: teamRow.owner_user_id || '',
      username: teamRow.owner_username || owner?.username || '',
      display_name: owner ? (owner.display_name || '') : (teamRow.owner_display_name || ''),
      password: '',
      is_active: owner ? owner.is_active !== false : true,
    });
    setManagerEdit(teamRow);
    setError('');
    setNotice('');
  }

  function closeManagerEdit() {
    setManagerEdit(null);
    setError('');
  }

  function selectManager(userId) {
    const user = managerOptions.find(item => item.id === userId);
    setManagerForm(form => ({
      ...form,
      user_id: userId,
      username: user?.username || '',
      display_name: user?.display_name || '',
      is_active: user?.is_active !== false,
      password: '',
    }));
  }

  async function saveManager(event) {
    event.preventDefault();
    if (!managerEdit || savingManager) return;
    const targetId = managerForm.user_id || managerEdit.owner_user_id;
    if (!targetId) {
      setError(t('team_team_admin_unknown'));
      return;
    }
    setSavingManager(true);
    setError('');
    setNotice('');
    try {
      const updated = await authJson(`/api/admin/users/${targetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: managerForm.username.trim(),
          display_name: managerForm.display_name.trim(),
          is_active: managerForm.is_active,
        }),
      });
      if (managerForm.password) {
        await authJson(`/api/admin/users/${targetId}/password`, json({ password: managerForm.password }));
      }
      if (targetId !== managerEdit.owner_user_id) {
        await authJson(`/api/admin/teams/${managerEdit.id}/owner`, json({ user_id: targetId }));
      }
      if (updated?.id) {
        setAdminUsers(rows => rows.map(row => row.id === updated.id ? { ...row, ...updated } : row));
      }
      const teamName = managerEdit.name;
      setManagerEdit(null);
      setNotice(tf('team_team_admin_updated', teamName));
      await Promise.all([refreshTeams(), refreshAdminUsers()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingManager(false);
    }
  }

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const [memberRows, roleRows, assignmentRows, projectRows, permissionRows] = await Promise.all([
        authJson(`/api/team/${teamId}/members`),
        authJson(`/api/team/${teamId}/roles`),
        authJson(`/api/team/${teamId}/assignments`),
        authJson(`/api/team/${teamId}/projects`),
        authJson(`/api/team/${teamId}/permissions`),
      ]);
      setMembers(memberRows);
      setRoles(roleRows);
      setAssignments(assignmentRows);
      setLinkedProjects(projectRows);
      setPermissions(permissionRows);
      if (!selectedRoleId && roleRows.length) setSelectedRoleId(roleRows[0].id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadedTeam(teamId);
      setLoading(false);
    }
  }

  async function createMember(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      const created = await authJson(`/api/team/${teamId}/members`, json({
        username: memberForm.username.trim(),
        display_name: memberForm.display_name.trim(),
        password: memberForm.password || null,
        membership_role: memberForm.membership_role,
        role_id: memberForm.role_id || null,
      }));
      setMemberForm({ username: '', display_name: '', password: '', membership_role: 'member', role_id: '' });
      setNotice(t(created?.created === false ? 'team_member_attached' : 'team_member_created'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleMember(member) {
    setError('');
    try {
      await authJson(`/api/team/${teamId}/members/${member.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !member.is_active }),
      });
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    if (!resetTarget) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/members/${resetTarget.user_id}/password`, json({ password: newPassword }));
      setNotice(tf('team_password_changed_for', resetTarget.username));
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function createRole(event) {
    event.preventDefault();
    setError('');
    try {
      const role = await authJson(`/api/team/${teamId}/roles`, json(roleForm));
      setRoleForm({ name: '', description: '' });
      setSelectedRoleId(role.id);
      setNotice(t('team_role_created'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePermissions(selected) {
    if (!selectedRole) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: selected }),
      });
      setNotice(t('team_role_permissions_saved'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteRole(role) {
    if (!await confirmDialog(tf('team_role_delete_confirm', role.name), { danger: true })) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/roles/${role.id}`, { method: 'DELETE' });
      setSelectedRoleId('');
      setNotice(t('team_role_deleted'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createAssignment(event) {
    event.preventDefault();
    setError('');
    try {
      await authJson(`/api/team/${teamId}/assignments`, json({
        user_id: assignmentForm.user_id,
        role_id: assignmentForm.role_id,
        project_id: assignmentForm.project_id || null,
        stage_id: assignmentForm.stage_id || null,
      }));
      setAssignmentForm({ user_id: '', role_id: '', project_id: '', stage_id: '' });
      setNotice(t('team_scope_added'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteAssignment(assignment) {
    if (!await confirmDialog(t('team_scope_delete_confirm'), { danger: true })) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/assignments/${assignment.id}`, { method: 'DELETE' });
      setNotice(t('team_scope_deleted'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function linkProject(event) {
    event.preventDefault();
    if (!projectToLink) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/projects`, json({ project_id: projectToLink }));
      setProjectToLink('');
      setNotice(t('team_project_connected'));
      if (superAdmin) setProjectTeams(await authJson('/api/admin/project-teams'));
      else await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function unlinkProject(project) {
    if (!await confirmDialog(tf('team_project_disconnect_confirm', project.project_id), { danger: true })) return;
    setError('');
    try {
      await authJson(`/api/team/${teamId}/projects/${encodeURIComponent(project.project_id)}`, { method: 'DELETE' });
      setNotice(t('team_project_disconnected'));
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!session?.token) {
    return <main className="team-admin-page"><p className="sdlc-error">{t('team_admin_login_first')}</p></main>;
  }

  if (!isTeamAdmin(session)) {
    return <main className="team-admin-page"><p className="sdlc-error">{t('team_account_no_team_admin_access')}</p></main>;
  }

  return (
    <main className="team-admin-page">
      <header className="team-admin-heading">
        <div className="team-admin-hero">
          <div className="team-admin-hero-main">
            <div className="team-admin-hero-meta">
              <span className="team-admin-kicker">{superAdmin ? 'TASKLOOM / SUPER ADMIN' : 'TASKLOOM / TEAM ADMIN'}</span>
              <span className="team-admin-role-pill">
                {superAdmin ? <ShieldCheck size={13}/> : <Users size={13}/>}
                {superAdmin ? t('team_role_super_admin') : t('team_role_team_admin')}
              </span>
            </div>
            <h1>{superAdmin ? t('team_global_admin_panel') : t('team_team_admin_panel')}</h1>
            <p>{superAdmin ? t('team_global_admin_intro') : t('team_team_admin_intro')}</p>
          </div>
          <div className="team-admin-heading-actions">
            <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={refreshCurrent} disabled={loading}>
              <RefreshCw size={15}/>{loading ? t('team_updating') : t('update')}
            </button>
          </div>
        </div>
      </header>

      {!superAdmin && teams.length > 1 && (
        <label className="team-admin-team-picker">{t('team_team_to_manage')}<select value={teamId} onChange={event => setTeamId(event.target.value)}>
            {teams.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </label>
      )}
      {!superAdmin && team && <div className="team-admin-team-name"><Users size={16}/><strong>{team.name}</strong><span dir="ltr">{team.slug}</span></div>}
      {notice && <p className="team-admin-notice" role="status">{notice}</p>}
      {error && <p className="sdlc-error" role="alert">{error}</p>}

      <nav className="team-admin-tabs" aria-label={t('team_admin_panel_sections')}>
        {(superAdmin ? [
          ['new-team', t('team_create_team'), Plus],
          ['users', t('team_users'), UserRound],
          ['projects', t('projects'), Folder],
        ] : [
          ['members', t('team_members'), Users],
          ['roles', t('team_roles_and_permissions'), KeyRound],
          ['assignments', t('team_project_stage_scope'), Link2],
          ['projects', t('projects'), Folder],
        ]).map(([id, label, Icon]) => (
          <button key={id} type="button" className={`team-admin-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            <Icon size={16}/>{label}
          </button>
        ))}
      </nav>

      {teamsPending || (superAdmin ? (tab === 'users' && usersPending) || (tab !== 'new-team' && tabPending) : teamId && loadedTeam !== teamId)
        ? <Skeleton variant="table" count={5} /> : <>

      {superAdmin && tab === 'new-team' && (
        <section className="team-admin-grid">
          <form className="team-admin-card" onSubmit={createTeam}>
            <h2><Plus size={17}/>{t('team_new_team')}<InfoHint className="team-admin-title-hint" label={t('team_new_team')}>{t('team_admin_credentials_note')}</InfoHint></h2>
            <label>{t('team_team_name')}<input value={newTeamForm.name} onChange={event => setNewTeamForm({ ...newTeamForm, name: event.target.value })} required /></label>
            <label><span className="team-admin-label-row">{t('team_team_id_optional')}<InfoHint label={t('team_team_id_optional')}>{t('team_team_id_hint')}</InfoHint></span><input dir="ltr" value={newTeamForm.slug} placeholder="delivery" pattern="[a-z0-9-]*"
                onChange={event => setNewTeamForm({ ...newTeamForm, slug: event.target.value.toLowerCase() })} />
            </label>
            <label>{t('team_description')}<textarea rows={2} value={newTeamForm.description} onChange={event => setNewTeamForm({ ...newTeamForm, description: event.target.value })} /></label>
            <label>{t('team_admin_username')}<input dir="ltr" autoComplete="off" value={newTeamForm.owner_username} onChange={event => setNewTeamForm({ ...newTeamForm, owner_username: event.target.value })} required /></label>
            <label>{t('team_admin_display_name')}<input value={newTeamForm.owner_display_name} onChange={event => setNewTeamForm({ ...newTeamForm, owner_display_name: event.target.value })} /></label>
            <label>{t('team_admin_password')}<input dir="ltr" type="password" autoComplete="new-password" value={newTeamForm.owner_password} placeholder={existingOwner ? t('team_admin_password_optional') : ''} minLength={existingOwner ? undefined : 8} onChange={event => setNewTeamForm({ ...newTeamForm, owner_password: event.target.value })} required={!existingOwner} /></label>
            <button className="sdlc-btn sdlc-btn-primary" disabled={creatingTeam}>{creatingTeam ? t('team_creating') : t('team_create_team_and_admin')}</button>
          </form>
          <div className="team-admin-card">
            <div className="team-directory-head">
              <h2><Users size={17}/>{t('team_teams_title')}</h2>
              <ViewToggle label={t('team_teams_title')} view={teamView} onChange={setTeamView}/>
            </div>
            <TeamDirectory {...{teams, adminUsers, usersPending, projectTeams, teamView, openManagerEdit}}/>
              {!teams.length && <p className="team-admin-empty">{t('team_no_teams_yet')}</p>}
          </div>
        </section>
      )}

      {superAdmin && tab === 'users' && (
        <section className="team-admin-grid">
          {unowned.length > 0 && <form className="team-admin-card team-admin-wide" onSubmit={assignConversation}>
            <h2>{t('assign_chat')} ({unowned.length})</h2>
            <label>{t('assign_chat_select')}
              <select required value={draftId} onChange={event => setDraftId(event.target.value)}>
                <option value="">—</option>
                {unowned.map(row => <option key={row.id} value={row.id}>{row.title} · {row.id}</option>)}
              </select>
            </label>
            <label>{t('team_user')}
              <select required value={newOwner} onChange={event => setNewOwner(event.target.value)}>
                <option value="">—</option>
                {adminUsers.filter(user => user.is_active && !user.is_super_admin).map(user =>
                  <option value={user.id} key={user.id}>{user.username}</option>)}
              </select>
            </label>
            <button className="sdlc-btn sdlc-btn-primary" disabled={!draftId || !newOwner}>{t('assign_chat')}</button>
          </form>}
          <div className="team-admin-card team-admin-wide">
            <AdminDirectory key="users" section="users" viewer={viewer} label={t('team_users_title')}
              icon={<UserRound size={17}/>} firstColumn={t('team_user')} hint={<InfoHint className="team-admin-title-hint" label={t('team_users_title')}>{t('team_users_unique_note')}</InfoHint>}>
              {adminUsers.map(user => (
                <AdminItemCard key={user.id} searchId={user.id} title={user.display_name || user.username} subtitle={user.username}
                  actions={
                    <button
                      type="button"
                      disabled={user.id === session?.user?.id}
                      onClick={() => toggleAdminUser(user)}
                      title={user.id === session?.user?.id ? t('team_admin_self_disable_forbidden') : (user.is_active === false ? t('enable') : t('disable'))}
                    >
                      {user.is_active === false ? <Check size={14}/> : <X size={14}/>}
                    </button>
                  }>
                  <AdminItemField label={t('team_user_teams')} wide>
                    <span className="team-admin-user-teams">
                      {(user.memberships || []).length
                        ? (user.memberships || []).map(row => (
                          <span className="team-admin-team-chip" key={row.team_id} title={row.membership_role === 'team_admin' ? t('team_member_team_admin') : t('team_member_regular')}>
                            {row.team_name || row.team_id}
                          </span>
                        ))
                        : <span className="team-admin-muted">{t('team_user_no_team')}</span>}
                    </span>
                  </AdminItemField>
                  <AdminItemField label={t('team_type')}>{user.is_super_admin ? t('team_role_global_admin') : t('team_user')}</AdminItemField>
                  <AdminItemField label={t('git_tasks_col_status')} hint={t('team_member_status_help')}>
                    <span className={adminStatusClass(user.is_active !== false)}>{user.is_active === false ? t('disabled') : t('enabled')}</span>
                  </AdminItemField>
                </AdminItemCard>
              ))}
              {!adminUsers.length && <p className="team-admin-empty">{t('team_no_users_yet')}</p>}
            </AdminDirectory>
          </div>
        </section>
      )}

      {!superAdmin && !team && tab !== 'new-team' && (
        <p className="team-admin-hint">{t('team_select_team_first')}</p>
      )}

      {!superAdmin && team && tab === 'members' && (
        <section className="team-admin-grid">
          <form className="team-admin-card" onSubmit={createMember}>
            <h2><Plus size={17}/>{t('team_new_member')}<InfoHint className="team-admin-title-hint" label={t('team_new_member')}>{t('team_created_member_identity_note')}</InfoHint></h2>
            <MemberUsernameCombobox teamId={teamId} value={memberForm.username} onChange={username => setMemberForm(form => ({ ...form, username }))} />
            <label>{t('shared_stage_display_name')}<input value={memberForm.display_name} onChange={event => setMemberForm({ ...memberForm, display_name: event.target.value })} /></label>
            <label><span className="team-admin-label-row">{t('team_initial_password')}<InfoHint label={t('team_initial_password')}>{t('team_initial_password_hint')}</InfoHint></span><input dir="ltr" type="password" autoComplete="new-password" value={memberForm.password} onChange={event => setMemberForm({ ...memberForm, password: event.target.value })} minLength={8} /></label>
            <label>{t('team_membership_type')}<select value={memberForm.membership_role} onChange={event => setMemberForm({ ...memberForm, membership_role: event.target.value })}>
                <option value="member">{t('team_member_regular')}</option>
                {canGrantTeamAdmin && <option value="team_admin">{t('team_member_team_admin')}</option>}
              </select>
            </label>
            <label>{t('team_default_role')}<select value={memberForm.role_id} onChange={event => setMemberForm({ ...memberForm, role_id: event.target.value })}>
                <option value="">{t('team_default_role_member')}</option>
                {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <button className="sdlc-btn sdlc-btn-primary" disabled={loading}><Plus size={15}/>{t('team_create_member')}</button>
          </form>

          <div className="team-admin-card">
            <AdminDirectory key="members" section="members" viewer={viewer} label={t('team_team_members_title')}
              icon={<Users size={17}/>} firstColumn={t('team_user')}>
              {members.map(member => (
                <AdminItemCard key={member.user_id} searchId={member.user_id} title={member.display_name || member.username} subtitle={member.username}
                  actions={<>
                    <button type="button" onClick={() => toggleMember(member)} title={member.is_active ? t('disable') : t('enable')}>{member.is_active ? <X size={14}/> : <Check size={14}/>}</button>
                    <button type="button" onClick={() => { setResetTarget(member); setNewPassword(''); }} title={t('team_set_password')}><Lock size={14}/></button>
                  </>}>
                  <AdminItemField label={t('team_type')}>{member.membership_role === 'team_admin' ? t('team_member_team_admin') : t('team_member_regular')}</AdminItemField>
                  <AdminItemField label={t('git_tasks_col_status')} hint={t('team_member_status_help')}>
                    <span className={adminStatusClass(member.is_active)}>{member.is_active ? t('enabled') : t('disabled')}</span>
                  </AdminItemField>
                  <AdminItemField label={t('team_review_identity')} wide>
                    {member.review_member_id ? <bdi dir="ltr">{member.review_member_id}</bdi> : <span className="team-admin-muted">—</span>}
                  </AdminItemField>
                </AdminItemCard>
              ))}
              {!members.length && <p className="team-admin-empty">{t('team_no_members_yet')}</p>}
            </AdminDirectory>
          </div>
        </section>
      )}

      {!superAdmin && team && tab === 'roles' && (
        <section className="team-admin-grid">
          <form className="team-admin-card" onSubmit={createRole}>
            <h2><Plus size={17}/>{t('team_new_role')}</h2>
            <label>{t('team_role_name')}<input dir="ltr" value={roleForm.name} onChange={event => setRoleForm({ ...roleForm, name: event.target.value })} placeholder="qa_reviewer" required /></label>
            <label>{t('team_description')}<textarea rows={3} value={roleForm.description} onChange={event => setRoleForm({ ...roleForm, description: event.target.value })} /></label>
            <button className="sdlc-btn sdlc-btn-primary" disabled={loading}><Plus size={15}/>{t('team_create_role')}</button>
          </form>
          <div className="team-admin-card">
            <AdminDirectory key="roles" section="roles" viewer={viewer} label={t('team_team_roles_title')}
              icon={<KeyRound size={17}/>} firstColumn={t('team_role_name')}>
              {roles.map(role => (
                <AdminItemCard key={role.id} searchName={role.name} searchId={role.id} active={selectedRoleId === role.id}
                  title={<button type="button" className="tl-link admin-role-select" aria-pressed={selectedRoleId === role.id}
                    onClick={() => setSelectedRoleId(role.id)}>
                    {role.is_system && <ShieldCheck size={15}/>}{role.name}
                  </button>}
                  actions={!role.is_system && <button type="button" className="team-admin-icon-danger" onClick={() => deleteRole(role)} aria-label={tf('team_delete_named', role.name)}><Trash2 size={14}/></button>}>
                  <AdminItemField label={t('team_type')} wide>
                    {role.is_system ? t('team_system') : tf('team_permissions_count', role.permissions?.length || 0)}
                  </AdminItemField>
                  <AdminItemField label={t('team_description')} wide>{role.description || '—'}</AdminItemField>
                </AdminItemCard>
              ))}
            </AdminDirectory>
          </div>
          <div className="team-admin-card team-admin-wide">
            <h2><ShieldCheck size={17}/>{t('team_permissions_of')} {selectedRole ? selectedRole.name : t('team_role')}{selectedRole?.is_system && <InfoHint label={t('team_system')}>{t('team_system_role_readonly')}</InfoHint>}</h2>
            <div className="team-admin-permissions">
              {permissions.map(permission => {
                const checked = Boolean(selectedRole?.permissions?.includes(permission.key));
                return (
                  <label key={permission.key} className="team-admin-permission">
                    <input type="checkbox" checked={checked} disabled={!selectedRole || selectedRole.is_system}
                      onChange={event => {
                        const current = new Set(selectedRole?.permissions || []);
                        if (event.target.checked) current.add(permission.key); else current.delete(permission.key);
                        setRoles(rows => rows.map(row => row.id === selectedRole.id ? { ...row, permissions: [...current] } : row));
                      }} />
                    <span><strong>{permission.label}</strong><small dir="ltr">{permission.key}</small><em>{permission.description}</em></span>
                  </label>
                );
              })}
            </div>
            <button className="sdlc-btn sdlc-btn-primary" type="button" disabled={!selectedRole || selectedRole.is_system} onClick={() => savePermissions(selectedRole?.permissions || [])}>
              <Check size={15}/>{t('team_save_permissions')}</button>
          </div>
        </section>
      )}

      {!superAdmin && team && tab === 'assignments' && (
        <section className="team-admin-grid">
          <form className="team-admin-card" onSubmit={createAssignment}>
            <h2><Link2 size={17}/>{t('team_access_scope')}<InfoHint className="team-admin-title-hint" label={t('team_access_scope')}>{t('team_scope_hint')}</InfoHint></h2>
            <label>{t('team_member')}<select value={assignmentForm.user_id} onChange={event => setAssignmentForm({ ...assignmentForm, user_id: event.target.value })} required><option value="">{t('team_select_member')}</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.display_name || member.username}</option>)}</select></label>
            <label>{t('team_role')}<select value={assignmentForm.role_id} onChange={event => setAssignmentForm({ ...assignmentForm, role_id: event.target.value })} required><option value="">{t('team_select_role')}</option>{roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
            <label>{t('create_task_step_project')}<select value={assignmentForm.project_id} onChange={event => setAssignmentForm({ ...assignmentForm, project_id: event.target.value, stage_id: '' })}><option value="">{t('team_all_team_projects')}</option>{linkedProjects.map(link => <option key={link.project_id} value={link.project_id}>{projects.find(project => project.id === link.project_id)?.name || link.project_id}</option>)}</select></label>
            <label>{t('dashboard_stage_label')}<select value={assignmentForm.stage_id} onChange={event => setAssignmentForm({ ...assignmentForm, stage_id: event.target.value })}><option value="">{t('all_stages')}</option>{scopeStages.map(stage => <option key={stage.id} value={stage.id}>{stageLabel(stage.id, t, scopeStages)}</option>)}</select></label>
            <p className="team-admin-hint">{t('team_stage_owner_hint')}</p>
            <button className="sdlc-btn sdlc-btn-primary" disabled={loading}><Plus size={15}/>{t('team_add_scope')}</button>
          </form>
          <div className="team-admin-card">
            <AdminDirectory key="scopes" section="scopes" viewer={viewer} label={t('team_current_scopes')}
              icon={<Link2 size={17}/>} firstColumn={t('team_user')}>
              {assignments.map(assignment => (
                <AdminItemCard key={assignment.id} searchId={[assignment.project_id,assignment.stage_id,assignment.user_id].join(" ")} title={assignment.display_name || assignment.username} subtitle={assignment.username}
                  actions={<button type="button" onClick={() => deleteAssignment(assignment)} title={t('delete')}><Trash2 size={14}/></button>}>
                  <AdminItemField label={t('team_role')} wide>{assignment.role_name}</AdminItemField>
                  <AdminItemField label={t('create_task_step_project')}>
                    {assignment.project_id ? <bdi dir="ltr">{assignment.project_id}</bdi> : <span className="team-admin-muted">{t('team_all')}</span>}
                  </AdminItemField>
                  <AdminItemField label={t('dashboard_stage_label')}>
                    {assignment.stage_id
                      ? <><bdi dir="ltr">{assignment.stage_id}</bdi> <span className="team-admin-muted">{t('team_stage_owner_badge')}</span></>
                      : <span className="team-admin-muted">{t('team_all')}</span>}
                  </AdminItemField>
                </AdminItemCard>
              ))}
              {!assignments.length && <p className="team-admin-empty">{t('team_no_scopes_yet')}</p>}
            </AdminDirectory>
          </div>
        </section>
      )}

      {superAdmin && tab === 'projects' && (
        <section className="team-admin-grid">
          {projectTeams && projects.some(p => !projectTeams.some(row => row.project_id === p.id)) &&
            <form className="team-admin-card" onSubmit={linkProject}>
              <h2>{t('team_connect_project')}</h2>
              <label>{t('project')}<select required value={projectToLink} onChange={event => setProjectToLink(event.target.value)}>
                <option value="">—</option>
                {projects.filter(p => !projectTeams.some(row => row.project_id === p.id)).map(p =>
                  <option value={p.id} key={p.id}>{p.name}</option>)}
              </select></label>
              <label>{t('team_team_name')}<select required value={teamId} onChange={event => setTeamId(event.target.value)}>
                <option value="">—</option>
                {teams.filter(row => row.is_active).map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
              </select></label>
              <button className="sdlc-btn sdlc-btn-primary" disabled={!teamId || !projectToLink}>{t('team_connect_to_team')}</button>
            </form>}
          <div className="team-admin-card team-admin-wide">
            <AdminDirectory key="system-projects" section="system-projects" viewer={viewer} label={t('team_system_projects')}
              icon={<Folder size={17}/>} firstColumn={t('project')}>
              {projects.map(project => (
                <AdminItemCard key={project.id} title={project.name || project.id} subtitle={project.id}>
                  <AdminItemField label={t('team_team')}>
                    {teams.find(team => team.id === projectTeams?.find(row => row.project_id === project.id)?.team_id)?.name || '—'}
                  </AdminItemField>
                </AdminItemCard>
              ))}
              {!projects.length && <p className="team-admin-empty">{t('team_no_projects_yet')}</p>}
            </AdminDirectory>
          </div>
        </section>
      )}

      {!superAdmin && team && tab === 'projects' && (
        <section className="team-admin-grid">
          {availableProjects.length > 0 && <form className="team-admin-card" onSubmit={linkProject}>
            <h2><Plus size={17}/>{t('team_connect_project')}<InfoHint className="team-admin-title-hint" label={t('team_connect_project')}>{t('team_single_team_only')}</InfoHint></h2>
            <label>{t('create_task_step_project')}<select value={projectToLink} onChange={event => setProjectToLink(event.target.value)}><option value="">{t('select_project')}</option>{availableProjects.map(project => <option key={project.id} value={project.id}>{project.name || project.id}</option>)}</select></label>
            <button className="sdlc-btn sdlc-btn-primary" disabled={!projectToLink || loading}><Link2 size={15}/>{t('team_connect_to_team')}</button>
          </form>}
          <div className="team-admin-card">
            <AdminDirectory key="team-projects" section="team-projects" viewer={viewer} label={t('team_team_projects')}
              icon={<Folder size={17}/>} firstColumn={t('project')}>
              {linkedProjects.map(link => (
                <AdminItemCard key={link.project_id} title={projects.find(project => project.id === link.project_id)?.name || link.project_id} subtitle={link.project_id}
                  actions={<button type="button" onClick={() => unlinkProject(link)} title={t('team_disconnect')}><Trash2 size={14}/></button>} />
              ))}
              {!linkedProjects.length && <p className="team-admin-empty">{t('team_no_projects_connected')}</p>}
            </AdminDirectory>
          </div>
        </section>
      )}

      {superAdmin && managerEdit && (
        <ModalShell label={t('team_edit_admin')} onClose={closeManagerEdit}>
          <form className="team-admin-login" onSubmit={saveManager}>
            <div className="team-admin-login-head">
              <span className="team-admin-login-icon"><Pencil size={20}/></span>
              <div>
                <h2>{t('team_edit_admin')}<InfoHint label={t('team_edit_admin')}>{t('team_change_admin_note')}</InfoHint></h2>
                <p>{t('team_edit_admin_prefix')}{managerEdit.name}{t('team_edit_admin_suffix')}</p>
              </div>
            </div>
            <label>{t('team_role_team_admin')}<select value={managerForm.user_id} onChange={event => selectManager(event.target.value)} required>
                {managerOptions.map(user => (
                  <option key={user.id} value={user.id}>
                    {(user.display_name || user.username)} ({user.username}){user.is_active === false ? t('team_disabled_suffix') : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>{t('team_admin_username')}<input dir="ltr" autoComplete="off" value={managerForm.username}
                onChange={event => setManagerForm({ ...managerForm, username: event.target.value })} required />
            </label>
            <label>{t('team_admin_display_name')}<input value={managerForm.display_name}
                onChange={event => setManagerForm({ ...managerForm, display_name: event.target.value })} />
            </label>
            <label>{t('team_new_password_optional')}<input dir="ltr" type="password" autoComplete="new-password" minLength={8} value={managerForm.password}
                placeholder={t('team_fill_to_change_password')}
                onChange={event => setManagerForm({ ...managerForm, password: event.target.value })} />
            </label>
            <label><span className="team-admin-label-row">{t('team_admin_account_status')}<InfoHint label={t('team_admin_account_status')}>{t('team_admin_status_help')}</InfoHint></span><select value={managerForm.is_active ? 'active' : 'inactive'}
                onChange={event => setManagerForm({ ...managerForm, is_active: event.target.value === 'active' })}>
                <option value="active">{t('enabled')}</option>
                <option value="inactive">{t('disabled')}</option>
              </select>
            </label>
            {error && <p className="sdlc-error" role="alert">{error}</p>}
            <div className="sdlc-form-row">
              <button className="sdlc-btn sdlc-btn-primary" disabled={savingManager}>{savingManager ? t('team_saving') : t('team_save_changes')}</button>
              <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={closeManagerEdit}>{t('dialog_cancel_button')}</button>
            </div>
          </form>
        </ModalShell>
      )}

      {resetTarget && (
        <ModalShell label={t('team_set_member_password')} onClose={() => setResetTarget(null)}>
          <form className="team-admin-login" onSubmit={resetPassword}>
            <div className="team-admin-login-head">
              <span className="team-admin-login-icon"><Lock size={20}/></span>
              <div><h2>{t('team_new_password')}</h2><p>{t('team_for_label')} {resetTarget.display_name || resetTarget.username} {t('team_set_temp_password_hint')}</p></div>
            </div>
            <label>{t('team_new_password_short')}<input dir="ltr" type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} required autoFocus /></label>
            {error && <p className="sdlc-error" role="alert">{error}</p>}
            <div className="sdlc-form-row">
              <button className="sdlc-btn sdlc-btn-primary">{t('save')}</button>
              <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setResetTarget(null)}>{t('dialog_cancel_button')}</button>
            </div>
          </form>
        </ModalShell>
      )}
    </>}
    </main>
  );
}
