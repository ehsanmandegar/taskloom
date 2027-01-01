import React, {useMemo, useState} from 'react';
import {CheckCircle2, Circle, Clock, PlayCircle, XCircle} from 'lucide-react';
import {useTranslation} from './translation_context';
import {stageLabel} from './sdlc_automation.js';

import './stage_rail.css';

const COLUMN_META = {
  new: {icon: Circle, tone: 'idle'},
  active: {icon: PlayCircle, tone: 'info'},
  waiting: {icon: Clock, tone: 'warning'},
  complete: {icon: CheckCircle2, tone: 'success'},
  failed: {icon: XCircle, tone: 'danger'},
};

/**
 * Visual SDLC workflow: one node per stage in execution order, showing the
 * number of tasks in each pipeline state and the stage's overall health.
 */
export default function StageRail({rows, catalog, onPick, onDropTask}) {
  const {t, formatNumber} = useTranslation();
  const [dragOver, setDragOver] = useState('');

  const nodes = useMemo(() => rows.map(row => {
    const cells = Object.fromEntries(row.cells.map(cell => [cell.key, cell.tasks.length]));
    // A stage's overall state is its most urgent occupied column.
    const summary = cells.failed ? 'failed' : cells.active ? 'active' : cells.waiting ? 'waiting'
      : cells.complete ? 'complete' : 'new';
    return {stage: row.stage, label: stageLabel(row.stage, t, catalog), cells, total: row.total, summary};
  }), [rows, catalog, t]);

  if (!nodes.length) return null;

  return <div className="stage-rail" role="list" aria-label={t('sdlc_pipeline')}>
    {nodes.map((node, index) => {
      const meta = COLUMN_META[node.summary];
      const Icon = meta.icon;
      return <div key={node.stage} role="listitem" className={`stage-rail-node tl-tone-${meta.tone} ${dragOver === node.stage ? 'is-drop' : ''}`}
        onDragOver={e => { if (onDropTask && e.dataTransfer.types.includes('text/task-id')) { e.preventDefault(); setDragOver(node.stage); } }}
        onDragLeave={() => setDragOver('')}
        onDrop={e => { e.preventDefault(); setDragOver(''); const taskId = e.dataTransfer.getData('text/task-id'); if (taskId && onDropTask) onDropTask(taskId, node.stage); }}>
        <button type="button" className="stage-rail-btn" onClick={() => onPick?.(node.stage)}
          title={`${node.label} · ${node.total}`}>
          <span className="stage-rail-icon" aria-hidden="true"><Icon size={15} /></span>
          <span className="stage-rail-label">{node.label}<small>{node.total ? t('cell_'+node.summary) : t('exec_state_idle')}</small></span>
          <span className="stage-rail-count">{formatNumber(node.total)}</span>
        </button>
        {index < nodes.length - 1 && <span className="stage-rail-link" aria-hidden="true" />}
      </div>;
    })}
  </div>;
}
