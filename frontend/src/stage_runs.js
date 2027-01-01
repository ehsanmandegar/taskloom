import {pipelineColumn} from './workflow_stages.js';

// Preserve the audit order for events with the same timestamp.
export function stageRuns(task, stages) {
  const groups = new Map(stages.map(stage=>[stage,[]]));
  for (const event of task.timeline || []) {
    if (!event.stage || !['stage_started','stage_completed','stage_failed'].includes(event.kind)) continue;
    if (!groups.has(event.stage)) groups.set(event.stage,[]);
    const runs = groups.get(event.stage);
    if (event.kind==='stage_started') {
      runs.push({start:event});
    } else {
      if (!runs.length || runs.at(-1).end) runs.push({});
      runs.at(-1).end=event;
    }
  }
  for (const stage of [...(task.completed_stages || []),task.current_stage,...Object.keys(task.agent_results||{})]) {
    if (stage && !groups.has(stage)) groups.set(stage,[]);
  }
  return [...groups].flatMap(([stage,runs])=>{
    if (!runs.length) runs.push({});
    return runs.map(({start,end},index)=>{
      const latest=index===runs.length-1;
      const current=latest && stage===task.current_stage;
      const result=latest ? task.agent_results?.[stage] : null;
      const seconds=(Date.parse(end?.at)-Date.parse(start?.at))/1000;
      const duration=end?.duration_seconds ?? (Number.isFinite(seconds)&&seconds>=0 ? seconds : null);
      let status='unrecorded';
      if (end) status=end.kind==='stage_failed'?'failed':'done';
      else if (current && task.sdlc_status==='blocked') status='blocked';
      else if (current && task.sdlc_status==='revision') status='waiting';
      else if (current) status=({active:'running',waiting:'waiting',failed:'failed',complete:'done',new:'queued'})[pipelineColumn(task)];
      else if (latest && (task.completed_stages||[]).includes(stage)) status='done';
      else if (!start && !result) status='queued';
      else if (result) status=({completed:'done',needs_human:'waiting',needs_revision:'waiting',blocked:'blocked',failed:'failed'})[result.status]||status;
      const actor=start?.actor || end?.actor || (current && task.current_agent) || result?.agent;
      const summary=latest && !['running','queued'].includes(status) && result?.status===(status==='done'?'completed':status) ? result.summary : '';
      return {stage,index,count:runs.length,start:start?.at,end:end?.at,duration,status,actor,message:summary||end?.message};
    });
  });
}
