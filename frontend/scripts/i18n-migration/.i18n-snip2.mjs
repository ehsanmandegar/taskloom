import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
const keys = ['main_copy_reply_named','main_uncommitted_ack','main_active_branch_label','main_create_or_switch','main_branch_info_only','main_test_setup','main_view_details','main_latest_test_output','team_global_admin_panel','team_team_admin_panel','superAdmin?','panelTabs','sdlcMenu'];
for (const key of keys) {
  const p = `t('${key}'`;
  let idx = code.indexOf(p);
  if (idx === -1) idx = code.indexOf(key);
  console.log(`\n[${key}] ${idx === -1 ? 'NOT FOUND' : '...' + code.slice(Math.max(0, idx - 100), idx + 150).replace(/\s+/g, ' ') + '...'}`);
}