import React from 'react';
import {BarChart3, ClipboardList, RefreshCw, Users} from 'lucide-react';
import { t } from './i18n';

export const stages=[
  {id:'analyst',label:t('dashboard_stage_analyst'),hint:t('dashboard_stage_analyst_hint')},
  {id:'developer',label:t('dashboard_stage_developer'),hint:t('dashboard_stage_developer_hint')},
  {id:'tester',label:t('dashboard_stage_tester'),hint:t('dashboard_stage_tester_hint')},
  {id:'product_owner',label:t('dashboard_stage_product_owner'),hint:t('dashboard_stage_product_owner_hint')},
];

const taskTitle=task=>task.session_name||task.task_id||t('dashboard_task_untitled');
const statusLabel=status=>({
  queued:t('dashboard_status_queued'),
  running:t('dashboard_status_running'),
  testing:t('dashboard_status_testing'),
  passed:t('dashboard_status_passed'),
  done:t('dashboard_status_done'),
  failed:t('dashboard_status_failed'),
  blocked:t('dashboard_status_blocked'),
  stopped:t('dashboard_status_stopped')
})[status]||status||t('dashboard_status_unknown');

export default function DashboardPages({view,tasks,assignments,onMove,loading,error,onRefresh,roleKnowledge={},onRoleKnowledgeChange,onSaveRoleKnowledge,roleKnowledgeSaving=false,roleKnowledgeNotice=''}){
  const counts=stages.map(stage=>tasks.filter(task=>(assignments[task.id]||task.role||'analyst')===stage.id).length);
  const maximum=Math.max(1,...counts);
  const heading=view==='overview'?t('dashboard_overview_heading'):t('dashboard_roles_heading');
  return <main className="dashboard-page" aria-label={heading}>
    <div className="dashboard-heading"><div><span className="dashboard-kicker">TASKLOOM / {view==='overview'?'OVERVIEW':'ROLES'}</span><h1>{heading}</h1><p>{view==='overview'?t('dashboard_overview_description'):t('dashboard_roles_description')}</p></div><button type="button" className="dashboard-refresh" onClick={onRefresh} disabled={loading}><RefreshCw size={16} className={loading?'spin':''}/>{loading?t('release_refreshing'):t('release_refresh')}</button></div>
    {error&&<p className="dashboard-error" role="alert">{error}</p>}
    {view==='roles'&&<div className="role-knowledge-toolbar"><p>{t('dashboard_role_knowledge_toolbar')}</p><button type="button" onClick={onSaveRoleKnowledge} disabled={roleKnowledgeSaving}>{roleKnowledgeSaving?t('dashboard_role_knowledge_saving'):t('dashboard_role_knowledge_save')}</button></div>}
    {view==='roles'&&roleKnowledgeNotice&&<p className="role-knowledge-notice" role="status">{roleKnowledgeNotice}</p>}
    {view==='overview'&&<>
      <div className="dashboard-stats"><article><ClipboardList size={19}/><div><span>{t('dashboard_stats_total')}</span><strong>{tasks.length.toLocaleString('fa-IR')}</strong></div></article><article><BarChart3 size={19}/><div><span>{t('dashboard_stats_running')}</span><strong>{tasks.filter(task=>['queued','running','testing'].includes(task.status)).length.toLocaleString('fa-IR')}</strong></div></article><article><Users size={19}/><div><span>{t('dashboard_stats_stages')}</span><strong>{stages.length.toLocaleString('fa-IR')}</strong></div></article></div>
      <section className="dashboard-chart" aria-label={t('dashboard_chart_title')}><div className="dashboard-section-heading"><div><h2>{t('dashboard_chart_title')}</h2><p>{t('dashboard_chart_description')}</p></div><BarChart3 size={19}/></div><div className="dashboard-chart-bars">{stages.map((stage,index)=><div className="dashboard-chart-row" key={stage.id}><span>{stage.label}</span><div className="dashboard-chart-track"><div style={{width:`${counts[index]?Math.max(7,counts[index]/maximum*100):0}%`}}/></div><strong>{counts[index].toLocaleString('fa-IR')}</strong></div>)}</div></section>
      <section className="dashboard-board-section" aria-label={t('dashboard_kanban_title')}><div className="dashboard-section-heading"><div><h2>{t('dashboard_kanban_title')}</h2><p>{t('dashboard_kanban_description')}</p></div></div><div className="dashboard-board">{stages.map((stage,index)=><section className={`dashboard-lane lane-${stage.id}`} key={stage.id} aria-label={stage.label} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const taskId=event.dataTransfer.getData('text/plain');if(taskId&&tasks.some(task=>task.id===taskId))onMove(taskId,stage.id)}}><div className="dashboard-lane-heading"><span className="dashboard-lane-dot"/><h3>{stage.label}</h3><b>{counts[index].toLocaleString('fa-IR')}</b></div><div className="dashboard-lane-cards">{tasks.filter(task=>(assignments[task.id]||'analyst')===stage.id).map(task=><article className="dashboard-task-card" key={task.id} draggable onDragStart={event=>{event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',task.id)}}><div className="dashboard-task-top"><span dir="auto">{task.task_id}</span><small className={`dashboard-task-status status-${task.status}`}>{statusLabel(task.status)}</small></div><h4 dir="auto">{taskTitle(task)}</h4><p dir="auto">{task.project_path?.split(/[\\/]/).filter(Boolean).pop()||t('dashboard_project_unknown')}</p><label>{t('dashboard_stage_label')}<select aria-label={t('dashboard_stage_select_label').replace('{title}',taskTitle(task))} value={stage.id} onChange={event=>onMove(task.id,event.target.value)}>{stages.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select></label></article>)}{!counts[index]&&<div className="dashboard-lane-empty">{t('dashboard_lane_no_tasks')}</div>}</div></section>)}</div></section>
    </>}
    {view==='roles'&&<div className="dashboard-roles">{stages.map((stage,index)=><article key={stage.id}><div className="dashboard-role-header"><div className="dashboard-role-number">{String(index+1).padStart(2,'0')}</div><div><h2>{stage.label}</h2><p>{stage.hint}</p></div><b>{t('dashboard_role_task_count').replace('{count}',counts[index].toLocaleString('fa-IR'))}</b></div><label className="role-knowledge-label" htmlFor={`role-knowledge-${stage.id}`}>{t('dashboard_role_knowledge_label')}<input id={`role-knowledge-${stage.id}`} type="text" dir="ltr" value={roleKnowledge[stage.id]||''} onChange={event=>onRoleKnowledgeChange(stage.id,event.target.value)} placeholder={stage.id==='developer'?t('dashboard_role_knowledge_placeholder_dev'):t('dashboard_role_knowledge_placeholder_other')} autoComplete="off"/></label></article>)}</div>}
  </main>;
}
