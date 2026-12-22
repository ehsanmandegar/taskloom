import test from 'node:test';
import assert from 'node:assert/strict';
import { PIPELINE_COLUMNS, pipelineColumn, pipelineRows, pipelineTaskStage, FIXED_STAGES } from './workflow_stages.js';

test('stage filter matches pipeline rows for custom and missing stages across statuses', () => {
  const projects = [{ id: 'p', workflow: { stages: ['backend', 'custom'] }, agents: { backend: { enabled: false } } }];
  const tasks = [
    { project_config_id: 'p', sdlc_status: 'created' },
    { project_config_id: 'p', current_stage: 'custom', sdlc_status: 'failed' },
    { project_config_id: 'p', current_stage: 'legacy', sdlc_status: 'failed' },
  ];
  assert.deepEqual(tasks.filter(task => pipelineTaskStage(task, projects) === 'custom'), tasks.slice(0, 2));
  assert.equal(pipelineTaskStage({}, projects), 'analysis');
});

test('six fixed sections and separate statuses for each section', () => {
  const tasks = ['created', 'stage_running', 'human_review', 'stage_completed', 'failed']
    .map(sdlc_status => ({ current_stage: 'backend_review', sdlc_status }));
  const rows = pipelineRows([], '', tasks);
  assert.deepEqual(rows.map(row => row.stage),
    ['analysis', 'backend', 'backend_review', 'frontend', 'frontend_review', 'qa']);
  assert.equal(rows[2].total, 5);
  assert.deepEqual(rows[2].cells.map(cell => cell.tasks[0]), tasks);
  assert.equal(new Set(rows.flatMap(row => row.cells.map(cell => cell.id))).size, 30);
});

test('removed and disabled stages stay out while existing tasks remain visible', () => {
  const project = { id: 'p', workflow: { stages: FIXED_STAGES.slice(0, 2) }, agents: { backend: { enabled: false } } };
  const rows = pipelineRows([project], 'p', [{ current_stage: 'legacy', sdlc_status: 'done' }]);
  assert.deepEqual(rows.map(row => row.stage), ['analysis', 'legacy']);
  assert.equal(rows[1].cells[3].tasks.length, 1);
});

test('overview only lists stages used by visible projects in their chosen order', () => {
  const dws = { id: 'dws', workflow: { stages: ['analysis', 'backend', 'frontend'] } };
  assert.deepEqual(pipelineRows([dws], '', []).map(row => row.stage), dws.workflow.stages);
  assert.deepEqual(pipelineRows([dws], 'dws', []).map(row => row.stage), dws.workflow.stages);
});

test('status filter matches every pipeline column across all SDLC statuses', () => {
  const groups = {
    new: ['created'],
    active: ['analyzing', 'backend_running', 'frontend_running', 'n8n_running', 'testing', 'stage_running', 'revision'],
    waiting: ['human_review', 'human_qa', 'pending_approval', 'blocked'],
    complete: ['analysis_approved', 'stage_completed', 'done'],
    failed: ['failed'],
  };
  assert.deepEqual(PIPELINE_COLUMNS, Object.keys(groups));
  const tasks = Object.values(groups).flat().map(sdlc_status => ({ current_stage: 'custom', sdlc_status }));
  const row = pipelineRows([], '', tasks).find(row => row.stage === 'custom');
  for (const { key, tasks: inCell } of row.cells) {
    const filtered = tasks.filter(task => pipelineColumn(task) === key);
    assert.deepEqual(filtered.map(task => task.sdlc_status), groups[key]);
    assert.deepEqual(filtered, inCell);
  }
});
