import fs from "node:fs";

function applyOne(src, from, to) {
  if (src.includes(from)) return src.replace(from, to);
  const cf = from.replace(/\n/g, "\r\n"), ct = to.replace(/\n/g, "\r\n");
  if (src.includes(cf)) return src.replace(cf, ct);
  return null;
}
function edit(file, pairs) {
  let s = fs.readFileSync(file, "utf8");
  for (const [from, to] of pairs) {
    const next = applyOne(s, from, to);
    if (next === null) throw new Error(file + ": anchor not found: " + JSON.stringify(from).slice(0, 120));
    s = next;
  }
  fs.writeFileSync(file, s);
  console.log("updated", file);
}

for (const f of ["src/gitlab.js", "src/auth.js", "src/project_builder.js", "src/workflow_stages.js", "src/releases.js", "src/sdlc_automation.js"]) {
  if (fs.readFileSync(f, "utf8").includes("from './i18n';")) edit(f, [["from './i18n';", "from './i18n.ts';"]]);
}

edit("src/project_builder.js", [[
`export const STACK_OPTIONS = [
  {value: 'auto', label: t('project_builder_stack_auto')},
  {value: 'python', label: 'Python (pytest)'},
  {value: 'node', label: 'Node.js (node:test)'},
  {value: 'web', label: t('project_builder_stack_static_site')},
];

export const AUTONOMY_OPTIONS = [
  {value: 'manual', label: t('project_builder_autonomy_manual'), hint: t('project_builder_autonomy_manual_hint')},
  {value: 'balanced', label: t('project_builder_autonomy_balanced'), hint: t('project_builder_autonomy_balanced_hint')},
  {value: 'autopilot', label: t('project_builder_autonomy_auto'), hint: t('project_builder_autonomy_auto_hint')},
];`,
`// Labels are evaluated on access so the current language is applied at render time, not at import time.
export const STACK_OPTIONS = [
  {value: 'auto', get label() { return t('project_builder_stack_auto'); }},
  {value: 'python', label: 'Python (pytest)'},
  {value: 'node', label: 'Node.js (node:test)'},
  {value: 'web', get label() { return t('project_builder_stack_static_site'); }},
];

export const AUTONOMY_OPTIONS = [
  {value: 'manual', get label() { return t('project_builder_autonomy_manual'); }, get hint() { return t('project_builder_autonomy_manual_hint'); }},
  {value: 'balanced', get label() { return t('project_builder_autonomy_balanced'); }, get hint() { return t('project_builder_autonomy_balanced_hint'); }},
  {value: 'autopilot', get label() { return t('project_builder_autonomy_auto'); }, get hint() { return t('project_builder_autonomy_auto_hint'); }},
];`]]);

edit("src/workflow_stages.js", [[
`export const DEFAULT_STAGE_CATALOG = [
  { id: 'analysis', name: t('stage_name_analysis'), builtin: true, report_only: true },
  { id: 'backend', name: t('stage_name_backend'), builtin: true, report_only: false },
  { id: 'n8n', name: 'n8n', builtin: true, report_only: false },
  { id: 'frontend', name: t('stage_name_frontend'), builtin: true, report_only: false },
  { id: 'qa', name: t('workflow_stages_quality_control'), builtin: true, report_only: true },
];`,
`// Names are getters so the current language is resolved when the catalog is read, not at import time.
export const DEFAULT_STAGE_CATALOG = [
  { id: 'analysis', get name() { return t('stage_name_analysis'); }, builtin: true, report_only: true },
  { id: 'backend', get name() { return t('stage_name_backend'); }, builtin: true, report_only: false },
  { id: 'n8n', name: 'n8n', builtin: true, report_only: false },
  { id: 'frontend', get name() { return t('stage_name_frontend'); }, builtin: true, report_only: false },
  { id: 'qa', get name() { return t('workflow_stages_quality_control'); }, builtin: true, report_only: true },
];`]]);

edit("src/releases.js", [[
`export const RELEASE_STATUS = {
  draft: {label: t('release_status_draft'), tone: 'gray'},
  preparing: {label: t('release_status_preparing'), tone: 'blue', busy: true},
  testing: {label: t('dashboard_status_testing'), tone: 'blue', busy: true},
  waiting_approval: {label: t('release_status_pending_approval'), tone: 'amber'},
  approved: {label: t('dashboard_status_done'), tone: 'blue', busy: true},
  merging: {label: t('release_status_merging_sandbox'), tone: 'blue', busy: true},
  released: {label: t('release_status_released'), tone: 'green'},
  failed: {label: t('failed_count'), tone: 'red'},
  cancelled: {label: t('release_status_cancelled'), tone: 'gray'},
};`,
`// Labels are getters so the active language is resolved at render time, not at import time.
export const RELEASE_STATUS = {
  draft: {get label() { return t('release_status_draft'); }, tone: 'gray'},
  preparing: {get label() { return t('release_status_preparing'); }, tone: 'blue', busy: true},
  testing: {get label() { return t('dashboard_status_testing'); }, tone: 'blue', busy: true},
  waiting_approval: {get label() { return t('release_status_pending_approval'); }, tone: 'amber'},
  approved: {get label() { return t('dashboard_status_done'); }, tone: 'blue', busy: true},
  merging: {get label() { return t('release_status_merging_sandbox'); }, tone: 'blue', busy: true},
  released: {get label() { return t('release_status_released'); }, tone: 'green'},
  failed: {get label() { return t('failed_count'); }, tone: 'red'},
  cancelled: {get label() { return t('release_status_cancelled'); }, tone: 'gray'},
};`]]);

edit("src/releases.js", [[
`export const releaseStatusLabel = status => (RELEASE_STATUS[status] || {label: status || t('unknown')}).label;`,
`export const releaseStatusLabel = status => RELEASE_STATUS[status] ? RELEASE_STATUS[status].label : (status || t('unknown'));`]]);

edit("src/sdlc_automation.js", [[
`export const RISK_LABELS = {low: t('risk_low'), medium: t('risk_medium'), high: t('risk_high')};`,
`// Getter-based so the active language is resolved on access, not at import time.
export const RISK_LABELS = {get low() { return t('risk_low'); }, get medium() { return t('risk_medium'); }, get high() { return t('risk_high'); }};`]]);

edit("src/sdlc_automation.js", [[
`export const EVENT_LABELS = {
  created: {label: t('sdlc_event_created'), tone: 'gray'},
  stage_started: {label: t('sdlc_event_stage_started'), tone: 'blue'},
  stage_completed: {label: t('sdlc_event_stage_finished'), tone: 'green'},
  stage_review_requested: {label: t('sdlc_event_awaiting_reviewer'), tone: 'amber'},
  stage_review_approve: {label: t('sdlc_event_reviewer_approved'), tone: 'green'},
  stage_review_revise: {label: t('sdlc_event_reviewer_requested_changes'), tone: 'violet'},
  stage_failed: {label: t('sdlc_event_stage_failed'), tone: 'red'},
  auto_retry: {label: t('sdlc_event_auto_retry'), tone: 'amber'},
  escalated: {label: t('sdlc_event_escalated'), tone: 'orange'},
  human_response: {label: t('sdlc_event_human_comment'), tone: 'violet'},
  all_stages_completed: {label: t('sdlc_event_all_stages_finished'), tone: 'green'},
  auto_approved: {label: t('sdlc_event_auto_approved'), tone: 'jade'},
  approved: {label: t('sdlc_event_human_approved'), tone: 'violet'},
  merged: {label: t('sdlc_event_merged'), tone: 'green'},
};`,
`// Labels are getters so the active language is resolved at render time, not at import time.
export const EVENT_LABELS = {
  created: {get label() { return t('sdlc_event_created'); }, tone: 'gray'},
  stage_started: {get label() { return t('sdlc_event_stage_started'); }, tone: 'blue'},
  stage_completed: {get label() { return t('sdlc_event_stage_finished'); }, tone: 'green'},
  stage_review_requested: {get label() { return t('sdlc_event_awaiting_reviewer'); }, tone: 'amber'},
  stage_review_approve: {get label() { return t('sdlc_event_reviewer_approved'); }, tone: 'green'},
  stage_review_revise: {get label() { return t('sdlc_event_reviewer_requested_changes'); }, tone: 'violet'},
  stage_failed: {get label() { return t('sdlc_event_stage_failed'); }, tone: 'red'},
  auto_retry: {get label() { return t('sdlc_event_auto_retry'); }, tone: 'amber'},
  escalated: {get label() { return t('sdlc_event_escalated'); }, tone: 'orange'},
  human_response: {get label() { return t('sdlc_event_human_comment'); }, tone: 'violet'},
  all_stages_completed: {get label() { return t('sdlc_event_all_stages_finished'); }, tone: 'green'},
  auto_approved: {get label() { return t('sdlc_event_auto_approved'); }, tone: 'jade'},
  approved: {get label() { return t('sdlc_event_human_approved'); }, tone: 'violet'},
  merged: {get label() { return t('sdlc_event_merged'); }, tone: 'green'},
};`]]);