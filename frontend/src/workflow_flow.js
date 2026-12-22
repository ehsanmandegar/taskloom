import { approvalMode } from './sdlc_automation.js';

// Match the active runner: only enabled stages, in the project's chosen order.
export function workflowFlow(workflow, agents = {}) {
  const stages = (workflow.stages || []).filter(stage => agents[stage]?.enabled !== false);
  const nodes = [{ id: 'start', kind: 'start' }];
  for (const stage of stages) {
    nodes.push({ id: `stage:${stage}`, kind: 'stage', stage });
    if (Object.hasOwn(workflow.stage_review_roles || {}, stage)) {
      nodes.push({ id: `review:${stage}`, kind: 'review', mode: 'human', stage,
        role: workflow.stage_review_roles[stage], final: stage === stages.at(-1) });
    } else if (stage === 'analysis') {
      nodes.push({ id: 'analysis-review', kind: 'review', mode: approvalMode(workflow, 'analysis') });
    }
  }
  if (stages.length && !nodes.at(-1).final) {
    nodes.push({ id: 'final-review', kind: 'review', mode: approvalMode(workflow, 'final') });
  }
  nodes.push({ id: 'done', kind: 'done' });
  const edges = nodes.slice(0, -1).map((node, index) => ({
    from: node.id, to: nodes[index + 1].id, kind: node.kind === 'review' ? 'approved' : 'next',
  }));
  for (const node of nodes) {
    if (node.kind === 'review' && node.stage) {
      edges.push({ from: node.id, to: `stage:${node.stage}`, kind: 'feedback' });
    }
  }
  if (stages.includes('analysis')) {
    if (nodes.some(node => node.id === 'analysis-review') && approvalMode(workflow, 'analysis') !== 'automatic') {
      edges.push({ from: 'analysis-review', to: 'stage:analysis', kind: 'feedback' });
    }
    if (nodes.some(node => node.id === 'final-review' && node.mode !== 'automatic')) {
      edges.push({ from: 'final-review', to: 'stage:analysis', kind: 'send-back' });
    }
  }
  return { nodes, edges };
}
