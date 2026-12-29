import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { authHeaders } from './auth.js';

const FIELD_LABELS = {
  project_path: 'project_path',
  knowledge_path: 'knowledge_path',
  setup_command: 'install_command',
  run_command: 'run_command',
  system_prompt: 'system_prompt',
};

export default function AgentSettingsFields({ api, project, stage, label, repo, onApply, onRepositoryChange, t }) {
  const agent = project.agents[stage];
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState(null);
  const request = useRef(null);
  const source = JSON.stringify({
    id: project.id,
    name: project.name,
    agents: { [stage]: { project_path: agent.project_path, stage_name: label, repository: repo } },
  });
  const sourceRef = useRef(source);
  sourceRef.current = source;

  useEffect(() => {
    setBusy('');
    setStatus(null);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [source]);

  const inspect = async field => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(field);
    setStatus(null);
    try {
      const response = await fetch(`${api}/api/sdlc/agent-settings/${encodeURIComponent(stage)}/suggestions`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: source,
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted || sourceRef.current !== source) return;
      if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : t('agent_suggest_error'));
      }
      const fields = field === 'all' ? Object.keys(FIELD_LABELS) : [field];
      const patch = {};
      const missing = [];
      for (const key of fields) {
        if (data.values[key]) patch[key] = data.values[key];
        else missing.push(t(FIELD_LABELS[key]));
      }
      setStatus({ field, patch, evidence: data.evidence, missing, source });
    } catch (error) {
      if (!controller.signal.aborted && sourceRef.current === source) {
        setStatus({ message: error.message, error: true });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy('');
      }
    }
  };

  const canFill = agent.project_path?.trim() || (repo.mode !== 'none' && (repo.local_path?.trim() || repo.url?.trim()));
  const hasRepository = repo.mode !== 'none';
  const button = field => (
    <button
      type="button"
      className="sdlc-btn sdlc-btn-secondary sdlc-agent-suggest-btn"
      disabled={!canFill || !!busy}
      aria-label={field === 'all' ? t('agent_suggest_all') : `${t('agent_suggest_field')} · ${t(FIELD_LABELS[field])}`}
      onClick={() => inspect(field)}
    >
      <Sparkles size={14} aria-hidden="true" />
      {busy === field ? t('agent_suggest_loading') : t(field === 'all' ? 'agent_suggest_all' : 'agent_suggest_field')}
    </button>
  );
  const input = (field, placeholder = '') => {
    const id = `agent-${stage}-${field}`;
    const props = {
      id, value: agent[field] || '', placeholder,
      onChange: event => onApply({ [field]: event.target.value }),
    };
    return (
      <>
        <label htmlFor={id}>{t(FIELD_LABELS[field])}</label>
        <div className="sdlc-agent-suggest-input">
          {field === 'system_prompt' ? <textarea {...props} rows={5} /> : <input {...props} dir="ltr" />}
          {button(field)}
        </div>
      </>
    );
  };
  const preview = status?.patch && status.source === source && Object.entries(status.patch);
  const previewPanel = field => preview && status.field === field && (
    <section className="sdlc-agent-suggestions" aria-label={t('agent_suggest_preview')}>
      <div role="status">
        <strong>{t('agent_suggest_preview')}</strong>
        {!!status.missing.length && <div className="sdlc-form-hint">{t('agent_suggest_missing')} {status.missing.join(t('agent_suggest_separator'))}</div>}
      </div>
      {!!preview.length && (
        <dl>
          {preview.map(([field, value]) => (
            <React.Fragment key={field}>
              <dt>{t(FIELD_LABELS[field])}</dt>
              <dd>
                <code dir={field === 'system_prompt' ? 'auto' : 'ltr'}>{value}</code>
                {!!status.evidence?.[field]?.length && (
                  <small className="sdlc-form-hint">
                    {t('agent_suggest_source')} <bdi dir="ltr">{status.evidence[field].join(' · ')}</bdi>
                  </small>
                )}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      <div className="sdlc-agent-suggest-all">
        {!!preview.length && (
          <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => {
            onApply(status.patch, agent);
            setStatus(null);
          }}>{t('agent_suggest_apply')}</button>
        )}
        <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setStatus(null)}>
          {t('agent_suggest_dismiss')}
        </button>
      </div>
    </section>
  );
  return (
    <>
      <div className="sdlc-agent-suggest-all">
        {button('all')}
        {!canFill && <small className="sdlc-form-hint">{t('agent_suggest_choose_source')}</small>}
      </div>
      {status?.error && <div role="alert" className="sdlc-error">{status.message}</div>}
      {previewPanel('all')}
      <div className="sdlc-form-group">{input('project_path')}{previewPanel('project_path')}</div>
      <div className="sdlc-form-group">{input('knowledge_path')}{previewPanel('knowledge_path')}</div>
      <div className="sdlc-form-group">
        {input('setup_command', stage === 'frontend' ? 'npm install' : stage === 'backend' ? 'pip install -r requirements.txt' : '')}
        {hasRepository && (
          <label className="sdlc-checkbox-label">
            <input type="checkbox" checked={!!repo.install_on_prepare} onChange={event => onRepositoryChange({ install_on_prepare: event.target.checked })} />
            {t('agent_install_on_prepare')}
          </label>
        )}
        {previewPanel('setup_command')}
      </div>
      <div className="sdlc-form-group">
        {input('run_command', stage === 'frontend' ? 'npm run dev' : stage === 'backend' ? 'uvicorn app.main:app --reload' : '')}
        {hasRepository && (
          <label className="sdlc-checkbox-label">
            <input type="checkbox" checked={!!repo.start_after_prepare} onChange={event => onRepositoryChange({ start_after_prepare: event.target.checked })} />
            {t('agent_start_after_prepare')}
          </label>
        )}
        <small>{t('run_port_help')}</small>
        {previewPanel('run_command')}
      </div>
      <div className="sdlc-form-group">{input('system_prompt')}{previewPanel('system_prompt')}</div>
      <details className="sdlc-agent-advanced">
        <summary>{t('agent_advanced_settings')}</summary>
        <div className="sdlc-form-row">
          <div className="sdlc-form-group">
            <label htmlFor={`agent-${stage}-timeout`}>{t('timeout_seconds')}</label>
            <input id={`agent-${stage}-timeout`} type="number" min="30" max="3600" value={agent.timeout_seconds}
              onChange={event => onApply({ timeout_seconds: event.target.valueAsNumber || 300 })} />
          </div>
          <div className="sdlc-form-group">
            <label htmlFor={`agent-${stage}-retries`}>{t('max_retries')}</label>
            <input id={`agent-${stage}-retries`} type="number" min="0" max="10" value={agent.max_retries}
              onChange={event => onApply({ max_retries: Number.isNaN(event.target.valueAsNumber) ? 2 : event.target.valueAsNumber })} />
          </div>
        </div>
      </details>
    </>
  );
}
