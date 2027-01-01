import React from 'react';
import {CheckCircle2, Circle, Clock, PauseCircle, HelpCircle, PlayCircle, XCircle} from 'lucide-react';
import {useTranslation} from './translation_context';
import {formatDuration} from './sdlc_automation.js';
import {stageRuns} from './stage_runs.js';

const states = {
  queued:[Circle,'idle'],running:[PlayCircle,'info'],waiting:[Clock,'warning'],
  blocked:[PauseCircle,'warning'],done:[CheckCircle2,'success'],failed:[XCircle,'danger'],unrecorded:[HelpCircle,'idle'],
};

export default function StageRuns({task,stages,label}) {
  const {t,language,formatNumber}=useTranslation();
  const runs=stageRuns(task,stages);
  if (!runs.length) return null;
  const formatter=new Intl.DateTimeFormat(language==='fa'?'fa-IR':'en-US',{dateStyle:'short',timeStyle:'medium'});
  const time=value=>Number.isFinite(Date.parse(value)) ? <time dateTime={value}>{formatter.format(new Date(value))}</time> : '—';
  return <section className="tl-runs">
    <h3>{t('workflow_stages_title')}</h3>
    {runs.map(run=>{
      const [Icon,tone]=states[run.status];
      return <details key={JSON.stringify([run.stage,run.index])} className={'tl-tone-'+tone}>
        <summary>
          <strong><bdi>{label(run.stage)}</bdi> {run.count>1 && <small>#{formatNumber(run.index+1)}</small>}</strong>
          <span><Icon size={15}/>{t('exec_state_'+run.status)}</span>
          <bdi>{run.duration==null?'—':formatDuration(run.duration,t)}</bdi>
        </summary>
        <dl>
          <div><dt>{t('run_actor')}</dt><dd><bdi>{run.actor===run.stage?label(run.stage):run.actor||'—'}</bdi></dd></div>
          <div><dt>{t('run_start')}</dt><dd>{time(run.start)}</dd></div>
          <div><dt>{t('run_end')}</dt><dd>{time(run.end)}</dd></div>
        </dl>
        {run.message&&<p dir="auto">{run.message}</p>}
      </details>;
    })}
  </section>;
}
