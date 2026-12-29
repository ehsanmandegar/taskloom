import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  AUTONOMY_DEFAULTS, EVENT_LABELS, approvalMode, approvalModePatch, autonomySummary, canSendBack, eventMessage, formatDuration, formatPercent, riskTone, withAutonomyDefaults,
} from './sdlc_automation.js';
import { t } from './i18n.ts';

test('one approval choice respects server gate precedence for every existing flag combination', () => {
  for (const [stage, required, automatic] of [
    ['analysis', 'require_analysis_approval', 'auto_analysis_approval'],
    ['final', 'require_final_human_approval', 'auto_final_approval'],
  ]) {
    assert.equal(approvalMode({}, stage), 'automatic');
    for (const gate of [false, true]) {
      for (const auto of [false, true]) {
        const workflow = {[required]: gate, [automatic]: auto};
        assert.equal(approvalMode(workflow, stage), !gate ? 'automatic' : auto ? 'conditional' : 'human');
        // Changing a policy must reset both flags, including stale flags from a previous choice.
        for (const mode of ['human', 'conditional', 'automatic']) {
          const next = {...workflow, ...approvalModePatch(stage, mode)};
          assert.equal(approvalMode(next, stage), mode);
          assert.equal(next[required], mode !== 'automatic');
          assert.equal(next[automatic], mode === 'conditional');
        }
      }
    }
  }
});

test('a task can be sent back to analysis unless it is running or already merged into develop', () => {
  assert.equal(canSendBack(null), false);
  for (const status of ['human_review', 'pending_approval', 'done', 'failed']) assert.equal(canSendBack({sdlc_status: status}), true, status);
  for (const status of ['analyzing', 'backend_running', 'testing', 'revision', 'created']) assert.equal(canSendBack({sdlc_status: status}), false, status);
  const merged = {sdlc_status: 'done', repos: {r: {integration: {merged_into_develop: true}}}};
  assert.equal(canSendBack(merged), false);
  assert.equal(canSendBack({sdlc_status: 'done', repos: {r: {integration: {merged_into_develop: false}}}}), true);
});

test('reanalysis is unavailable during an assigned review or after all parts were pushed', () => {
  assert.equal(canSendBack({sdlc_status:'human_review', stage_review:{id:'r'}}), false);
  assert.equal(canSendBack({sdlc_status:'pending_approval', parts:[{}], part_index:1}), false);
  assert.equal(canSendBack({sdlc_status:'failed', parts:[{}], part_index:0}), true);
});

test('durations read naturally', () => {
  // Without t (fallback to Persian)
  assert.equal(formatDuration(null), '—');
  assert.equal(formatDuration(42.4), '42 ثانیه');
  assert.equal(formatDuration(125), '2 دقیقه و 5 ثانیه');
  assert.equal(formatDuration(180), '3 دقیقه');
  assert.equal(formatDuration(3720), '1 ساعت و 2 دقیقه');
  
  // With mock t function (English)
  const mockT = key => ({seconds: 'seconds', minutes: 'minutes', hours: 'hours', and: 'and'}[key] || key);
  assert.equal(formatDuration(42, mockT), '42 seconds');
  assert.equal(formatDuration(125, mockT), '2 minutes and 5 seconds');
  assert.equal(formatDuration(180, mockT), '3 minutes');
  assert.equal(formatDuration(3720, mockT), '1 hours and 2 minutes');
});

test('percentages and risk tones', () => {
  assert.equal(formatPercent(null), '—');
  assert.equal(formatPercent(0.667), '67٪');
  assert.equal(riskTone('low'), 'green');
  assert.equal(riskTone('high'), 'red');
  assert.equal(riskTone('?'), 'gray');
});

test('every audit-trail event kind the backend records has a label', () => {
  const policy = readFileSync(new URL('../../backend/app/services.py', import.meta.url), 'utf8')
    + readFileSync(new URL('../../backend/app/main.py', import.meta.url), 'utf8');
  const kinds = new Set([...policy.matchAll(/record_event\([^,]+,\s*"([a-z_]+)"/g)].map(match => match[1]));
  assert.ok(kinds.size >= 8, `found ${[...kinds]}`);
  for (const kind of kinds) assert.ok(EVENT_LABELS[kind], `missing label for ${kind}`);
});

test('older projects get safe autonomy defaults (a human decides everything)', () => {
  const flow = withAutonomyDefaults({require_final_human_approval: true});
  assert.equal(flow.require_final_human_approval, true);
  assert.deepEqual({...flow, require_final_human_approval: undefined}, {...AUTONOMY_DEFAULTS, require_final_human_approval: undefined});
  assert.equal(autonomySummary(null), 'هیچ — همهٔ تصمیم‌ها با انسان');
  assert.match(autonomySummary({auto_final_approval: true, auto_approval_max_risk: 'medium', auto_retry_failed_stages: 2}), /تأیید نهایی.*متوسط.*2 تلاش/);
});

test('timeline messages show created titles and stage names in the active language', () => {
  const created = {kind: 'created', message: 'Task created: Fix the design', stage: '', actor: 'human'};
  const createdMessage = eventMessage(created, null, []);
  assert.match(createdMessage, /Fix the design/);
  assert.ok(!createdMessage.includes('Task created'));
  const started = {kind: 'stage_started', message: 'Started analysis', stage: 'analysis', actor: 'analysis'};
  const startedMessage = eventMessage(started, t, []);
  assert.ok(!startedMessage.includes('Started'));
  assert.ok(startedMessage.includes(t('stage_name_analysis')));
  const awaiting = eventMessage({kind: 'awaiting_handoff', message: 'analysis completed. Select the destination stage.', stage: 'analysis'}, t, []);
  assert.ok(awaiting.includes(t('stage_name_analysis')) && !awaiting.includes('Select the destination'));
  const handoff = eventMessage({kind: 'handoff', message: 'analysis \u2192 backend', stage: 'backend'}, t, []);
  assert.ok(handoff.includes(t('stage_name_analysis')) && handoff.includes(t('stage_name_backend')) && !handoff.includes('analysis'));
  const human = eventMessage({kind: 'human_response', message: 'agent_unavailable: resume', stage: 'analysis'}, t, []);
  assert.ok(human.includes(t('sdlc_response_resume')) && !human.includes('agent_unavailable'));
  const escalated = eventMessage({kind: 'escalated', message: 'Waiting for a human: analysis: agent unavailable', stage: 'analysis'}, t, []);
  assert.ok(escalated.includes(t('stage_name_analysis')) && !escalated.includes('Waiting for a human'));
  assert.equal(eventMessage({kind: 'other', message: 'raw server message'}, null, []), 'raw server message');
  assert.equal(eventMessage(null, null, []), '');
});
