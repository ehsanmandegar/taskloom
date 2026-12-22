import { t } from './i18n.ts';
// Names are getters so the current language is resolved when the catalog is read, not at import time.
export const DEFAULT_STAGE_CATALOG = [
  { id: 'analysis', get name() { return t('stage_name_analysis'); }, builtin: true, report_only: true },
  { id: 'backend', get name() { return t('stage_name_backend'); }, builtin: true, report_only: false },
  { id: 'backend_review', get name() { return t('stage_name_backend_review'); }, builtin: true, report_only: true },
  { id: 'frontend', get name() { return t('stage_name_frontend'); }, builtin: true, report_only: false },
  { id: 'frontend_review', get name() { return t('stage_name_frontend_review'); }, builtin: true, report_only: true },
  { id: 'qa', get name() { return t('stage_name_qa'); }, builtin: true, report_only: true },
];
export const FIXED_STAGES = DEFAULT_STAGE_CATALOG.map(stage => stage.id);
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
  for (const stages of orders.length ? orders : [FIXED_STAGES]) {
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
      const label = (selectedProject && visible[0]?.agents?.[stage]?.stage_name) || catalog.find(row => row.id === stage)?.name
        || visible.map(project => project.agents?.[stage]?.stage_name).find(Boolean) || stage;
      columns.push({ id: `stage:${stage}`, label, color: 'bg-purple-100', icon: byId.backend_running.icon });
    }
    if (stage === 'analysis') columns.push(byId.human_review, byId.analysis_approved);
  }
  if (!order.includes('analysis')) columns.push(byId.human_review, byId.analysis_approved);
  return [...columns, ...base.filter(stage => !['created', 'human_review', 'analysis_approved', ...Object.values(EXECUTION_STATUS)].includes(stage.id))].filter(Boolean);
}

export function pipelineTaskStage(task, projects) {
  return task.current_stage || enabledStages(projects.find(p => p.id === task.project_config_id))[0] || 'analysis';
}

export const PIPELINE_COLUMNS = ['new', 'active', 'waiting', 'complete', 'failed'];

export function pipelineColumn({ sdlc_status: status }) {
  if (status === 'created') return 'new';
  if (status === 'failed') return 'failed';
  if (['stage_completed', 'done', 'analysis_approved'].includes(status)) return 'complete';
  if (['human_review', 'human_qa', 'pending_approval', 'blocked'].includes(status)) return 'waiting';
  return 'active';
}

export function pipelineRows(projects, selected, tasks) {
  const visible = projects.filter(project => !selected || project.id === selected);
  const stages = new Set(visible.flatMap(enabledStages));
  if (!visible.length && !selected) FIXED_STAGES.forEach(stage => stages.add(stage));
  const rows = new Map([...stages]
    .map(stage => [stage, makeRow(stage)]));
  for (const task of tasks) {
    const stage = pipelineTaskStage(task, visible);
    if (!rows.has(stage)) rows.set(stage, makeRow(stage));
    const column = pipelineColumn(task);
    const row = rows.get(stage);
    row.cells.find(cell => cell.key === column).tasks.push(task);
    row.total++;
  }
  return [...rows.values()];
}

function makeRow(stage) {
  return { stage, total: 0, cells: PIPELINE_COLUMNS
    .map(key => ({ key, id: stage + ':' + key, tasks: [] })) };
}

export function enabledStages(project) {
  return (project?.workflow?.stages || []).filter(stage => project.agents?.[stage]?.enabled !== false);
}

// Keep both creation forms aligned with SDLCTaskManager.validate_split.
export function canSplitTask(project) {
  const stages = enabledStages(project);
  return stages[0] === 'analysis' && stages.length > 1;
}

// The first stage starts the task. Manual handoff can leave any other stage for last.
export function needsFinalPolicy(project) {
  const stages = enabledStages(project);
  const candidates = stages.length > 1 ? stages.slice(1) : stages;
  return candidates.some(stage => !Object.hasOwn(project.workflow.stage_review_roles || {}, stage));
}

export function toggleDraftStage(project, removed, stage) {
  const { workflow, agents } = project;
  const roles = { ...workflow.stage_review_roles };
  const previous = removed.find(item => item.stage === stage);
  const stages = [...workflow.stages];
  if (previous) {
    const next = previous.order.slice(previous.order.indexOf(stage) + 1).find(id => stages.includes(id));
    stages.splice(next ? stages.indexOf(next) : stages.length, 0, stage);
    if (previous.role !== undefined) roles[stage] = previous.role;
    removed = removed.filter(item => item !== previous);
  } else {
    const index = stages.indexOf(stage);
    if (index < 0 || stages.length === 1 || (agents[stage]?.enabled !== false && enabledStages(project).length === 1)) return {project, removed};
    const order = removed[0]?.order?.includes(stage) ? removed[0].order : workflow.stages;
    stages.splice(index, 1);
    removed = [...removed, { stage, order, enabled: agents[stage]?.enabled ?? true, role: roles[stage] }];
    delete roles[stage];
  }

  return {
    removed,
    project: {
      ...project,
      agents: { ...agents, [stage]: { ...agents[stage], enabled: previous?.enabled ?? false } },
      workflow: { ...workflow, stages, stage_review_roles: roles },
    },
  };
}

export function addProjectStage(project, definition) {
  const {id} = definition;
  if (definition.archived || project.workflow.stages.includes(id)) return project;
  return {...project,
    workflow: {...project.workflow, stages: [...project.workflow.stages, id]},
    agents: {...project.agents, [id]: selectedStageAgent(definition, project.agents[id])},
  };
}

export function moveProjectStage(project, index, delta) {
  const stages = [...project.workflow.stages];
  const target = index + delta;
  if (!stages[index] || !stages[target]) return project;
  [stages[index], stages[target]] = [stages[target], stages[index]];
  return {...project, workflow: {...project.workflow, stages}};
}

export function projectCatalog(catalog, project) {
  if (!project) return catalog;
  const rows = new Map(catalog.map(row => [row.id, row]));
  for (const id of project.workflow?.stages || []) {
    const row = rows.get(id) || {id, name: id, archived: true};
    rows.set(id, {...row, projectName: project.agents?.[id]?.stage_name?.trim()});
  }
  return [...rows.values()];
}
