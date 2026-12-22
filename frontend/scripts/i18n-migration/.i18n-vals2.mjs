import fs from 'node:fs';
const t = fs.readFileSync('src/i18n.ts', 'utf8');
for (const k of ['team_area_system','team_area_team','workspace_label','main_branch_info_only','main_test_failure_output','main_uncommitted_ack','main_agent_reply_stopped','main_agent_responding','main_copy_message_named','main_copy_reply_named','main_local_named','team_role_team_admin','team_role_regular_user','team_edit_admin_named']) {
  const m = t.match(new RegExp(`"${k}": "([^"]*)"`, 'g'));
  console.log(k, '=>', m ? m.join(' | ') : 'NOT FOUND');
}