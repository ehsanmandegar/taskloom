import React, { useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { stageLabel } from './sdlc_automation.js';
import { loadSharedStages, SharedStageEditor } from './workflow_stages.jsx';

export default function SdlcRoles({ t, canManage = true }) {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createdRole, setCreatedRole] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    loadSharedStages(controller.signal).then(stages => {
      if (!controller.signal.aborted) setCatalog(stages);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [loadAttempt]);

  function addRole(stage) {
    setCatalog(current => [...current.filter(role => role.id !== stage.id), stage]);
    setCreatedRole(stage);
    setCreating(false);
  }

  return (
    <main className="dashboard-page" aria-labelledby="sdlc-roles-heading">
      <header className="page-hero">
        <div className="page-hero-main">
          <div className="page-hero-meta">
            <span className="page-hero-kicker">{t('sdlc_roles_kicker')}</span>
            <span className="page-hero-pill"><Users size={12} aria-hidden="true" />{t('roles')}</span>
          </div>
          <h1 id="sdlc-roles-heading">{t('sdlc_roles_heading')}</h1>
          <p>{t('sdlc_roles_description')}</p>
        </div>
        {canManage && <div className="page-heading-actions">
          <button type="button" className="sdlc-btn sdlc-btn-primary" aria-expanded={creating}
            disabled={!catalog || creating} onClick={() => { setCreatedRole(null); setCreating(true); }}>
            <Plus size={16} aria-hidden="true" /> {t('sdlc_roles_add')}
          </button>
        </div>}
      </header>
      {!canManage && <p className="sdlc-readonly-note" role="note">{t('sdlc_roles_readonly')}</p>}
      {canManage && creating && <SharedStageEditor t={t} busy={busy} setBusy={setBusy} onCreate={addRole}
        onCancel={() => setCreating(false)} heading={t('sdlc_roles_add')} submitLabel={t('sdlc_roles_save')} />}
      {createdRole && <p className="sdlc-role-notice" role="status">
        {t('sdlc_roles_saved').replace('{name}', () => createdRole.name)}
      </p>}
      {loadError ? (
        <p className="dashboard-error" role="alert">
          {t('sdlc_roles_load_error')}{' '}
          <button type="button" className="sdlc-action-btn" onClick={() => {
            setLoadError(false);
            setLoadAttempt(attempt => attempt + 1);
          }}>{t('retry')}</button>
        </p>
      ) : !catalog ? <p role="status">{t('loading')}</p> : (
        <div className="dashboard-roles">
          {catalog.map(role => (
            <article key={role.id}>
              <h2 dir="auto">{stageLabel(role.id, t, catalog)}</h2>
              <div className="sdlc-role-details">
                <code dir="ltr">{role.id}</code>
                <span>{t(role.report_only ? 'shared_stage_output_report' : 'shared_stage_output_code')}</span>
                <span>{t(role.builtin ? 'sdlc_roles_builtin' : 'sdlc_roles_custom')}</span>
              </div>
              {role.description && <p dir="auto">{role.description}</p>}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}