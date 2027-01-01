import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stageRuns} from './stage_runs.js';

test('each retry has its own output, actor and timing',()=>{
  const timeline = [
    {stage:'qa',kind:'stage_started',at:'2026-01-01T10:00:00Z',actor:'human'},
    {stage:'qa',kind:'stage_failed',at:'2026-01-01T10:00:07Z',message:'timeout'},
    {stage:'qa',kind:'stage_started',at:'2026-01-01T10:01:00Z',actor:'qa'},
    {stage:'qa',kind:'stage_completed',at:'2026-01-01T10:01:04Z',duration_seconds:3.5},
  ];
  const runs=stageRuns({timeline,agent_results:{qa:{status:'completed',summary:'passed'}}},['qa']);
  assert.deepEqual(runs.map(r=>[r.status,r.message,r.actor,r.duration]),[['failed','timeout','human',7],['done','passed','qa',3.5]]);
});

test('missing events stay unknown and custom stages remain visible',()=>{
  const runs=stageRuns({timeline:[{stage:'design',kind:'stage_started'},{stage:'design',kind:'stage_started'}],current_stage:'design',sdlc_status:'blocked'},['qa']);
  assert.deepEqual(runs.map(r=>r.status),['queued','unrecorded','blocked']);
  assert.ok(runs.every(r=>r.duration===null));
});

test('active and approval stages are distinct',()=>{
  for (const [sdlc_status,expected] of [['human_review','waiting'],['stage_running','running'],['failed','failed']]){
    assert.equal(stageRuns({current_stage:'custom',sdlc_status},[])[0].status,expected);
  }
});
