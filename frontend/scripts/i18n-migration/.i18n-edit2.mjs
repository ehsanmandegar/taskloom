import fs from "node:fs";
function rep(file, old, next, expected = 1) {
  let src = fs.readFileSync(file, "utf8");
  const count = src.split(old).length - 1;
  if (count !== expected) throw new Error(`${file}: expected ${expected} occurrence(s), found ${count} of ${JSON.stringify(old.slice(0, 80))}`);
  src = src.split(old).join(next);
  fs.writeFileSync(file, src, "utf8");
}
const R = "\r\n";

// ui.jsx
rep("src/ui.jsx", "import { t } from './i18n';", "import { t, getDirection } from './i18n';");
rep("src/ui.jsx", '<AlertDialog.Content maxWidth="440px" dir="rtl"', '<AlertDialog.Content maxWidth="440px" dir={getDirection()}');

// dashboard.jsx
rep("src/dashboard.jsx", '<span className="dashboard-kicker">TASKLOOM / OVERVIEW</span>', "<span className=\"dashboard-kicker\">{t('dashboard_kicker')}</span>");

// runtime_selector.jsx
rep("src/runtime_selector.jsx", "        AI Runtime / Provider" + R, "        {t('runtime_selector_title')}" + R);

// workflow_stages.jsx
rep("src/workflow_stages.jsx", "throw Error('Invalid stage catalog');", "throw Error(t('workflow_stages_invalid_catalog'));");

// project_conversation.jsx
rep("src/project_conversation.jsx", "throw new Error('Failed to load conversation');", "throw new Error(t('conversation_load_failed'));");
rep("src/project_conversation.jsx", "throw new Error('Failed to send message');", "throw new Error(t('conversation_send_failed'));");

// combo_management.jsx
rep("src/combo_management.jsx", "import { t } from './i18n';", "import { t, tf } from './i18n';");
rep("src/combo_management.jsx", "setError(`Failed to load projects: ${err.message}`);", "setError(tf('combo_load_projects_failed', err.message));");
rep("src/combo_management.jsx", "throw new Error('Failed to load combos');", "throw new Error(t('combo_load_failed'));");
rep("src/combo_management.jsx", "setError(`Failed to load combos: ${err.message}`);", "setError(tf('combo_load_failed_detail', err.message));");
rep("src/combo_management.jsx", "            Execution Combo Management" + R, "            {t('combo_management_title')}" + R);
rep("src/combo_management.jsx", "          Manage runtime and model combinations for your projects" + R, "          {t('combo_management_subtitle')}" + R);
rep("src/combo_management.jsx", "              Available Combinations" + R, "              {t('combo_available_combinations')}" + R);
rep("src/combo_management.jsx", "              <RefreshCw size={14} />" + R + "              Refresh" + R, "              <RefreshCw size={14} />" + R + "              {t('refresh')}" + R);
rep("src/combo_management.jsx", ">Total</div>", ">{t('combo_total')}</div>");
rep("src/combo_management.jsx", ">Available</div>", ">{t('combo_available')}</div>");
rep("src/combo_management.jsx", ">Needs Config</div>", ">{t('combo_needs_config')}</div>");
rep("src/combo_management.jsx", "                Loading combos..." + R, "                {t('combo_loading')}" + R);
rep("src/combo_management.jsx", "                No combos found" + R, "                {t('combo_none_found')}" + R);
rep("src/combo_management.jsx", "Missing: {combo.requires}", "{t('combo_missing')} {combo.requires}");
rep("src/combo_management.jsx", "            Apply to Project" + R, "            {t('combo_apply_to_project')}" + R);
rep("src/combo_management.jsx", "alert(`✅ Applied ${result.combo.label} to ${selectedProject.name || selectedProject.id}`);", "alert(tf('combo_applied_alert', result.combo.label, selectedProject.name || selectedProject.id));");
rep("src/combo_management.jsx", "                Select a project to apply a combo" + R, "                {t('combo_select_project_hint')}" + R);

// combo_selector.jsx
rep("src/combo_selector.jsx", "import { t } from './i18n';", "import { t, tf } from './i18n';");
rep("src/combo_selector.jsx", "setError(`Failed to load combos: ${err.message}`);", "setError(tf('combo_load_failed_detail', err.message));");
rep("src/combo_selector.jsx", "throw new Error(errorData.detail || 'Failed to apply combo');", "throw new Error(errorData.detail || t('combo_apply_failed'));");
rep("src/combo_selector.jsx", "setError(`Failed to apply: ${err.message}`);", "setError(tf('combo_apply_failed_detail', err.message));");
rep("src/combo_selector.jsx", "      codex_profile: 'Profile',", "      codex_profile: t('combo_source_profile'),");
rep("src/combo_selector.jsx", "      opencode_models: 'Provider',", "      opencode_models: t('provider'),");
rep("src/combo_selector.jsx", "      hermes_ollama: 'Local',", "      hermes_ollama: t('combo_source_local'),");
rep("src/combo_selector.jsx", "      native_ollama: 'Local',", "      native_ollama: t('combo_source_local'),");
rep("src/combo_selector.jsx", "          Runtime + Model Selection" + R, "          {t('combo_selection_title')}" + R);
rep("src/combo_selector.jsx", "          <RefreshCw size={12} />" + R + "          Refresh" + R, "          <RefreshCw size={12} />" + R + "          {t('refresh')}" + R);
rep("src/combo_selector.jsx", "Missing: {combo.requires}", "{t('combo_missing')} {combo.requires}");

// model_settings.jsx
rep("src/model_settings.jsx", "import { t } from './i18n';", "import { t, tf, getDirection } from './i18n';");
rep("src/model_settings.jsx", "export default function ModelSettings({ projectId, onClose }) {", "export default function ModelSettings({ projectId, onClose }) {\r\n    const direction = getDirection();");
rep("src/model_settings.jsx", '<div className="model-settings" dir="rtl">', '<div className="model-settings" dir={direction}>', 2);
rep("src/model_settings.jsx", "                    <h3>🚀 Quick Model Selection (Runtime + Model)</h3>", "                    <h3>{t('model_settings_quick_selection_title')}</h3>");
rep("src/model_settings.jsx", '                    <p className="section-description">' + R + "                        Choose who writes the code: select a runtime (codex, claude, opencode) " + R + "                        combined with a model (OpenAI, local Ollama, AvalAI gateway)." + R + "                    </p>", '                    <p className="section-description">' + R + "                        {t('model_settings_quick_selection_description')}" + R + "                    </p>");
rep("src/model_settings.jsx", "project={{ id: projectId, name: 'Current Project' }}", "project={{ id: projectId, name: t('model_settings_current_project') }}");
rep("src/model_settings.jsx", "setSuccess(`Applied combo: ${result.combo.label}`);", "setSuccess(tf('model_settings_applied_combo', result.combo.label));");
console.log("batch 1 ok");