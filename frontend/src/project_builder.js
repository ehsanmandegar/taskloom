import { t, tf, formatNumber } from './i18n.ts';
// Pure helpers of the project builder form (no React, so `node --test` can cover them).

export const MIN_IDEA = 10;
export const MAX_IDEA = 4000;

// Labels are evaluated on access so the current language is applied at render time, not at import time.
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
];

export const EMPTY_FORM = {idea: '', name: '', stack: 'auto', autonomy: 'balanced', useAi: true, baseDir: ''};

/** '' when the description is acceptable, else the message to show. */
export function ideaProblem(idea) {
  const length = (idea || '').trim().length;
  if (length < MIN_IDEA) return tf('project_builder_idea_too_short', MIN_IDEA);
  if (length > MAX_IDEA) return tf('project_builder_idea_too_long', MAX_IDEA);
  return '';
}

/** Request body of POST /api/sdlc/project-builder. Empty optional fields are left out. */
export function buildRequestBody(form, preview) {
  const body = {idea: form.idea.trim(), stack: form.stack, autonomy: form.autonomy, use_ai: !!form.useAi, preview: !!preview};
  if (form.name.trim()) body.name = form.name.trim();
  if (form.baseDir.trim()) body.base_dir = form.baseDir.trim();
  return body;
}

/** One line per stage of a preview: "backend — 7 فایل". */
export function stageSummary(stage) {
  return tf('project_builder_stack_files_named', stage.stage, formatNumber(stage.files.length));
}
