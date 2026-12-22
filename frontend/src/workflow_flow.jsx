import { t, tf } from './i18n';
import React, { useId, useState } from 'react';
import { GitBranch, Info, RotateCcw } from 'lucide-react';
import { stageLabel } from './sdlc_automation.js';
import { workflowFlow } from './workflow_flow.js';
import './workflow_flow.css';

const REVIEW_NAMES = {
  'analysis-review': { get human() { return t('workflow_flow_analysis_human_review'); }, get conditional() { return t('workflow_flow_analysis_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_continue_analysis'); } },
  'final-review': { get human() { return t('workflow_flow_final_human_approval'); }, get conditional() { return t('workflow_flow_final_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_finish'); } },
};

export default function WorkflowFlow({ workflow, agents, catalog = [], t }) {
  const uid = useId().replace(/:/g, '');
  const [selected, setSelected] = useState('analysis-review');
  const { nodes, edges } = workflowFlow(workflow, agents);
  const positions = Object.fromEntries(nodes.map((node, index) => [node.id, 58 + index * 108]));
  const label = node => node.kind === 'stage' ? stageLabel(node.stage, t, catalog)
    : node.kind === 'review' && node.stage ? (node.final ? t('stage_reviews_approve_flow') : tf('workflow_flow_review_named', stageLabel(node.stage, t, catalog)))
    : node.kind === 'review' ? REVIEW_NAMES[node.id][node.mode]
      : node.kind === 'start' ? t('create_task') : t('workflow_flow_task_completion');
  const description = node => {
    if (node.kind === 'review' && node.stage) {
      if (node.final && node.role) {
        return tf('workflow_flow_reviewer_approves_flow', stageLabel(node.role, t, catalog));
      }
      return node.role
        ? tf('workflow_flow_reviewer_decides', stageLabel(node.role, t, catalog))
        : t('workflow_flow_select_reviewer_role');
    }
    if (node.kind === 'stage') return t('workflow_flow_done_description');
    if (node.id === 'analysis-review') {
      if (node.mode === 'human') return t('workflow_flow_analysis_review_description');
      if (node.mode === 'conditional') return t('workflow_flow_analysis_auto_approve_description');
      return t('workflow_flow_analysis_no_forced_stop');
    }
    if (node.id === 'final-review') {
      if (node.mode === 'human') return t('workflow_flow_final_review_description');
      if (node.mode === 'conditional') return t('workflow_flow_final_auto_approve_description');
      return t('workflow_flow_no_final_human_required');
    }
    return node.kind === 'start' ? t('workflow_flow_start_first_stage') : t('workflow_flow_stages_done_description');
  };
  const active = nodes.find(node => node.id === selected) || nodes[0];
  return (
    <section className="workflow-flow" aria-label={t('workflow_flow_chart_title')}>
      <div className="workflow-flow-heading">
        <h4><GitBranch size={17} /> {t('workflow_flow_chart_map_title')}</h4>
        <span>{t('workflow_flow_live_preview')}</span>
      </div>
      <p className="sdlc-form-hint">{t('workflow_flow_live_preview_hint')}</p>
      <div className="workflow-flow-legend">
        <span><i className="workflow-flow-dot stage" /> {t('workflow_flow_stage_execution')}</span>
        <span><i className="workflow-flow-dot review" /> {t('workflow_flow_decision_and_approval')}</span>
        <span><i className="workflow-flow-dot feedback" /> {t('workflow_flow_return_with_feedback')}</span>
      </div>
      <p>{t('manual_route')}</p>
      <div className="workflow-flow-scroll" tabIndex={0} role="region" aria-label={t('workflow_flow_chart_caption')}>
        <svg viewBox={`0 0 720 ${nodes.length * 108 + 8}`} className="workflow-flow-svg" role="group" aria-label={t('workflow_flow_chart_subtitle')}>
          <defs>
            {['next', 'feedback'].map(kind => <marker key={kind} id={`${uid}-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={kind === 'next' ? '#16a34a' : '#dc6060'} />
            </marker>)}
          </defs>
          {edges.map(edge => {
            const from = positions[edge.from], to = positions[edge.to];
            const returning = ['feedback', 'send-back'].includes(edge.kind);
            const lane = edge.kind === 'feedback' ? 100 : 640;
            const endX = edge.kind === 'feedback' ? 225 : 495;
            return <g key={`${edge.from}-${edge.to}`} className={returning ? 'workflow-flow-return' : 'workflow-flow-forward'}>
              <path d={returning ? `M ${endX} ${from} H ${lane} V ${to} H ${endX}` : `M 360 ${from + 33} V ${to - 36}`}
                markerEnd={`url(#${uid}-${returning ? 'feedback' : 'next'})`} />
              {returning ? <text x={lane} y={from - 14} textAnchor="middle" direction="rtl">
                {edge.kind === 'feedback' ? t('workflow_flow_rejection_feedback') : t('workflow_flow_issue_back_to_analysis')}
              </text> : edge.to.startsWith('stage:') && edge.from !== 'start' ?
                <text x="430" y={from + 59} textAnchor="middle">{t('handoff')}</text>
                : edge.kind === 'approved' && <text x="400" y={from + 59} textAnchor="middle" direction="rtl">{nodes.find(node => node.id === edge.from).mode === 'automatic' ? t('create_task_continue') : t('approve')}</text>}
            </g>;
          })}
          {nodes.map(node => <g key={node.id} transform={`translate(360 ${positions[node.id]})`}
            className={`workflow-flow-node ${node.kind} ${active.id === node.id ? 'selected' : ''}`}
            role="button" tabIndex={0} aria-label={label(node)} aria-pressed={active.id === node.id}
            onClick={() => setSelected(node.id)} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(node.id); }
            }}>
            {node.kind === 'review'
              ? <path d="M -111 -33 H 111 L 135 0 L 111 33 H -111 L -135 0 Z" />
              : <rect x="-135" y="-33" width="270" height="66" rx={node.kind === 'stage' ? 12 : 32} />}
            <text textAnchor="middle" direction="rtl" y="-3">{label(node)}</text>
            <text className="workflow-flow-subtitle" textAnchor="middle" direction="rtl" y="19">
              {node.kind === 'stage' ? t('workflow_flow_agent_execution') : node.kind === 'review' ? ({ human: t('workflow_flow_human_decision'), conditional: t('workflow_flow_auto_or_human'), automatic: t('workflow_flow_no_forced_human_approval') })[node.mode] : node.kind === 'start' ? t('workflow_flow_start') : t('workflow_flow_end')}
            </text>
          </g>)}
        </svg>
      </div>
      <div className="workflow-flow-detail" aria-live="polite">
        <strong><Info size={15} /> {label(active)}</strong>
        <p>{description(active)}</p>
      </div>
      <div className="workflow-flow-revisions">
        <strong><RotateCcw size={15} /> {t('workflow_flow_fix_path_title')}</strong>
        <p>{t('workflow_flow_fix_path_description')}</p>
        <small>{t('workflow_flow_up_to')} {workflow.max_revision_attempts ?? 3} {t('workflow_flow_fix_rounds_and_errors')} {workflow.auto_retry_failed_stages > 0 ? tf('workflow_flow_auto_retries_then_human', workflow.auto_retry_failed_stages) : t('workflow_flow_human_attention')}{t('workflow_flow_stop_possible_in_review')}</small>
      </div>
    </section>
  );
}
