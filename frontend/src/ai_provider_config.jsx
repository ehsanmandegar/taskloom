import React, { useEffect, useId, useState } from 'react';
import { ChevronDown, Cpu, RefreshCw, Play } from 'lucide-react';
import { t } from './i18n';
import { authHeaders } from './auth.js';
import { stageLabel } from './sdlc_automation.js';
import { FIXED_STAGES } from './workflow_stages.js';
import ConfigViewer from './config_viewer.jsx';

const API = import.meta.env.VITE_API_URL || '';
const names = { ollama: 'Ollama', codex: 'Codex', claude: 'Claude' };
const summary = row => [names[row.provider] || row.provider, row.codex_profile, row.model, row.reasoning_effort].filter(Boolean).join(' · ');
const defaults = settings => ({
  provider: settings.default_provider || 'ollama', model: settings.default_model || '',
  codex_profile: settings.codex_profile || '', reasoning_effort: settings.reasoning_effort || '',
});
function forStage(settings, stage) {
  const row = settings.stage_providers?.[stage];
  return row?.inherit_from_project === false ? row : { ...defaults(settings), inherit_from_project: true };
}

function Panel({ title, detail, children }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  return <section className="sdlc-gitlab-connection ai-choice-panel">
    <button className="sdlc-gitlab-heading" type="button" aria-expanded={open} aria-controls={id} onClick={() => { setVisited(true); setOpen(!open); }}>
      <Cpu size={16} aria-hidden="true" /><strong>{title}</strong>
      {detail && <bdi dir="ltr">{detail}</bdi>}
      <ChevronDown className="sdlc-gitlab-chevron" size={16} aria-hidden="true" />
    </button>
    <div id={id} hidden={!open} className="sdlc-gitlab-panel">{visited && children}</div>
  </section>;
}

function ModelFields({ value, onChange, prefix, onValidity }) {
  const { provider, model, codex_profile: profile, reasoning_effort: effort } = value;
  const [revision, refresh] = React.useReducer(n => n + 1, 0);
  const [catalog, setCatalog] = useState(null);
  const current = catalog?.provider === provider && catalog.revision === revision ? catalog : null;
  const rows = current?.rows || [];
  const selected = rows.find(row => row.name === model && (row.codex_profile || '') === (profile || ''));
  const efforts = selected?.reasoning_efforts || [];
  const valid = !!selected && (!effort || efforts.includes(effort));
  useEffect(() => { onValidity?.(valid); }, [valid, onValidity]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read(path) {
      const response = await fetch(API + path, { headers: authHeaders(), signal });
      if (!response.ok) throw Error(response.statusText);
      return response.json();
    }
    async function discover() {
      const status = await read('/api/ai/providers/' + provider + '/status');
      const rows = (status.models || []).filter(row => row.available !== false);
      if (!signal.aborted) setCatalog({ provider, revision, installed: status.available, rows, error: !!status.model_error });
    }
    discover().catch(() => {
      if (!signal.aborted) setCatalog({ provider, revision, error: true, rows: [] });
    });
    return () => controller.abort();
  }, [provider, revision]);

  const optionKey = row => row.codex_profile ? 'profile:' + row.codex_profile : row.name;
  const unavailable = !current?.installed ? 'ai_config_provider_unavailable'
    : provider === 'claude' ? 'ai_claude_no_session' : 'ai_config_no_models';
  return <>
    <div className="ai-choice-fields">
      <div className="ai-form-group">
        <label htmlFor={prefix + '-provider'}>{t('ai_config_stage_provider')}</label>
        <select id={prefix + '-provider'} value={provider} onChange={event => onChange({
          ...value, provider: event.target.value, model: '', codex_profile: '', reasoning_effort: ''
        })}>
          {Object.entries(names).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <div className="ai-form-group">
        <label htmlFor={prefix + '-model'}>{t('ai_config_stage_model')}</label>
        <div className="ai-model-selector">
          <select dir="ltr" id={prefix + '-model'} disabled={!rows.length} value={selected ? optionKey(selected) : ''}
            onChange={event => {
              const row = rows.find(item => optionKey(item) === event.target.value);
              onChange({ ...value, model: row?.name || '', codex_profile: row?.codex_profile || '', reasoning_effort: '' });
            }}>
            <option value="">{t(current ? 'ai_config_select_model' : 'main_loading_dots')}</option>
            {rows.map(row => <option key={optionKey(row)} value={optionKey(row)}>
              {[row.codex_profile, row.name, row.source === 'codex_cache' ? t('ai_codex_cache') : ''].filter(Boolean).join(' · ')}
            </option>)}
          </select>
          <button type="button" className="ai-refresh-btn" onClick={refresh} aria-label={t('ai_config_refresh_models')}><RefreshCw size={14}/></button>
        </div>
      </div>
      {efforts.length > 0 && <div className="ai-form-group">
        <label htmlFor={prefix + '-effort'}>{t('ai_effort')}</label>
        <select id={prefix + '-effort'} value={effort || ''} onChange={event => onChange({...value, reasoning_effort:event.target.value})}>
          <option value="">{t('execution_preview_runner_default')}</option>
          {efforts.map(level => <option key={level} value={level}>{level}</option>)}
        </select>
      </div>}
    </div>
    {current && !rows.length && <p className="ai-status-error" role="status">{t(current.error ? 'ai_provider_refresh_models_error' : unavailable)}</p>}
    {current && rows.length > 0 && model && !valid && <p className="ai-status-warning">{t('ai_choice_missing')}</p>}
    {selected?.codex_profile && <small className="sdlc-form-hint">{t('ai_profile_effort_hint')}</small>}
  </>;
}

export default function AIProviderConfig({ project, aiSettings, onSettingsChange, stages = FIXED_STAGES, stageCatalog = [] }) {
  const base = defaults(aiSettings);
  const endpoint = base.provider + '_endpoint';
  const updateStage = (stage, row) => onSettingsChange({
    ...aiSettings, stage_providers: { ...aiSettings.stage_providers, [stage]: row }
  }, [stage]);
  return <div className="ai-provider-config">
    <Panel title={t('ai_config_project_tab')} detail={summary(base)}>
      <ModelFields prefix="default" value={base} onChange={row => onSettingsChange({
        ...aiSettings, default_provider: row.provider, default_model: row.model,
        codex_profile: row.codex_profile, reasoning_effort: row.reasoning_effort
      }, stages.filter(stage => forStage(aiSettings, stage).inherit_from_project))} />
      {(base.provider === 'codex') && <div className="ai-form-group">
        <label htmlFor="codex-sandbox">{t('ai_config_codex_sandbox')}</label>
        <select id="codex-sandbox" dir="ltr" value={aiSettings.codex_sandbox || 'auto'}
          onChange={event => onSettingsChange({...aiSettings, codex_sandbox: event.target.value})}>
          <option value="auto">{t('ai_config_codex_sandbox_auto')}</option>
          <option value="workspace-write">workspace-write</option>
          <option value="danger-full-access">danger-full-access</option>
          <option value="read-only">read-only</option>
        </select>
      </div>}
      {(base.provider === 'ollama' || aiSettings[endpoint]) && <div className="ai-form-group">
        <label htmlFor={endpoint}>{t('ai_config_' + endpoint)}</label>
        <input id={endpoint} type="text" dir="ltr" value={aiSettings[endpoint] || 'http://localhost:11434'}
          onChange={event => onSettingsChange({...aiSettings, [endpoint]: event.target.value})} />
      </div>}
    </Panel>
    <Panel title={t('ai_config_stages_tab')}>
      {stages.map(stage => {
        const row = forStage(aiSettings, stage);
        return <Panel key={stage} title={stageLabel(stage, t, stageCatalog)} detail={summary(row)}>
          <label className="ai-choice-toggle">
            <input type="checkbox" checked={!row.inherit_from_project}
              onChange={event => updateStage(stage, { ...row, inherit_from_project: !event.target.checked })} />
            {t('ai_config_stage_different')}
          </label>
          {!row.inherit_from_project && <ModelFields prefix={stage} value={row} onChange={next => updateStage(stage, next)} />}
        </Panel>;
      })}
    </Panel>
    <Panel title={t('execution_preview_title')}>
      <ConfigViewer project={project} aiSettings={aiSettings} stageCatalog={stageCatalog} />
    </Panel>
  </div>;
}

export function TaskStageModel({ task, project, busy, onStart, label }) {
  const stage = task.current_stage;
  const agent = project.agents?.[stage];
  const base = agent?.provider_override || (agent?.runner && agent.runner !== 'auto')
    ? { provider: agent.provider_override || agent.runner, model: agent.model_override || '',
        codex_profile: agent.codex_profile || '', reasoning_effort: agent.reasoning_effort || '' }
    : forStage(project.ai_settings || {}, stage);
  const [choice, setChoice] = useState(task.stage_model_overrides?.[stage] || null);
  const [valid, setValid] = useState(!!choice);
  const retry = task.sdlc_status === 'failed';
  return <div className="ai-task-choice">
    <Panel title={t(choice ? 'ai_task_model' : 'ai_stage_default')} detail={summary(choice || base)}>
      <label className="ai-choice-toggle">
        <input type="checkbox" checked={!!choice} disabled={busy} onChange={event => {
          setValid(false);
          setChoice(event.target.checked ? {...base, inherit_from_project:false} : null);
        }} />
        {t('ai_task_model')}
      </label>
      {choice && <ModelFields prefix="task" value={choice} onChange={setChoice} onValidity={setValid} />}
    </Panel>
    <button disabled={busy || (!!choice && !valid)} type="button" className="sdlc-btn sdlc-btn-primary"
      onClick={() => onStart(task, choice || {inherit_from_project:true})}>
      {retry ? <RefreshCw size={14}/> : <Play size={14}/>} {t(retry ? 'sdlc_rerun_stage' : 'sdlc_start_stage')} <bdi>{label}</bdi>
    </button>
  </div>;
}
