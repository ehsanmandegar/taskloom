import { t, tf } from './i18n';
import React, { useState, useEffect } from 'react';
import './workflow_editor.css';
import { X, Undo2, ArrowUp, ArrowDown, Plus } from 'lucide-react';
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

export function useStageCatalog() {
  const [catalog, setCatalog] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    loadSharedStages(controller.signal).then(rows => {
      if (!controller.signal.aborted) setCatalog(rows);
    }).catch(() => {}); // The project still has the identifiers for display.
    return () => controller.abort();
  }, []);
  return catalog;
}

export async function saveSharedStage(stage, editing) {
  const response = await fetch(editing ? STAGES_URL + '/' + encodeURIComponent(stage.id) : STAGES_URL, {
    method: editing ? 'PUT' : 'POST',
    headers: authHeaders({'Content-Type': 'application/json'}),
    body: JSON.stringify(stage),
  });
  const result = await response.json();
  if (!response.ok) throw Error(response.status === 409 ? t('role_conflict') : t('shared_stage_save_error'));
  return result;
}

export default function WorkflowStagePicker({ stages, agents = {}, removed = [], catalog, onRemove, onRestore, onAdd, onMove, t, children }) {
  const [selected, setSelected] = useState('');
  const shared = catalog.filter(row => !row.archived);
  const available = shared.filter(row => !stages.includes(row.id) && !removed.some(item => item.stage === row.id));
  const choice = available.find(row => row.id === selected);
  const active = stages.filter(stage => agents[stage]?.enabled !== false);
  return (
    <section className="wf-stages" aria-label={t('workflow_stages_title')}>
      <header><strong>{t('workflow_stages_heading')}</strong>
        <span>{t('enabled')} · {active.length} / {stages.length}</span>
      </header>
      <p>{t('workflow_stages_hint')}</p>
      {onAdd && <div className="wf-add">
        <small>{t('role_shared_total')} · {shared.length}</small>
        <select aria-label={t('workflow_stages_select_from_shared')} value={choice?.id || ''} onChange={event => setSelected(event.target.value)}>
          <option value="">{available.length ? t('workflow_stages_select_from_shared') : removed.length ? t('role_restore_below') : t('role_all_selected')}</option>
          {available.map(row => <option key={row.id} value={row.id}>{stageLabel(row.id, t, catalog)}</option>)}
        </select>
        <button type="button" disabled={!choice} onClick={() => { onAdd(choice); setSelected(''); }}>
          <Plus size={16}/>{t('workflow_stages_add_to_project')}
        </button>
      </div>}
      <ol>
        {stages.map((stage, index) => {
          const label = stageLabel(stage, t, catalog);
          const off = !active.includes(stage);
          return <li key={stage} className={off ? 'is-off' : ''}>
            <div className="wf-position">
              <span className="wf-index">{index + 1}</span>
              {onMove && <div>
                <button type="button" aria-label={tf('workflow_stages_move_before', label)} disabled={!index} onClick={() => onMove(index, -1)}><ArrowUp size={14}/></button>
                <button type="button" aria-label={tf('workflow_stages_move_after', label)} disabled={index === stages.length - 1} onClick={() => onMove(index, 1)}><ArrowDown size={14}/></button>
              </div>}
            </div>
            <strong>{label} {catalog.find(row => row.id === stage)?.archived && <small>({t('role_existing_only')})</small>} {off && <small>({t('sdlc_agent_off')})</small>}</strong>
            <div className="wf-review">{children?.(stage)}</div>
            <button type="button" disabled={stages.length === 1 || (!off && active.length === 1)}
              aria-label={tf('workflow_stages_remove_from_project', label)}
              onClick={() => onRemove(stage)}><X size={16} /></button>
          </li>;
        })}
      </ol>
      {removed.length > 0 && <div className="wf-removed">
        {removed.map(({stage}) => <button key={stage} type="button" onClick={() => onRestore(stage)}>
          <Undo2 size={14} />{t('workflow_restore')} · {stageLabel(stage, t, catalog)}
        </button>)}
      </div>}
    </section>
  );
}
