import assert from 'node:assert/strict';
import test from 'node:test';
import { workflowFlow } from './workflow_flow.js';

test('human analysis review accepts to the next selected stage and sends feedback to analysis', () => {
  const { nodes, edges } = workflowFlow({ stages: ['analysis', 'backend', 'frontend'], require_analysis_approval: true });
  assert.equal(nodes.find(node => node.id === 'analysis-review').mode, 'human');
  assert.ok(edges.some(edge => edge.from === 'analysis-review' && edge.to === 'stage:backend' && edge.kind === 'approved'));
  assert.ok(edges.some(edge => edge.from === 'analysis-review' && edge.to === 'stage:analysis' && edge.kind === 'feedback'));
});

test('reordering and disabling stages changes the preview including custom stages', () => {
  const { nodes, edges } = workflowFlow({ stages: ['pm', 'frontend', 'analysis', 'backend'] }, { frontend: { enabled: false } });
  assert.deepEqual(nodes.filter(node => node.kind === 'stage').map(node => node.stage), ['pm', 'analysis', 'backend']);
  assert.ok(edges.some(edge => edge.from === 'stage:pm' && edge.to === 'stage:analysis'));
});

test('automatic gates never claim a compulsory human approval or feedback loop', () => {
  const { nodes, edges } = workflowFlow({ stages: ['analysis'], auto_analysis_approval: true, auto_final_approval: true });
  assert.ok(nodes.filter(node => node.kind === 'review').every(node => node.mode === 'automatic'));
  assert.ok(edges.every(edge => !['feedback', 'send-back'].includes(edge.kind)));
});

test('conditional final review shows the return to analysis before integration', () => {
  const { nodes, edges } = workflowFlow({ stages: ['analysis', 'qa'], require_final_human_approval: true, auto_final_approval: true });
  assert.equal(nodes.find(node => node.id === 'final-review').mode, 'conditional');
  assert.ok(edges.some(edge => edge.from === 'final-review' && edge.to === 'stage:analysis' && edge.kind === 'send-back'));
});

test('workflows without analysis never invent an analysis stage or a return to it', () => {
  const { nodes, edges } = workflowFlow({ stages: ['backend', 'qa'], require_analysis_approval: true, require_final_human_approval: true });
  assert.ok(nodes.every(node => node.id !== 'analysis-review'));
  assert.ok(edges.every(edge => edge.to !== 'stage:analysis'));
});

test('assigned reviews follow their agent and return feedback to that agent', () => {
  const { nodes, edges } = workflowFlow({
    stages: ['analysis', 'n8n', 'pm'],
    stage_review_roles: { analysis: 'analysis', n8n: 'backend', pm: 'pm' },
    require_final_human_approval: true,
  });
  assert.ok(nodes.every(node => !['analysis-review', 'final-review'].includes(node.id)));
  assert.equal(nodes.find(node => node.id === 'review:n8n').role, 'backend');
  assert.equal(nodes.find(node => node.id === 'review:pm').final, true);
  assert.ok(edges.some(edge => edge.from === 'review:n8n' && edge.to === 'stage:n8n' && edge.kind === 'feedback'));
  assert.ok(edges.some(edge => edge.from === 'review:n8n' && edge.to === 'stage:pm' && edge.kind === 'approved'));
  assert.ok(edges.some(edge => edge.from === 'review:pm' && edge.to === 'done' && edge.kind === 'approved'));
});
