import { t, tf } from './i18n.ts';
// Pure helpers of the SDLC automation UI (no React, so `node --test` can cover them).

// Getter-based so the active language is resolved on access, not at import time.
export const RISK_LABELS = {get low() { return t('risk_low'); }, get medium() { return t('risk_medium'); }, get high() { return t('risk_high'); }};
export const riskTone = level => ({low: 'green', medium: 'amber', high: 'red'})[level] || 'gray';

// Stage label mapping - use with i18n: stageLabel(stage, t)
export const STAGE_KEY_MAP = {
  analysis: 'stage_name_analysis',
  backend: 'stage_name_backend',
  backend_review: 'stage_name_backend_review',
  frontend_review: 'stage_name_frontend_review',
  n8n: 'stage_name_n8n',
  frontend: 'stage_name_frontend',
  qa: 'stage_name_qa',
};
export function stageLabel(stage, t, catalog = []) {
  const definition = catalog.find(row => row.id === stage);
  if (definition?.projectName) return definition.projectName;
  if (definition?.builtin === false) return definition.name;
  return Object.hasOwn(STAGE_KEY_MAP, stage) && t ? t(STAGE_KEY_MAP[stage]) : definition?.name || stage;
}

// Timeline messages are recorded by the server in English; render the known kinds in the active language.
const RESPONSE_REASONS = {agent_unavailable: 'sdlc_reason_agent_unavailable'};
const RESPONSE_CONFIRMATIONS = {resume: 'sdlc_response_resume', stop: 'sdlc_response_stop'};
export function eventMessage(event, t, catalog = []) {
  const message = event?.message || '';
  if (event?.kind === 'created') {
    return tf('sdlc_event_message_created', message.replace(/^Task created:\s*/i, ''));
  }
  if (event?.kind === 'stage_started') {
    const fromMessage = message.replace(/^Started\s+/i, '');
    return tf('sdlc_event_message_stage_started', stageLabel(event.stage || fromMessage, t, catalog));
  }
  if (event?.kind === 'awaiting_handoff') {
    return tf('sdlc_event_message_awaiting_handoff', stageLabel(event.stage, t, catalog));
  }
  if (event?.kind === 'handoff') {
    const match = /^(.*?)\s*(?:\u2192|->)\s*(.*)$/.exec(message);
    return match
      ? tf('sdlc_event_message_handoff', stageLabel(match[1].trim(), t, catalog), stageLabel(match[2].trim(), t, catalog))
      : message;
  }
  if (event?.kind === 'human_response') {
    const index = message.indexOf(':');
    const reason = (index >= 0 ? message.slice(0, index) : message).trim();
    const response = index >= 0 ? message.slice(index + 1).trim() : '';
    const reasonLabel = RESPONSE_REASONS[reason] ? t(RESPONSE_REASONS[reason]) : reason;
    const responseLabel = RESPONSE_CONFIRMATIONS[response] ? t(RESPONSE_CONFIRMATIONS[response]) : response;
    return tf('sdlc_event_message_human_response', reasonLabel, responseLabel);
  }
  if (event?.kind === 'escalated') {
    return tf('sdlc_event_message_escalated', stageLabel(event.stage, t, catalog));
  }
  return message;
}

// Labels are getters so the active language is resolved at render time, not at import time.
export const EVENT_LABELS = {
  awaiting_handoff: {get label() { return t('awaiting_handoff'); }, tone: 'amber'},
  handoff: {get label() { return t('handoff_done'); }, tone: 'blue'},
  created: {get label() { return t('sdlc_event_created'); }, tone: 'gray'},
  stage_started: {get label() { return t('sdlc_event_stage_started'); }, tone: 'blue'},
  stage_completed: {get label() { return t('sdlc_event_stage_finished'); }, tone: 'green'},
  stage_review_requested: {get label() { return t('sdlc_event_awaiting_reviewer'); }, tone: 'amber'},
  stage_review_approve: {get label() { return t('sdlc_event_reviewer_approved'); }, tone: 'green'},
  stage_review_revise: {get label() { return t('sdlc_event_reviewer_requested_changes'); }, tone: 'violet'},
  stage_failed: {get label() { return t('sdlc_event_stage_failed'); }, tone: 'red'},
  part_pushed: {get label() { return t('sdlc_event_part_pushed'); }, tone: 'green'},
  auto_retry: {get label() { return t('sdlc_event_auto_retry'); }, tone: 'amber'},
  escalated: {get label() { return t('sdlc_event_escalated'); }, tone: 'orange'},
  human_response: {get label() { return t('sdlc_event_human_comment'); }, tone: 'violet'},
  all_stages_completed: {get label() { return t('sdlc_event_all_stages_finished'); }, tone: 'green'},
  auto_approved: {get label() { return t('sdlc_event_auto_approved'); }, tone: 'jade'},
  approved: {get label() { return t('sdlc_event_human_approved'); }, tone: 'violet'},
  merged: {get label() { return t('sdlc_event_merged'); }, tone: 'green'},
};

// Statuses in which a human may write "this has a problem" and send the task back to the analyst: never while a
// stage is running, and never once the work is merged into develop (the server enforces the same rules).
export const SEND_BACK_STATUSES = ['human_review', 'analysis_approved', 'human_qa', 'pending_approval', 'done', 'failed'];

export function canSendBack(task) {
  if (!task || task.stage_review || !SEND_BACK_STATUSES.includes(task.sdlc_status)) return false;
  if (task.parts?.length && task.part_index >= task.parts.length) return false;
  return !Object.values(task.repos || {}).some(repo => repo.integration?.merged_into_develop);
}

export function formatDuration(seconds, t) {
  if (seconds == null || Number.isNaN(seconds)) return '—';
  const total = Math.round(seconds);
  
  // If no translation function, fallback to Persian (backward compatibility)
  if (!t) {
    if (total < 60) return tf('sdlc_duration_seconds', total);
    if (total < 3600) return tf('sdlc_duration_minutes', Math.floor(total / 60), total % 60 ? tf('sdlc_duration_and_seconds', total % 60) : '');
    const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60);
    return tf('sdlc_duration_hours', hours, minutes ? tf('sdlc_duration_and_minutes', minutes) : '');
  }
  
  // With translation
  if (total < 60) return `${total} ${t('seconds')}`;
  if (total < 3600) {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return secs ? `${mins} ${t('minutes')} ${t('and')} ${secs} ${t('seconds')}` : `${mins} ${t('minutes')}`;
  }
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return minutes ? `${hours} ${t('hours')} ${t('and')} ${minutes} ${t('minutes')}` : `${hours} ${t('hours')}`;
}

export const formatPercent = ratio => (ratio == null ? '—' : tf('sdlc_duration_percent', Math.round(ratio * 100)));

// Settings a project gets when the server did not send them (older project files).
export const AUTONOMY_DEFAULTS = {
  auto_analysis_approval: false, auto_final_approval: false, auto_approval_max_risk: 'low',
  auto_retry_failed_stages: 0, auto_release: false, auto_release_min_tasks: 2,
};

export const withAutonomyDefaults = workflow => ({...AUTONOMY_DEFAULTS, ...(workflow || {})});

const APPROVAL_FIELDS = {
  analysis: ['require_analysis_approval', 'auto_analysis_approval'],
  final: ['require_final_human_approval', 'auto_final_approval'],
};

// Match the server's gate precedence, including older workflows with inactive auto flags.
export function approvalMode(workflow, stage) {
  const [required, automatic] = APPROVAL_FIELDS[stage];
  if (!workflow?.[required]) return 'automatic';
  return workflow[automatic] ? 'conditional' : 'human';
}

export function approvalModePatch(stage, mode) {
  const [required, automatic] = APPROVAL_FIELDS[stage];
  return {[required]: mode !== 'automatic', [automatic]: mode === 'conditional'};
}

// A short human summary of how automatic a workflow is (shown in the project review step).
export function autonomySummary(workflow) {
  const flow = withAutonomyDefaults(workflow);
  const parts = [];
  if (flow.auto_analysis_approval) parts.push(t('stage_name_analysis'));
  if (flow.auto_final_approval) parts.push(tf('sdlc_autonomy_final_approval', RISK_LABELS[flow.auto_approval_max_risk] || flow.auto_approval_max_risk));
  if (flow.auto_retry_failed_stages > 0) parts.push(tf('sdlc_autonomy_retries', flow.auto_retry_failed_stages));
  if (flow.auto_release) parts.push(tf('sdlc_autonomy_release_tasks', flow.auto_release_min_tasks));
  return parts.length ? parts.join(t('agent_suggest_separator')) : t('sdlc_autonomy_none');
}
