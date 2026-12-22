import fs from "node:fs";
function edit(file, pairs) {
  let src = fs.readFileSync(file, "utf8");
  for (const [old, next, expected = 1] of pairs) {
    const count = src.split(old).length - 1;
    if (count !== expected) throw new Error(file + ": expected " + expected + " found " + count + " for " + JSON.stringify(old.slice(0, 90)));
    src = src.split(old).join(next);
  }
  fs.writeFileSync(file, src, "utf8");
}
const L = "\n";
const R = "\r\n";
edit("src/team_admin.jsx", [
  ["  { id: 'member', label: t('team_role_regular_user'), description: t('team_role_regular_user_hint'), Icon: UserRound },", "  { id: 'member', get label() { return t('team_role_regular_user'); }, get description() { return t('team_role_regular_user_hint'); }, Icon: UserRound },"],
  ["  { id: 'admin', label: t('team_role_team_admin'), description: t('team_role_team_admin_hint'), Icon: Users },", "  { id: 'admin', get label() { return t('team_role_team_admin'); }, get description() { return t('team_role_team_admin_hint'); }, Icon: Users },"],
  ["  { id: 'super', label: t('team_role_super_admin'), description: t('team_role_super_admin_hint'), Icon: ShieldCheck },", "  { id: 'super', get label() { return t('team_role_super_admin'); }, get description() { return t('team_role_super_admin_hint'); }, Icon: ShieldCheck },"],
  ["  member: t('team_no_access_not_member')," + L + "  admin: t('team_no_access_not_team_admin')," + L + "  super: t('team_no_access_not_super_admin'),", "  get member() { return t('team_no_access_not_member'); }," + L + "  get admin() { return t('team_no_access_not_team_admin'); }," + L + "  get super() { return t('team_no_access_not_super_admin'); },"],
]);
edit("src/workflow_flow.jsx", [
  ["  'analysis-review': { human: t('workflow_flow_analysis_human_review'), conditional: t('workflow_flow_analysis_conditional_approval'), automatic: t('workflow_flow_auto_continue_analysis') },", "  'analysis-review': { get human() { return t('workflow_flow_analysis_human_review'); }, get conditional() { return t('workflow_flow_analysis_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_continue_analysis'); } },"],
  ["  'final-review': { human: t('workflow_flow_final_human_approval'), conditional: t('workflow_flow_final_conditional_approval'), automatic: t('workflow_flow_auto_finish') },", "  'final-review': { get human() { return t('workflow_flow_final_human_approval'); }, get conditional() { return t('workflow_flow_final_conditional_approval'); }, get automatic() { return t('workflow_flow_auto_finish'); } },"],
]);
edit("src/ai_configuration.jsx", [
  ["  const providerLabels = {" + R + "    'ollama': { en: 'Ollama (Local)', fa: t('ai_config_provider_ollama') }," + R + "    'codex': { en: 'Codex CLI', fa: t('ai_config_provider_codex') }," + R + "    'claude': { en: 'Claude CLI', fa: t('ai_config_provider_claude') }" + R + "  };" + R + "  " + R + "  const getProviderLabel = (providerId) => {" + R + "    return providerLabels[providerId]?.[language] || providerId;" + R + "  };", "  const providerLabels = {" + R + "    'ollama': t('ai_config_provider_ollama', language)," + R + "    'codex': t('ai_config_provider_codex', language)," + R + "    'claude': t('ai_config_provider_claude', language)" + R + "  };" + R + "  " + R + "  const getProviderLabel = (providerId) => {" + R + "    return providerLabels[providerId] || providerId;" + R + "  };"],
]);
edit("src/api_client.js", [
  ["const API_BASE = '/api/execution';", "import { t } from './i18n.ts';\n\nconst API_BASE = '/api/execution';"],
  ["detail: 'Unknown error'", "detail: t('api_unknown_error')"],
]);
edit("src/main.test.js", [
  ["  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {" + R + "    assert.ok(modal.includes(`label: t('${key}')`), `missing login role ${key}`);" + R + "  }", "  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {" + R + "    assert.ok(modal.includes(`get label() { return t('${key}'); }`), `missing login role ${key}`);" + R + "  }"],
]);
console.log("batch 7c ok");