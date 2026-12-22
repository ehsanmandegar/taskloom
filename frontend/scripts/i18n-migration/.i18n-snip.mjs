import fs from 'node:fs';
const targets = {
  'src/main.jsx': ['main_start_task_failed','main_project_path_hint','base_branch','main_diff_before','main_diff_after','main_delete_profile','delete','main_chat_with','main_local_named','main_auto_commit_message','main_commit_retry_in_progress','main_commit_retry_failed','main_retry_with_git_add','main_agent_responding','upcoming_tasks','main_todo_run_time','main_stop','main_stop_task','main_agent_reply_stopped','main_copy_message_named','main_copy_reply_named','main_uncommitted_ack','main_active_branch_label','main_create_or_switch','main_branch_info_only','main_test_setup','main_view_details','main_latest_test_output','team_global_admin_panel','team_team_admin_panel','team_logout','main_delete_note'],
  'src/team_admin.jsx': ['team_global_admin_panel','team_team_admin_panel','team_role_regular_user','team_role_team_admin','team_role_super_admin','team_no_access','dialog_cancel_button','team_create_team','team_admin_username','team_admin_password','team_team_created','team_users','team_edit_admin','team_admin_display_name','team_new_password_optional','team_admin_account_status','LOGIN_ROLES'],
  'src/sdlc_dashboard.jsx': ['previous','next','sdlc_refer_to_analysis'],
};
for (const [file, keys] of Object.entries(targets)) {
  const code = fs.readFileSync(file, 'utf8');
  console.log(`\n########## ${file}`);
  for (const key of keys) {
    const patterns = key === 'LOGIN_ROLES' ? [key] : [`t('${key}'`, `t("${key}"`, `tf('${key}'`, `tf("${key}"`];
    let found = false;
    for (const p of patterns) {
      let idx = code.indexOf(p);
      if (idx !== -1) {
        found = true;
        console.log(`\n[${key}] ...${code.slice(Math.max(0, idx - 90), idx + 130).replace(/\s+/g, ' ')}...`);
        break;
      }
    }
    if (!found) console.log(`\n[${key}] NOT FOUND`);
  }
}