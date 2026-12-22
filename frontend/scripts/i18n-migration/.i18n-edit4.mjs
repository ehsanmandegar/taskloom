import fs from "node:fs";
const file = "src/create_task.js";
let src = fs.readFileSync(file, "utf8");
const pairs = [
  ["import { storedAdminHeaders } from './releases.js';", "import { storedAdminHeaders } from './releases.js';\nimport { t } from './i18n';"],
  ["item.loc.slice(1).join(' / ') : 'input'", "item.loc.slice(1).join(' / ') : t('main_input_field')"],
  ["item?.msg || 'invalid value'", "item?.msg || t('main_invalid_value')"],
  ["read(response, 'Could not load projects.')", "read(response, t('create_task_err_load_projects'))"],
  ["read(response, 'Could not load runner and model combinations.')", "read(response, t('create_task_err_load_combos'))"],
  ["'Could not read the Jira connection.'", "t('create_task_err_jira_connection_read')"],
  ["'Jira connection failed.'", "t('create_task_err_jira_connection_failed')"],
  ["'Could not load Jira projects.'", "t('create_task_err_load_jira_projects')"],
  ["'Could not search Jira issues.'", "t('create_task_err_search_jira_issues')"],
  ["'Could not load the project documentation sources.'", "t('create_task_err_load_sources')"],
  ["'Could not start the discovery session.'", "t('create_task_err_start_session')"],
  ["'Could not load the discovery session.'", "t('create_task_err_load_session')"],
  ["'Could not select the Jira issue.'", "t('create_task_err_select_jira_issue')"],
  ["'Could not continue without an existing Jira issue.'", "t('create_task_err_continue_jira')"],
  ["'Could not attach the runner to this session.'", "t('create_task_err_attach_runner')"],
  ["'The analyst could not open the conversation.'", "t('create_task_err_analyst_open')"],
  ["'The analyst did not answer.'", "t('create_task_err_analyst_no_answer')"],
  ["'Could not generate the final task.'", "t('create_task_err_generate_task')"],
  ["'Could not save the task text.'", "t('create_task_err_save_task')"],
  ["'Could not create the Jira issue and pipeline task.'", "t('create_task_err_create_issue')"],
];
for (const [old, next] of pairs) {
  const count = src.split(old).length - 1;
  if (count !== 1) throw new Error("count " + count + " for " + old);
  src = src.replace(old, next);
}
fs.writeFileSync(file, src, "utf8");
console.log("create_task.js ok");