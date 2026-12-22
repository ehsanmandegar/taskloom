import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STAGE_CATALOG, pipelineStages, pipelineStatus, selectedStageAgent } from './workflow_stages.js';
import { stageLabel } from './sdlc_automation.js';

const ids = ['created', 'analyzing', 'human_review', 'analysis_approved', 'backend_running', 'n8n_running', 'frontend_running', 'testing', 'human_qa', 'revision', 'pending_approval', 'done', 'failed', 'blocked'];
const base = ids.map(id => ({ id, label: id, icon: 'icon' }));
const catalog = [...DEFAULT_STAGE_CATALOG, { id: 'pm', name: 'PM', report_only: true }];
const project = (id, stages) => ({ id, workflow: { stages }, agents: {} });

test('PM appears in its chosen pipeline position and gets its actual task status', () => {
  const stages = pipelineStages(base, [project('one', ['analysis', 'pm', 'backend'])], 'one', catalog);
  assert.ok(stages.findIndex(row => row.id === 'stage:pm') < stages.findIndex(row => row.id === 'backend_running'));
  assert.equal(stages.find(row => row.id === 'stage:pm').label, 'PM');
  assert.equal(pipelineStatus({ sdlc_status: 'stage_running', current_stage: 'pm' }), 'stage:pm');
  assert.equal(pipelineStatus({ sdlc_status: 'human_review', current_stage: 'pm' }), 'human_review');
});

test('a shared stage only appears in pipelines of projects that selected it', () => {
  const projects = [project('one', ['pm', 'backend']), project('two', ['backend'])];
  assert.ok(pipelineStages(base, projects, '', catalog).some(row => row.id === 'stage:pm'));
  assert.ok(!pipelineStages(base, projects, 'two', catalog).some(row => row.id === 'stage:pm'));
  assert.equal(stageLabel('pm', key => key, catalog), 'PM');
});

test('adding a stage preserves its project-specific repository and prompt', () => {
  const existing = { enabled: false, system_prompt: 'custom priorities', repository: { url: 'https://example.test/team/pm.git' } };
  const selected = selectedStageAgent(catalog.at(-1), existing);
  assert.equal(selected.report_only, true);
  assert.equal(selected.enabled, true);
  assert.equal(selected.system_prompt, existing.system_prompt);
  assert.deepEqual(selected.repository, existing.repository);
});
