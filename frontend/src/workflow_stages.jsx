import { t, tf } from './i18n';
import React, { useId, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { stageLabel } from './sdlc_automation.js';
import { authHeaders } from './auth.js';

const STAGES_URL = `${import.meta.env.VITE_API_URL || ''}/api/sdlc/stages`;

export async function loadSharedStages(signal) {
  const response = await fetch(STAGES_URL, { signal, headers: authHeaders() });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const stages = await response.json();
  if (!Array.isArray(stages)) throw Error(t('workflow_stages_invalid_catalog'));
  return stages;
}

export default function WorkflowStagePicker({ stages, catalog, onChange, onCreate, t, loadError, onRefresh, canManage = true }) {
  const [selected, setSelected] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = stage => stageLabel(stage, t, catalog);
  const available = catalog.filter(stage => !stages.includes(stage.id));
  const move = (index, delta) => {
    const updated = [...stages];
    [updated[index], updated[index + delta]] = [updated[index + delta], updated[index]];
    onChange(updated);
  };
  return (
    <section className="sdlc-workflow-stages" aria-label={t('workflow_stages_title')}>
      <label htmlFor="workflow-stage-select">{t('workflow_stages_heading')}</label>
      <small className="sdlc-form-hint">{t('workflow_stages_hint')}</small>
      <ol className="sdlc-selected-stages">
        {stages.map((stage, index) => (
          <li key={stage}>
            <span className="sdlc-stage-position">{index + 1}</span><strong>{label(stage)}</strong>
            <div className="sdlc-stage-order-actions">
              <button type="button" className="sdlc-action-btn" aria-label={tf('workflow_stages_move_before', label(stage))} disabled={index === 0 || busy} onClick={() => move(index, -1)}><ArrowUp size={14} /></button>
              <button type="button" className="sdlc-action-btn" aria-label={tf('workflow_stages_move_after', label(stage))} disabled={index === stages.length - 1 || busy} onClick={() => move(index, 1)}><ArrowDown size={14} /></button>
              <button type="button" className="sdlc-action-btn" aria-label={tf('workflow_stages_remove_from_project', label(stage))} disabled={stages.length === 1 || busy} onClick={() => onChange(stages.filter(item => item !== stage))}><X size={14} /></button>
            </div>
          </li>
        ))}
      </ol>
      <div className="sdlc-stage-select-row">
        <select id="workflow-stage-select" value={selected} onChange={event => setSelected(event.target.value)} disabled={busy}>
          <option value="">{t('workflow_stages_select_from_shared')}</option>
          {available.map(stage => <option key={stage.id} value={stage.id}>{label(stage.id)}</option>)}
        </select>
        <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={!selected || !available.some(row => row.id === selected) || busy} onClick={() => { onChange([...stages, selected]); setSelected(''); }}><Plus size={14} /> {t('workflow_stages_add_to_project')}</button>
      </div>
      {canManage && <button type="button" className="sdlc-action-btn" aria-expanded={creating} disabled={busy} onClick={() => setCreating(value => !value)}><Plus size={14} /> {t('workflow_stages_define_new_shared')}</button>}
      {canManage && creating && (
        <SharedStageEditor t={t} busy={busy} setBusy={setBusy}
          heading={t('shared_stage_heading')} submitLabel={t('shared_stage_save_and_add')}
          onCreate={stage => {
            onCreate(stage);
            onChange([...stages, stage.id], stage);
            setCreating(false);
          }} />
      )}
      {loadError && <p className="sdlc-error" role="alert">{loadError} <button type="button" className="sdlc-action-btn" onClick={onRefresh}>{t('retry')}</button></p>}
    </section>
  );
}

const stageIdFromName = name => name.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 50);

export function SharedStageEditor({ t, busy, setBusy, heading, submitLabel, onCreate, onCancel }) {
  const fieldId = useId();
  const [draft, setDraft] = useState({ id: '', name: '', description: '', report_only: true });
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(STAGES_URL, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(draft),
      });
      const stage = await response.json().catch(() => ({}));
      if (!response.ok || !stage.id) {
        throw Error(typeof stage.detail === 'string' ? stage.detail : t('shared_stage_save_error'));
      }
      onCreate(stage);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sdlc-shared-stage-editor">
      <strong>{heading}</strong>
      <div className="sdlc-form-row">
        <div className="sdlc-form-group">
          <label htmlFor={`${fieldId}-name`}>{t('shared_stage_display_name')}</label>
          <input id={`${fieldId}-name`} value={draft.name} maxLength={80} disabled={busy} placeholder="PM"
            onChange={event => setDraft(current => ({ ...current, name: event.target.value,
              id: current.id === stageIdFromName(current.name)
                ? stageIdFromName(event.target.value) : current.id }))} />
        </div>
        <div className="sdlc-form-group">
          <label htmlFor={`${fieldId}-id`}>{t('shared_stage_id')}</label>
          <input id={`${fieldId}-id`} dir="ltr" value={draft.id} maxLength={50} disabled={busy} placeholder="pm"
            onChange={event => setDraft({ ...draft, id: event.target.value.toLowerCase() })} />
        </div>
      </div>
      <div className="sdlc-form-group">
        <label htmlFor={`${fieldId}-description`}>{t('shared_stage_description')}</label>
        <textarea id={`${fieldId}-description`} rows={3} value={draft.description} maxLength={4000} disabled={busy}
          onChange={event => setDraft({ ...draft, description: event.target.value })} />
      </div>
      <div className="sdlc-form-group">
        <label htmlFor={`${fieldId}-kind`}>{t('shared_stage_output')}</label>
        <select id={`${fieldId}-kind`} value={draft.report_only ? 'report' : 'code'} disabled={busy} onChange={event => setDraft({ ...draft, report_only: event.target.value === 'report' })}>
          <option value="report">{t('shared_stage_output_report')}</option><option value="code">{t('shared_stage_output_code')}</option>
        </select>
      </div>
      <div className="sdlc-stage-select-row">
        <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={busy || !draft.name.trim() || !/^[a-z][a-z0-9_-]*$/.test(draft.id)} onClick={create}>{busy ? t('shared_stage_saving') : submitLabel}</button>
        {onCancel && <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy} onClick={onCancel}>{t('cancel')}</button>}
      </div>
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </div>
  );
}
