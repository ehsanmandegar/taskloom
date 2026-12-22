import fs from 'node:fs';

const file = 'src/main.test.js';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);

function setLine(n, expectedPrefix, text, requirePersian = true) {
  const current = lines[n - 1];
  if (current === undefined) throw new Error(`line ${n} missing`);
  if (expectedPrefix && !current.includes(expectedPrefix)) {
    throw new Error(`line ${n} prefix mismatch: ${JSON.stringify(current.slice(0, 90))}`);
  }
  if (requirePersian && !/[\u0600-\u06FF]/.test(current)) throw new Error(`line ${n} not Persian: ${JSON.stringify(current.slice(0, 90))}`);
  lines[n - 1] = text;
}

setLine(32, 'apiError', "  assert.match(source, /apiError\\(d\\.detail,t\\('main_start_task_failed'\\)\\)/);");
setLine(44, 'assert.match(source,', "  assert.match(source, /t\\('main_project_path_hint'\\)/);");
setLine(56, 'assert.match(source,', "  assert.match(source, /\\{t\\('base_branch'\\)\\} <small>\\{t\\('main_branch_info_only'\\)\\}<\\/small>/);");
setLine(67, 'assert.match(source,', "  assert.match(source, /label=\\{t\\('main_diff_before'\\)\\}/);");
setLine(68, 'assert.match(source,', "  assert.match(source, /label=\\{t\\('main_diff_after'\\)\\}/);");
setLine(91, 'aria-label', "  assert.match(source, /aria-label=\\{t\\('main_delete_profile'\\)\\}/);");
setLine(92, 'Trash2', "  assert.match(source, /<Trash2 size=\\{16\\}\\/><span>\\{t\\('delete'\\)\\}<\\/span>/);");
setLine(114, 'assert.match(source,', "  assert.match(source, /\\{t\\('main_chat_with'\\)\\} \\{taskAgentLabel\\}/);");
setLine(141, 'window', "  assert.match(source, /window\\.location\\.host\\|\\|tf\\('main_local_named', selectedAgentLabel\\)/);");
setLine(157, 'assert.match(source,', "  assert.match(source, /\\{t\\('main_auto_commit_message'\\)\\}/);");
setLine(166, 'assert.match(source,', "  assert.match(source, /t\\('main_commit_retry_in_progress'\\)/);");
setLine(167, 'assert.match(source,', "  assert.match(source, /tf\\('main_commit_retry_failed', e\\.message\\)/);");
setLine(168, 'assert.match(source,', "  assert.match(source, /t\\('main_retry_with_git_add'\\)/);");
setLine(185, 'assert.match(source,', "  assert.match(source, /tf\\('main_agent_responding', taskAgentLabel\\)/);");
setLine(216, 'pendingTodoCount', "  assert.match(source, /\\{t\\('upcoming_tasks'\\)\\} \\{pendingTodoCount\\?`\\(\\$\\{pendingTodoCount\\}\\)`:''\\}/);");
setLine(226, 'assert.match(source,', "  assert.match(source, /t\\('main_todo_run_time'\\)/);");
setLine(248, 'assert.match(source,', "  assert.match(source, /> \\{t\\('main_stop'\\)\\}<\\/button>/);");
setLine(250, 'assert.match(source,', "  assert.match(source, /tf\\('main_agent_reply_stopped', taskAgentLabel\\)/);");
setLine(262, 'assert.match(source,', "  assert.match(source, /aria-label=\\{tf\\('main_copy_message_named', message\\.role==='user'\\?t\\('you'\\):taskAgentLabel\\)\\}/);");
setLine(264, 'aria-label', "  assert.match(source, /aria-label=\\{tf\\('main_copy_reply_named', taskAgentLabel\\)\\}/);");
setLine(289, 'assert.match(source,', "  assert.match(source, /t\\('main_uncommitted_ack'\\)/);");
setLine(356, 'assert.match(source,', "  assert.match(source, /t\\('main_active_branch_label'\\)/);");
setLine(357, 'assert.match(source,', "  assert.match(source, /t\\('main_create_or_switch'\\)/);");
setLine(358, 'assert.match(source,', "  assert.match(source, /t\\('main_uncommitted_checkout_hint'\\)/);");
setLine(366, 'test-setup', "  assert.match(source, /<details className=\"test-setup\"><summary>\\{t\\('main_test_setup'\\)\\}<\\/summary>/);");
setLine(391, 'summary', "  assert.match(source, /<summary>\\{t\\('main_view_details'\\)\\}<\\/summary>/);");
setLine(392, 'assert.match(source,', "  assert.match(source, /t\\('main_latest_test_output'\\)/);");
setLine(454, 'assert.match(source,', "  assert.match(source, /t\\('previous'\\)/);");
setLine(455, 'assert.match(source,', "  assert.match(source, /t\\('next'\\)/);");
setLine(485, 'assert.match(modal,', "  assert.match(modal, /t\\('team_global_admin_panel'\\)/);");
setLine(486, 'isSuperAdmin', "  assert.match(source, /const adminArea=superAdmin\\?t\\('team_area_system'\\):t\\('team_area_team'\\)/);");
setLine(487, 'for (const label of', "  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {");
setLine(488, "assert.ok(modal.includes", "    assert.ok(modal.includes(`label: t('${key}')`), `missing login role ${key}`);", false);
setLine(494, 'assert.match(modal,', "  assert.match(modal, /t\\('team_no_access_not_(member|team_admin|super_admin)'\\)/);");
setLine(496, 'onClick', "  assert.match(modal, /\\{!gate && <button[^>]*onClick=\\{onClose\\}>\\{t\\('dialog_cancel_button'\\)\\}<\\/button>\\}/);");
setLine(525, 'assert.match(panel,', "  assert.match(panel, /\\['new-team', t\\('team_create_team'\\), Plus\\]/);");
setLine(526, 'assert.match(panel,', "  assert.match(panel, /t\\('team_admin_username'\\)/);");
setLine(527, 'assert.match(panel,', "  assert.match(panel, /t\\('team_admin_password'\\)/);");
setLine(528, 'setNotice', "  assert.match(panel, /setNotice\\(tf\\('team_team_created', created\\.name/);");
setLine(539, 'assert.match(panel,', "  assert.match(panel, /\\['users', t\\('team_users'\\), UserRound\\]/);");
setLine(561, 'title=', "  assert.match(panel, /title=\\{t\\('team_edit_admin'\\)\\}/);");
setLine(562, 'assert.match(panel,', "  assert.match(panel, /t\\('team_admin_username'\\)/);");
setLine(563, 'assert.match(panel,', "  assert.match(panel, /t\\('team_admin_display_name'\\)/);");
setLine(564, 'assert.match(panel,', "  assert.match(panel, /t\\('team_new_password_optional'\\)/);");
setLine(565, 'assert.match(panel,', "  assert.match(panel, /t\\('team_admin_account_status'\\)/);");
setLine(591, 'assert.match(source,', "  assert.match(source, /\\['new-team',t\\('team_create_team'\\),Plus\\]/);");
setLine(592, 'assert.match(source,', "  assert.match(source, /\\['users',t\\('team_users'\\),UserRound\\]/);");
setLine(593, 'assert.match(source,', "  assert.match(source, /\\['members',t\\('team_members'\\),Users\\]/);");
setLine(594, 'assert.match(source,', "  assert.match(source, /\\['roles',t\\('team_roles_and_permissions'\\),KeyRound\\]/);");
setLine(595, 'assert.match(source,', "  assert.match(source, /\\['assignments',t\\('team_project_stage_scope'\\),Link2\\]/);");
setLine(596, 'admin-menu-section', "  assert.match(source, /\\{\\(superAdmin\\|\\|teamAdmin\\)&&<span className=\"admin-menu-section\">\\{adminArea\\}<\\/span>\\}/);");
setLine(597, 'admin-menu-section', "  assert.match(source, /\\{!superAdmin&&<span className=\"admin-menu-section admin-menu-section-secondary\">\\{workspaceArea\\}<\\/span>\\}/);");
setLine(598, 'sdlc_platform', "  assert.match(source, /const workspaceArea=t\\('workspace_label'\\)/);", false);
setLine(609, 'onClick', "  assert.match(source, /onClick=\\{logout\\} title=\\{t\\('team_logout'\\)\\} aria-label=\\{t\\('team_logout'\\)\\}/);");
setLine(610, 'LogOut', "  assert.match(source, /<LogOut size=\\{15\\}\\/><span>\\{t\\('team_logout'\\)\\}<\\/span><\\/button>/);");

fs.writeFileSync(file, lines.join(eol), 'utf8');
console.log('updated', file);

const sdlcFile = 'src/sdlc_automation.test.js';
const sdlcRaw = fs.readFileSync(sdlcFile, 'utf8');
const sdlcEol = sdlcRaw.includes('\r\n') ? '\r\n' : '\n';
const sdlcLines = sdlcRaw.split(/\r?\n/);
if (!sdlcLines[41].includes('assert.match(source,')) throw new Error('sdlc line 42 mismatch: ' + sdlcLines[41]);
sdlcLines[41] = "  assert.match(source, /t\\('sdlc_refer_to_analysis'\\)/);";
fs.writeFileSync(sdlcFile, sdlcLines.join(sdlcEol), 'utf8');
console.log('updated', sdlcFile);