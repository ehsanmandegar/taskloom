import { t } from './i18n.ts';
// Names are getters so the current language is resolved when the catalog is read, not at import time.
export const DEFAULT_STAGE_CATALOG = [
  { id: 'analysis', get name() { return t('stage_name_analysis'); }, builtin: true, report_only: true },
  { id: 'backend', get name() { return t('stage_name_backend'); }, builtin: true, report_only: false },
  { id: 'n8n', name: 'n8n', builtin: true, report_only: false },
  { id: 'frontend', get name() { return t('stage_name_frontend'); }, builtin: true, report_only: false },
  { id: 'qa', get name() { return t('workflow_stages_quality_control'); }, builtin: true, report_only: true },
];
export const EXECUTION_STATUS = { analysis: 'analyzing', backend: 'backend_running', n8n: 'n8n_running', frontend: 'frontend_running', qa: 'testing' };
export const pipelineStatus = task => task.sdlc_status === 'stage_running' ? `stage:${task.current_stage}` : task.sdlc_status;

export function selectedStageAgent(definition, current) {
  return { stage_name: definition.builtin ? '' : definition.name, report_only: definition.report_only,
    system_prompt: definition.description || '', ...current, enabled: true };
}

export function pipelineStages(base, projects, selectedProject, catalog, tasks = []) {
  const visible = selectedProject ? projects.filter(project => project.id === selectedProject) : projects;
  const orders = visible.map(project => (project.workflow?.stages || []).filter(stage => project.agents?.[stage]?.enabled !== false));
  const order = [];
  for (const stages of orders.length ? orders : [Object.keys(EXECUTION_STATUS)]) {
    stages.forEach((stage, index) => {
      if (order.includes(stage)) return;
      const next = stages.slice(index + 1).find(item => order.includes(item));
      order.splice(next ? order.indexOf(next) : order.length, 0, stage);
    });
  }
  for (const task of tasks) {
    if (task.sdlc_status === 'stage_running' && (!selectedProject || task.project_config_id === selectedProject) && !order.includes(task.current_stage))
      order.push(task.current_stage);
  }
  const byId = Object.fromEntries(base.map(stage => [stage.id, stage]));
  const columns = [byId.created];
  for (const stage of order) {
    if (EXECUTION_STATUS[stage]) columns.push(byId[EXECUTION_STATUS[stage]]);
    else {
      const label = catalog.find(row => row.id === stage)?.name
        || visible.map(project => project.agents?.[stage]?.stage_name).find(Boolean) || stage;
      columns.push({ id: `stage:${stage}`, label, color: 'bg-purple-100', icon: byId.backend_running.icon });
    }
    if (stage === 'analysis') columns.push(byId.human_review, byId.analysis_approved);
  }
  if (!order.includes('analysis')) columns.push(byId.human_review, byId.analysis_approved);
  return [...columns, ...base.filter(stage => !['created', 'human_review', 'analysis_approved', ...Object.values(EXECUTION_STATUS)].includes(stage.id))].filter(Boolean);
}
