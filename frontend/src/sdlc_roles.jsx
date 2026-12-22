import Skeleton from './skeleton.jsx';
import React, { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { stageLabel } from './sdlc_automation.js';
import './role_catalog.css';
import { loadSharedStages, saveSharedStage } from './workflow_stages.jsx';

export default function SdlcRoles({ t, canManage = false }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function edit(row) {
    setError('');
    setNotice('');
    setDraft(row || {id: '', name: '', description: '', report_only: true, archived: false});
  }
  async function save(row) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await saveSharedStage(row, row.builtin === false);
      setCatalog(current => row.builtin === false
        ? current.map(item => item.id === updated.id ? updated : item)
        : [...current, updated]);
      setNotice(t('role_saved') + ' · ' + updated.name);
      setDraft(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadSharedStages(controller.signal).then(stages => {
      if (!controller.signal.aborted) setCatalog(stages);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [loadAttempt]);

  return (
    <main className="dashboard-page" aria-labelledby="sdlc-roles-heading">
      <header className="page-hero">
        <div className="page-hero-main">
          <div className="page-hero-meta">
            <span className="page-hero-kicker">{t('sdlc_roles_kicker')}</span>
            <span className="page-hero-pill"><Users size={12} aria-hidden="true" />{t('roles')}{catalog && ' · ' + catalog.filter(row => !row.archived).length}</span>
          </div>
          <h1 id="sdlc-roles-heading">{t('sdlc_roles_heading')}</h1>
          <p>{t('sdlc_roles_description')}</p>
        </div>
        {canManage && catalog && !draft && <button className="sdlc-btn sdlc-btn-primary" disabled={busy} onClick={() => edit(null)}>{t('sdlc_roles_add')}</button>}
      </header>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="sdlc-error" role="alert">{error}</p>}
      {canManage && draft && <form className="role-editor" onSubmit={event => {event.preventDefault(); save(draft);}}>
        <label>{t('shared_stage_display_name')}
          <input required autoFocus maxLength={80} value={draft.name} onChange={event => setDraft({...draft, name: event.target.value})}/>
        </label>
        <label>{t('shared_stage_id')}
          <input required disabled={draft.builtin === false} dir="ltr" pattern="[a-z][a-z0-9_\-]*" placeholder="scrum" maxLength={50} value={draft.id}
            onChange={event => setDraft({...draft, id: event.target.value.toLowerCase().trim()})}/>
        </label>
        <label>{t('shared_stage_output')}
          <select value={draft.report_only ? 'report' : 'code'} onChange={event => setDraft({...draft, report_only: event.target.value === 'report'})}>
            <option value="report">{t('shared_stage_output_report')}</option>
            <option value="code">{t('shared_stage_output_code')}</option>
          </select>
        </label>
        <label>{t('shared_stage_description')}
          <textarea maxLength={4000} rows={3} value={draft.description} onChange={event => setDraft({...draft, description: event.target.value})}/>
        </label>
        <div>
          <button type="submit" className="sdlc-btn sdlc-btn-primary" disabled={busy || !draft.name.trim()}>{t('sdlc_roles_save')}</button>
          <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy} onClick={() => { setDraft(null); setError(''); }}>{t('cancel')}</button>
        </div>
      </form>}
      {loadError ? (
        <p className="dashboard-error" role="alert">
          {t('sdlc_roles_load_error')}{' '}
          <button type="button" className="sdlc-action-btn" onClick={() => {
            setLoadError(false);
            setLoadAttempt(attempt => attempt + 1);
          }}>{t('retry')}</button>
        </p>
      ) : !catalog ? <Skeleton variant="form" /> : (
        <div className="dashboard-roles">
          {catalog.filter(role => canManage || !role.archived).map(role => (
            <article key={role.id}>
              <h2 dir="auto">{stageLabel(role.id, t, catalog)}</h2>
              <div className="sdlc-role-details">
                <code dir="ltr">{role.id}</code>
                <span>{t(role.report_only ? 'shared_stage_output_report' : 'shared_stage_output_code')}</span>
                <span>{t(role.builtin ? 'sdlc_roles_builtin' : 'sdlc_roles_custom')}</span>
              </div>
              {role.archived && <small>{t('role_archived')}</small>}
              {role.description && <p dir="auto">{role.description}</p>}
              {canManage && !role.builtin && <div className="role-actions">
                <button className="sdlc-btn sdlc-btn-secondary" disabled={busy || !!draft} onClick={() => edit(role)}>{t('edit')}</button>
                <button className="sdlc-btn sdlc-btn-secondary" disabled={busy || !!draft}
                  onClick={() => save({...role, archived: !role.archived})}>{t(role.archived ? 'workflow_restore' : 'role_archive')}</button>
              </div>}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}