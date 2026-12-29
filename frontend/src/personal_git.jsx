import React, {useEffect, useState} from 'react';
import {ChevronDown, UserRound, X} from 'lucide-react';
import {authJson} from './auth.js';
import {t} from './i18n';
import {ModalShell} from './ui.jsx';

import './profile_credentials.css';

const AI_LABELS = {
  openai: 'OpenAI API', avalai: 'AvalAI API', anthropic: 'Anthropic API',
  codex: 'Codex API', claude: 'Claude Code OAuth', anthropic_auth: 'Anthropic Auth Token',
};

function Credential({label, account, endpoint, kind}) {
  const [mode, setMode] = useState(account.auth_mode === 'bearer' ? 'token' : account.auth_mode || 'token');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(account);
  const [notice, setNotice] = useState('');
  const jira = kind === 'jira';
  const saved = jira ? status.connected : status.token_saved;
  const identity = jira ? status.account : status.username;
  const secretLabel = jira && mode === 'cookie' ? t('create_task_jira_cookie') :
    jira && mode === 'basic' ? t('profile_jira_basic_secret') : t('profile_secret');

  async function change(form) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const fields = form && new FormData(form);
      const body = !form ? null : jira ? {
        auth_mode: mode, url: fields.get('url'), username: fields.get('username') || '', secret: fields.get('secret'),
      } : {token: fields.get('secret'), ...(status.url ? {url: status.url} : {})};
      const next = await authJson(endpoint, form ? {
        method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
      } : {method: 'DELETE'});
      setStatus(next);
      setNotice(t(form ? 'profile_saved' : 'profile_removed'));
      if (form) form.elements.secret.value = '';
      if (jira) {
        setMode(next.auth_mode === 'bearer' ? 'token' : next.auth_mode || 'token');
        window.dispatchEvent(new CustomEvent('taskloom-jira-changed', {detail: next}));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="profile-credential">
    <summary>
      <strong dir="ltr">{label}</strong>
      <span className={saved ? 'is-saved' : ''}>
        {saved ? <bdi>{identity || t('profile_saved')}</bdi> : t('profile_not_set')}
      </span>
      <ChevronDown size={16}/>
    </summary>
    <form className="sdlc-form-group" onSubmit={event => {event.preventDefault(); change(event.currentTarget);}}>
      {jira ? <>
        <label>{t('create_task_jira_url')}
          <input key={status.url} name="url" type="url" dir="ltr" defaultValue={status.url}
            readOnly={status.server_managed} required placeholder="https://your-domain.atlassian.net"/>
        </label>
        <label>{t('create_task_jira_auth_mode')}
          <select value={mode} disabled={busy} onChange={event => {setMode(event.target.value); setError(''); setNotice('');}}>
            <option value="token">{t('create_task_jira_auth_token')}</option>
            <option value="basic">{t('profile_jira_basic')}</option>
            <option value="cookie">{t('create_task_jira_auth_cookie')}</option>
          </select>
        </label>
        {mode === 'basic' && <label>{t('create_task_jira_username')}
          <input name="username" dir="ltr" autoComplete="off" defaultValue={status.username} required/>
        </label>}
      </> : status.url && <small dir="ltr">{status.url}</small>}
      <label>{secretLabel}
        <input key={mode} aria-label={label + ' token'} name="secret" type="password" dir="ltr" required
          placeholder={saved ? t('profile_replace') : label} autoComplete="new-password" disabled={busy}
          onChange={() => {setNotice(''); setError('');}}/>
      </label>
      <div className="profile-credential-actions">
        <button className="sdlc-btn sdlc-btn-primary" disabled={busy}>{t(kind === 'ai' ? 'save' : 'verify_save_git')}</button>
        {saved && <button className="sdlc-btn sdlc-btn-secondary" type="button" disabled={busy}
          onClick={event => {event.currentTarget.form.elements.secret.value = ''; change(null);}}>{t('disconnect_git')}</button>}
      </div>
      {notice && <small role="status">{notice}</small>}
      {error && <p role="alert" className="sdlc-error">{error}</p>}
    </form>
  </details>;
}

function Credentials({kind, endpoint}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    authJson(endpoint).then(setData).catch(e => setError(e.message));
  }, [endpoint]);
  if (error) return <p role="alert" className="sdlc-error">{error}</p>;
  if (!data) return <small>{t('loading')}</small>;
  if (kind === 'jira') return <Credential label="Jira" account={data} endpoint={endpoint} kind={kind}/>;
  return Object.entries(data).map(([provider, account]) =>
    <Credential key={provider} label={AI_LABELS[provider] || (provider === 'github' ? 'GitHub' : 'GitLab')}
      account={account} endpoint={endpoint + '/' + provider} kind={kind}/>);
}

function ProfileDialog({session, onClose}) {
  const {user, memberships = []} = session;
  const [roles, setRoles] = useState([]);
  const [roleError, setRoleError] = useState('');
  useEffect(() => {
    authJson('/api/auth/me/roles').then(setRoles).catch(e => setRoleError(e.message));
  }, []);
  return <ModalShell label={t('my_profile')} onClose={onClose}>
    <div className="sdlc-task-detail-modal" style={{maxWidth: 520}}>
      <div className="sdlc-form-header">
        <h3>{t('my_profile')}</h3>
        <button type="button" className="sdlc-form-close" aria-label={t('close')} onClick={onClose}><X size={18}/></button>
      </div>
      <div className="sdlc-form-body">
        <section className="my-profile-identity">
          <strong>{user.display_name || user.username}</strong> <bdi dir="ltr">@{user.username}</bdi>
          {user.is_super_admin && <div>{t('team_role_super_admin')}</div>}
          {memberships.map(team => <div key={team.team_id} style={{marginBlockStart: 10}}>
            <strong>{team.team_name || team.slug}</strong> · {t(team.membership_role === 'team_admin' ? 'team_role_team_admin' : 'team_member')}
            {roles.filter(row => row.team_id === team.team_id).map((role, index) =>
              <div key={index}><small>{[role.role_name, role.project_name || role.project_id, role.stage_id].filter(Boolean).join(' · ')}</small></div>)}
          </div>)}
          {roleError && <p role="alert" className="sdlc-error">{roleError}</p>}
        </section>
        <h4 className="profile-section-title">{t('profile_connections')}</h4>
        <p className="profile-section-hint">{t('profile_connections_hint')}</p>
        <Credentials kind="jira" endpoint="/api/integrations/jira"/>
        <Credentials kind="git" endpoint="/api/me/git"/>
        <h4 className="profile-section-title">{t('profile_ai_keys')}</h4>
        <p className="profile-section-hint">{t('profile_ai_hint')}</p>
        <Credentials kind="ai" endpoint="/api/me/ai-keys"/>
      </div>
    </div>
  </ModalShell>;
}

export default function MyProfile({session}) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="topbar-user" type="button" title={t('my_profile')} style={{cursor: 'pointer'}}
      aria-haspopup="dialog" aria-expanded={open} aria-label={t('my_profile')}
      onClick={() => setOpen(true)}>
      <UserRound size={15}/><strong>{session.user?.display_name || session.user?.username}</strong>
    </button>
    {open && <ProfileDialog session={session} onClose={() => setOpen(false)}/>}
  </>;
}
