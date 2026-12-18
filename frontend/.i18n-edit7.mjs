import fs from "node:fs";
const R = "\r\n";
function edit(file, pairs) {
  let src = fs.readFileSync(file, "utf8");
  for (const [old, next, expected = 1] of pairs) {
    const count = src.split(old).length - 1;
    if (count !== expected) throw new Error(file + ": expected " + expected + " found " + count + " for " + JSON.stringify(old.slice(0, 90)));
    src = src.split(old).join(next);
  }
  fs.writeFileSync(file, src, "utf8");
}

// i18n: api unknown error key
edit("src/i18n.ts", [
  ['  "workflow_stages_invalid_catalog": "Invalid stage catalog",' + R + "};", '  "workflow_stages_invalid_catalog": "Invalid stage catalog",' + R + '  "api_unknown_error": "Unknown error",' + R + "};"],
  ['  "workflow_stages_invalid_catalog": "فهرست مراحل نامعتبر است",' + R + "};", '  "workflow_stages_invalid_catalog": "فهرست مراحل نامعتبر است",' + R + '  "api_unknown_error": "خطای ناشناخته",' + R + "};"],
]);

// dashboard.jsx
edit("src/dashboard.jsx", [
  ["import { t } from './i18n';", "import { t, formatNumber } from './i18n';"],
  ["export const stages=[" + R + "  {id:'analyst',label:t('dashboard_stage_analyst'),hint:t('dashboard_stage_analyst_hint')}," + R + "  {id:'developer',label:t('dashboard_stage_developer'),hint:t('dashboard_stage_developer_hint')}," + R + "  {id:'tester',label:t('dashboard_stage_tester'),hint:t('dashboard_stage_tester_hint')}," + R + "  {id:'product_owner',label:t('dashboard_stage_product_owner'),hint:t('dashboard_stage_product_owner_hint')}," + R + "];" + R + R, ""],
  ["export default function DashboardOverview({tasks,assignments,onMove,loading,error,onRefresh}){" + R, "export default function DashboardOverview({tasks,assignments,onMove,loading,error,onRefresh}){" + R + "  const stages=[" + R + "    {id:'analyst',label:t('dashboard_stage_analyst'),hint:t('dashboard_stage_analyst_hint')}," + R + "    {id:'developer',label:t('dashboard_stage_developer'),hint:t('dashboard_stage_developer_hint')}," + R + "    {id:'tester',label:t('dashboard_stage_tester'),hint:t('dashboard_stage_tester_hint')}," + R + "    {id:'product_owner',label:t('dashboard_stage_product_owner'),hint:t('dashboard_stage_product_owner_hint')}," + R + "  ];" + R],
  ["tasks.length.toLocaleString('fa-IR')", "formatNumber(tasks.length)"],
  ["tasks.filter(task=>['queued','running','testing'].includes(task.status)).length.toLocaleString('fa-IR')", "formatNumber(tasks.filter(task=>['queued','running','testing'].includes(task.status)).length)"],
  ["stages.length.toLocaleString('fa-IR')", "formatNumber(stages.length)"],
  ["counts[index].toLocaleString('fa-IR')", "formatNumber(counts[index])", 3],
]);

// team_admin.jsx: lazy getters so translation follows the active language
edit("src/team_admin.jsx", [
  ["  { id: 'member', label: t('team_role_regular_user'), description: t('team_role_regular_user_hint'), Icon: UserRound },", "  { id: 'member', get label() { return t('team_role_regular_user'); }, get description() { return t('team_role_regular_user_hint'); }, Icon: UserRound },"],
  ["  { id: 'admin', label: t('team_role_team_admin'), description: t('team_role_team_admin_hint'), Icon: Users },", "  { id: 'admin', get label() { return t('team_role_team_admin'); }, get description() { return t('team_role_team_admin_hint'); }, Icon: Users },"],
  ["  { id: 'super', label: t('team_role_super_admin'), description: t('team_role_super_admin_hint'), Icon: ShieldCheck },", "  { id: 'super', get label() { return t('team_role_super_admin'); }, get description() { return t('team_role_super_admin_hint'); }, Icon: ShieldCheck },"],
  ["  member: t('team_no_access_not_member')," + R + "  admin: t('team_no_access_not_team_admin')," + R + "  super: t('team_no_access_not_super_admin'),", "  get member() { return t('team_no_access_not_member'); }," + R + "  get admin() { return t('team_no_access_not_team_admin'); }," + R + "  get super() { return t('team_no_access_not_super_admin'); },"],
]);

// workflow_flow.jsx: lazy getters
edit("src/workflow_flow.jsx", [
  ["  'analysis-review': { human: t('workflow_flow_analysis_human_review'), conditional: t('workflow_flow_analysis_conditional_approval'), automatic: t('workflow_flow_auto_continue_analysis') },", "  'analysis-review': { get human() { return t('workflow_flow_analysis_human_review'); }, get conditional() { return t('workflow_flow_analysis_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_continue_analysis'); } },"],
  ["  'final-review': { human: t('workflow_flow_final_human_approval'), conditional: t('workflow_flow_final_conditional_approval'), automatic: t('workflow_flow_auto_finish') },", "  'final-review': { get human() { return t('workflow_flow_final_human_approval'); }, get conditional() { return t('workflow_flow_final_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_finish'); } },"],
]);

// ai_configuration.jsx: both labels come from the catalog
edit("src/ai_configuration.jsx", [
  ["  const providerLabels = {" + R + "    'ollama': { en: 'Ollama (Local)', fa: t('ai_config_provider_ollama') }," + R + "    'codex': { en: 'Codex CLI', fa: t('ai_config_provider_codex') }," + R + "    'claude': { en: 'Claude CLI', fa: t('ai_config_provider_claude') }" + R + "  };" + R + "  " + R + "  const getProviderLabel = (providerId) => {" + R + "    return providerLabels[providerId]?.[language] || providerId;" + R + "  };", "  const providerLabels = {" + R + "    'ollama': t('ai_config_provider_ollama', language)," + R + "    'codex': t('ai_config_provider_codex', language)," + R + "    'claude': t('ai_config_provider_claude', language)" + R + "  };" + R + "  " + R + "  const getProviderLabel = (providerId) => {" + R + "    return providerLabels[providerId] || providerId;" + R + "  };"],
]);

// api_client.js
edit("src/api_client.js", [
  ["const API_BASE = '/api/execution';", "import { t } from './i18n.ts';\n\nconst API_BASE = '/api/execution';"],
  ["detail: 'Unknown error'", "detail: t('api_unknown_error')"],
]);

// main.test.js: login role assertions follow the lazy getter
edit("src/main.test.js", [
  ["  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {" + R + "    assert.ok(modal.includes(`label: t('${key}')`), `missing login role ${key}`);" + R + "  }", "  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {" + R + "    assert.ok(modal.includes(`get label() { return t('${key}'); }`), `missing login role ${key}`);" + R + "  }"],
]);
console.log("batch 7 ok");