import React, { useId, useState } from 'react';
import { CheckCircle, Circle, Clock, PlayCircle, XCircle } from 'lucide-react';
import { useTranslation } from './translation_context';
import { PIPELINE_COLUMNS } from './workflow_stages.js';
import { stageLabel } from './sdlc_automation.js';
import './sdlc_pipeline_view.css';

const icons = { new: Circle, active: PlayCircle, waiting: Clock, complete: CheckCircle, failed: XCircle };

export default function SDLCPipelineView({ rows, catalog, renderGroup }) {
  const { t, formatNumber } = useTranslation();
  const [selection, setSelection] = useState(null);
  const detailId = useId();
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const totals = PIPELINE_COLUMNS.map((_, index) =>
    rows.reduce((sum, row) => sum + row.cells[index].tasks.length, 0));

  return (
    <div className="pipeline-matrix">
      <table aria-label={t('tasks_by_stage')}>
        <thead>
          <tr>
            <th scope="col">{t('stage')}</th>
            <th scope="col">{t('total_tasks')}</th>
            {PIPELINE_COLUMNS.map(key => {
              const Icon = icons[key];
              return (
                <th scope="col" key={key} data-status={key}>
                  <span><Icon size={16} aria-hidden="true" />{t('cell_' + key)}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const name = stageLabel(row.stage, t, catalog);
            const expanded = selection?.stage === row.stage
              ? row.cells.filter(cell => cell.tasks.length && (!selection.key || cell.key === selection.key))
              : [];

            function countCell(count, key = '') {
              const label = key ? t('cell_' + key) : t('total_tasks');
              const open = expanded.length > 0 && selection.key === key;
              return (
                <td key={key} data-status={key || 'total'} data-label={label}>
                  {count === 0 ? <span className="pipeline-zero">{formatNumber(0)}</span> : (
                    <button type="button" className="pipeline-count"
                      aria-label={`${name} · ${label} · ${formatNumber(count)}`}
                      aria-expanded={open} aria-controls={open ? detailId : undefined}
                      onClick={() => setSelection(open ? null : { stage: row.stage, key })}>
                      {formatNumber(count)}
                    </button>
                  )}
                </td>
              );
            }

            return (
              <React.Fragment key={row.stage}>
                <tr className={expanded.length ? 'is-expanded' : ''}>
                  <th scope="row">
                    {name}
                    <span className="pipeline-distribution" aria-hidden="true">
                      {row.cells.map(cell => cell.tasks.length > 0 && (
                        <span key={cell.key} data-status={cell.key} style={{ flexGrow: cell.tasks.length }} />
                      ))}
                    </span>
                  </th>
                  {countCell(row.total)}
                  {row.cells.map(cell => countCell(cell.tasks.length, cell.key))}
                </tr>
                {expanded.length > 0 && (
                  <tr className="pipeline-detail" id={detailId}>
                    <td colSpan={PIPELINE_COLUMNS.length + 2}>
                      <div className="sdlc-stage-groups">{expanded.map(renderGroup)}</div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t('all_stages')}</th>
            <td data-status="total" data-label={t('total_tasks')}>{formatNumber(total)}</td>
            {PIPELINE_COLUMNS.map((key, index) => (
              <td key={key} data-status={key} data-label={t('cell_' + key)}>{formatNumber(totals[index])}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
