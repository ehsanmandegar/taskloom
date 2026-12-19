import {authHeaders} from './auth.js';
import React, {useEffect, useState} from 'react';
import {GitBranch, RefreshCw} from 'lucide-react';
import {gitTaskRows} from './git_tasks.js';
import { t } from './i18n';

export default function GitTaskList({api,projectPath,refreshKey,onSelect}){
  const [branches,setBranches]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const project=projectPath.trim();
  useEffect(()=>{if(!project){setBranches(null);setError('');return}let cancelled=false;const timer=setTimeout(async()=>{setLoading(true);setBranches(null);setError('');try{const response=await fetch(`${api}/api/branches?project_path=${encodeURIComponent(project)}`,{headers:authHeaders()});const data=await response.json();if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:t('git_tasks_error_reading'));if(!cancelled)setBranches(data)}catch(err){if(!cancelled)setError(err.message)}finally{if(!cancelled)setLoading(false)}},300);return()=>{cancelled=true;clearTimeout(timer)}},[api,project,refreshKey]);
  async function refresh(){if(!project)return;setLoading(true);setError('');try{const response=await fetch(`${api}/api/branches?project_path=${encodeURIComponent(project)}`,{headers:authHeaders()});const data=await response.json();if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:t('git_tasks_error_reading'));setBranches(data)}catch(err){setError(err.message)}finally{setLoading(false)}}
  const rows=gitTaskRows(branches);
  return <section className="git-task-list card" aria-label={t('git_tasks_title')}><div className="git-task-list-heading"><div><span className="git-task-list-icon"><GitBranch size={17}/></span><div><h2>{t('git_tasks_title')}</h2><p dangerouslySetInnerHTML={{ __html: t('git_tasks_description') }}/></div></div><button type="button" onClick={refresh} disabled={!project||loading} aria-label={t('git_tasks_refresh_aria')}><RefreshCw size={15} className={loading?'spin':''}/> {t('git_tasks_update_button')}</button></div>
    {!project?<p className="git-task-list-empty">{t('git_tasks_no_project')}</p>:error?<p className="git-task-list-error" role="alert">{error}</p>:loading&&!branches?<p className="git-task-list-empty">{t('git_tasks_loading')}</p>:rows.length?<div className="git-task-table-wrap"><table className="git-task-table"><thead><tr><th>{t('git_tasks_col_task_id')}</th><th>{t('git_tasks_col_branch')}</th><th>{t('git_tasks_col_location')}</th><th>{t('git_tasks_col_status')}</th><th></th></tr></thead><tbody>{rows.map(row=><tr key={row.branch}><td dir="ltr">{row.taskId}</td><td dir="ltr"><code>{row.branch}</code></td><td>{row.local&&row.remote?t('git_tasks_location_both'):row.local?t('git_tasks_location_local'):t('git_tasks_location_remote')}</td><td>{row.current?<span className="git-task-current">{t('git_tasks_status_active')}</span>:'—'}</td><td><button type="button" onClick={()=>onSelect(row.taskId)}>{t('git_tasks_select_button')}</button></td></tr>)}</tbody></table></div>:<p className="git-task-list-empty" dangerouslySetInnerHTML={{ __html: t('git_tasks_no_branches') }}/>}
  </section>;
}
