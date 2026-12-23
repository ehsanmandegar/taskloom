import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {resolveMarkdownAsset} from './preview.js';

test('does not show the removed delivery heading', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /از درخواست تا برنچ آماده‌ی تحویل/);
});

test('offers merge request creation only after push and links the result', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /action\('merge-request'\)/);
  assert.match(source, /disabled=\{!task\.pushed\|\|!!task\.merge_request_url\|\|busy\}/);
  assert.match(source, /href=\{task\.merge_request_url\}/);
});

test('restores a saved agent session and lets the user switch recent conversations', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /\$\{workspaceStorageKey\(\)\}-\$\{workspaceId\}-active-session/);
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks`,\{headers:authHeaders\(\)\}\)/);
  assert.match(source, /session-picker/);
});

test('turns API validation details into readable form errors', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /const apiError=/);
  assert.match(source, /apiError\(d\.detail,t\('main_start_task_failed'\)\)/);
});

test('loads Taskloom defaults while keeping the project path editable', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /fetch\(`\$\{API\}\/api\/defaults`\)/);
  assert.match(source, /setForm\(current=>current\.project_path\?current:\{\.\.\.current,\.\.\.loaded\}\)/);
  assert.match(source, /name="project_path" value=\{form\.project_path\} onChange=\{update\}/);
  assert.match(source, /current\.guide_paths===startupDefaults\.guide_paths\?'':current\.guide_paths/);
  assert.match(source, /mcp_server_name:current\.mcp_server_name===startupDefaults\.mcp_server_name\?'':current\.mcp_server_name/);
  assert.match(source, /base_branch:current\.base_branch===startupDefaults\.base_branch\?defaultBaseBranch\(value\):current\.base_branch/);
  assert.match(source, /t\('main_project_path_hint'\)/);
});

test('lets each project profile choose its task base branch', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /base_branch:'main'/);
  assert.match(source, /defaultBaseBranch=.*?'sandbox':'main'/);
  assert.match(source, /base_branch:defaults\.base_branch\|\|'main'/);
  assert.match(source, /base_branch:profile\.base_branch\|\|defaultBaseBranch\(profile\.project_path\)/);
  assert.match(source, /base_branch:form\.base_branch\.trim\(\)/);
  assert.match(source, /name="base_branch" value=\{form\.base_branch\}/);
  assert.match(source, /\{t\('base_branch'\)\} <small>\{t\('main_branch_info_only'\)\}<\/small>/);
});

test('provides a project explorer and Git before/after viewer', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function WorkspaceSidebar/);
  assert.match(source, /\/api\/workspace\/tree/);
  assert.match(source, /\/api\/workspace\/changes/);
  assert.match(source, /\/api\/workspace\/diff/);
  assert.match(source, /label=\{t\('main_diff_before'\)\}/);
  assert.match(source, /label=\{t\('main_diff_after'\)\}/);
  assert.match(styles, /\.project-sidebar/);
  assert.match(styles, /\.syntax-keyword\{color:#569cd6\}/);
  assert.match(styles, /\.diff-editor\{[^}]*grid-template-columns:1fr 1fr/);
});

test('places a persisted agent selector beside Git hosting and locks it during a run', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<div className="provider-controls">\{gitProviderControl\}\{agentTypeControl\}<\/div>/);
  assert.match(source, /name="agent_type" value=\{form\.agent_type\}/);
  assert.match(source, /<option value="codex">Codex<\/option><option value="claude">Claude Code<\/option>/);
  assert.match(source, /disabled=\{!!running\}/);
  assert.match(source, /agent_type:profile\.agent_type\|\|'codex'/);
  assert.match(source, /agent_type:form\.agent_type/);
  assert.match(styles, /\.provider-controls\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('keeps the project profile controls aligned in one row', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /aria-label=\{t\('main_delete_profile'\)\}/);
  assert.match(source, /<Trash2 size=\{16\}\/><span>\{t\('delete'\)\}<\/span>/);
  assert.match(styles, /\.profile-picker\{display:grid;grid-template-columns:minmax\(0,1fr\) auto auto/);
  assert.match(styles, /\.form \.profile-picker select\{width:auto;min-width:0;height:38px;margin:0/);
});

test('configures and displays project MCP preflight status', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /name="mcp_server_name" value=\{form\.mcp_server_name\}/);
  assert.match(source, /name="mcp_failure_mode" value=\{form\.mcp_failure_mode\}/);
  assert.match(source, /\['passed','failed','blocked','stopped'\]\.includes\(task\.status\)/);
  assert.match(source, /\['failed','blocked'\]\.includes\(task\.status\)/);
  assert.match(source, /MCP \{task\.mcp_server_name\}: \{task\.mcp_message\|\|task\.mcp_status\}/);
  assert.match(styles, /\.mcp-state\.blocked/);
});

test('offers a follow-up chat that resumes the task session', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /\/api\/tasks\/\$\{task\.id\}\/messages/);
  assert.match(source, /task\.codex_thread_id/);
  assert.match(source, /\{t\('main_chat_with'\)\} \{taskAgentLabel\}/);
});

test('can request an automatic commit message from the task agent session', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /\/api\/tasks\/\$\{task\.id\}\/commit-message/);
  assert.match(source, /tf\('main_generate_commit_message_with', taskAgentLabel\)/);
  assert.match(source, /onClick=\{generateCommitMessage\}/);
  assert.match(source, /<Sparkles size=\{14\}\/>\{t\('main_auto_generate'\)\}/);
  assert.match(source, /<GitCommit size=\{16\}\/>\{t\('main_commit'\)\}/);
  assert.match(source, /<Upload size=\{16\}\/>\{t\('main_push'\)\}/);
  assert.match(styles, /\.delivery \.suggest-commit\{height:32px;padding:0 9px;font-size:10px/);
});

test('keeps multiple browser-style workspaces mounted with independent persisted state', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function TaskWorkspace\(\{workspaceId,onIdentityChange,active\}\)/);
  assert.match(source, /taskloom-workspaces-v2-.*loadSession\(\)\?\.user\?\.id/);
  assert.match(source, /\$\{workspaceStorageKey\(\)\}-\$\{workspaceId\}-state/);
  assert.match(source, /workspaces\.map\(item=><div className="workspace-pane"/);
  assert.match(source, /className="tasks-shell" hidden=\{view!=='tasks'\}/);
  assert.match(source, /hidden=\{activeWorkspace!==item\.id\}/);
  assert.match(source, /className="workspace-tab-add"/);
  assert.match(source, /window\.location\.host\|\|tf\('main_local_named', selectedAgentLabel\)/);
  assert.match(styles, /\.workspace-tabbar\{/);
  assert.match(styles, /\.workspace-pane\[hidden\]\{display:none\}/);
});

test('does not read task output before a workspace session has loaded', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /outputText=!task\?'':tab==='changes'/);
});

test('can opt into generating a commit message during automatic delivery', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /auto_generate_commit_message:false/);
  assert.match(source, /checked=\{form\.auto_generate_commit_message\}/);
  assert.match(source, /\{t\('main_auto_commit_message'\)\}/);
  assert.match(source, /auto_generate_commit_message:form\.auto_generate_commit_message/);
});

test('retries a failed commit after staging changes in the background', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function retryCommit\(\)\{if\(task\)action\('commit',\{message:task\.commit_message\|\|commitRetry\?\.message\|\|''\},true\)\}/);
  assert.match(source, /t\('main_commit_retry_in_progress'\)/);
  assert.match(source, /tf\('main_commit_retry_failed', e\.message\)/);
  assert.match(source, /t\('main_retry_with_git_add'\)/);
  assert.match(styles, /\.delivery \.retry-commit\{/);
});

test('sends chat messages with Enter while preserving Shift+Enter for a new line', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /function submitChatOnEnter\(e\)\{if\(e\.key!==\'Enter\'\|\|e\.shiftKey\|\|e\.nativeEvent\.isComposing\)return;e\.preventDefault\(\);e\.currentTarget\.form\?\.requestSubmit\(\)\}/);
  assert.match(source, /onKeyDown=\{submitChatOnEnter\}/);
});

test('distinguishes agent replies and shows a typing indicator while the agent responds', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /agentTyping=task&&\['queued','running'\]\.includes\(task\.status\)/);
  assert.match(source, /chat-typing/);
  assert.match(source, /tf\('main_agent_responding', taskAgentLabel\)/);
  assert.match(styles, /\.chat-message\.assistant\{[^}]*background:var\(--blue-3\)/);
  assert.match(styles, /@keyframes typing-dot/);
});

test('streams agent activity into changes and the in-progress reply', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /new EventSource\(`\$\{API\}\/api\/tasks\/\$\{task\.id\}\/events`\)/);
  assert.match(source, /agentTyping&&task\.live_output\?task\.live_output/);
  assert.match(source, /task\.live_response/);
  assert.match(source, /className="chat-message assistant live-response"/);
  assert.match(styles, /\.live-console/);
  assert.match(styles, /@keyframes live-cursor/);
});

test('keeps all sessions synchronized after a terminal task starts the next queued Todo', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /async function refreshTasks\(\)/);
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks`,\{headers:authHeaders\(\)\}\)/);
  assert.match(source, /setInterval\(refreshTasks,10000\)/);
  assert.match(source, /if\(!active\)return;let cancelled=false,inFlight=false;async function refreshTasks/);
  assert.match(source, /setTask\(current=>\{if\(!current\)return current;return items\.find\(item=>item\.id===current\.id\)\|\|current\}\)/);
});

test('shows the pending Todo count across every saved session', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /pendingTodoCount=sessions\.reduce/);
  assert.match(source, /\{t\('upcoming_tasks'\)\} \{pendingTodoCount\?`\(\$\{pendingTodoCount\}\)`:''\}/);
});

test('lets a Todo be scheduled using the local date and time', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /type="datetime-local"/);
  assert.match(source, /new Date\(todoScheduledFor\)\.toISOString\(\)/);
  assert.match(source, /scheduled_for&&<time className="todo-scheduled"/);
  assert.match(source, /t\('main_todo_run_time'\)/);
  assert.match(styles, /\.todo-scheduled/);
});

test('renders mixed Persian and English output with per-line direction', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function DirectionalOutput\(\{text\}\)/);
  assert.match(source, /className="output-line" dir="auto"/);
  assert.match(source, /<DirectionalOutput text=\{outputText\}\/\>/);
  assert.match(source, /<p dir="auto">\{message\.content\}<\/p>/);
  assert.match(styles, /\.output-line\{display:block;min-height:1\.7em;unicode-bidi:plaintext;text-align:start\}/);
});

test('can stop an active agent run and resume its conversation', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /\/api\/tasks\/\$\{task\.id\}\/stop/);
  assert.match(source, /running&&task\.codex_thread_id&&<button className="stop-run"/);
  assert.match(source, /onClick=\{stopTask\}/);
  assert.match(source, /> \{t\('main_stop'\)\}<\/button>/);
  assert.match(source, /task\?\.status==='stopped'&&task\.live_response/);
  assert.match(source, /tf\('main_agent_reply_stopped', taskAgentLabel\)/);
  assert.match(styles, /\.stop-run\{/);
  assert.match(styles, /\.status mark\.stopped/);
});

test('copies individual user and agent messages from the chat history', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function copyMessage\(content,key\)/);
  assert.match(source, /navigator\.clipboard\?\.writeText/);
  assert.match(source, /className="chat-copy"/);
  assert.match(source, /aria-label=\{tf\('main_copy_message_named', message\.role==='user'\?t\('you'\):taskAgentLabel\)\}/);
  assert.match(source, /copyMessage\(task\.live_response,`live-\$\{task\.id\}`\)/);
  assert.match(source, /aria-label=\{tf\('main_copy_reply_named', taskAgentLabel\)\}/);
  assert.match(styles, /\.chat-copy\{position:absolute/);
});

test('creates separately named sessions and lets the user rename them', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /session_name:''/);
  assert.match(source, /function newSession\(\)/);
  assert.match(source, /function renameSession\(\)/);
  assert.match(source, /method:'PATCH'/);
  assert.match(source, /task_id=taskIdForBranch\(form\.task_id\)\|\|`session-\$\{Date\.now\(\)\.toString\(36\)\}`/);
  assert.match(source, /item\.session_name\|\|item\.task_id/);
  assert.match(source, /className="new-session"/);
  assert.match(styles, /\.session-controls\{display:grid;grid-template-columns:minmax\(0,1fr\) auto auto auto;align-items:center/);
});

test('allows a confirmed new session to reuse dirty changes on the current task branch', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /confirm_dirty_worktree:false/);
  assert.match(source, /branchData\.dirty&&branchData\.current===taskBranchFor\(form\.task_id\)/);
  assert.match(source, /name="confirm_dirty_worktree"/);
  assert.match(source, /t\('main_uncommitted_ack'\)/);
  assert.match(source, /dirty_worktree_confirmation_required/);
  assert.match(source, /await loadBranches\(form\.project_path,true\)/);
  assert.match(source, /reusingDirtyBranch&&!form\.confirm_dirty_worktree/);
  assert.match(source, /branchData\.current\.startsWith\('tasks\/'\)\?taskIdForBranch\(branchData\.current\):''/);
  assert.match(styles, /\.dirty-worktree-confirm\{/);
});

test('scrolls chat history to the newest message and streamed reply', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /document\.querySelectorAll\('\.chat-history'\)/);
  assert.match(source, /history\.scrollTo\(\{top:history\.scrollHeight,behavior:'smooth'\}\)/);
  assert.match(source, /\[task\?\.id,task\?\.messages\?\.length,task\?\.live_response,task\?\.status\]/);
});

test('shows status for the selected agent and keeps Codex usage details', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /\/api\/agents\/\$\{selected\}\/status/);
  assert.match(source, /function refreshAgentStatus/);
  assert.match(source, /agentRateLimits=Object\.values/);
  assert.match(source, /agentUsage\.slice\(-7\)/);
  assert.match(source, /className="codex-rate-limits"/);
  assert.match(styles, /\.codex-status-overview\{display:grid/);
});

test('keeps the selected agent status section closed until the user opens it', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<details className="codex-cli" aria-label=\{`\$\{selectedAgentLabel\} CLI`\}>/);
  assert.match(source, /<summary className="codex-cli-title">/);
  assert.doesNotMatch(source, /<details className="codex-cli"[^>]*\bopen\b/);
  assert.match(styles, /\.codex-cli\[open\] \.codex-cli-title:before/);
});

test('can notify Windows when an agent reply is ready', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /Notification\.requestPermission\(\)/);
  assert.match(source, /sameTask=!!task&&previous\?\.id===task\.id/);
  assert.match(source, /new Notification\(reply\?/);
  assert.match(source, /reply\?\.content\|\|task\.summary\|\|task\.error/);
  assert.match(source, /taskloom-windows-notifications/);
  assert.match(source, /className=\{`windows-notifications/);
  assert.match(styles, /\.windows-notifications\{/);
});

test('uses one task field with dropdown suggestions to switch to or create task branches', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /\/api\/branches\?project_path=/);
  assert.match(source, /\/api\/branches\/switch/);
  assert.match(source, /function loadBranches/);
  assert.match(source, /function switchBranch/);
  assert.match(source, /const taskIdForBranch=/);
  assert.match(source, /const taskBranchFor=/);
  assert.match(source, /list=\{taskBranchesId\}/);
  assert.match(source, /id=\{taskBranchesId\}/);
  assert.match(source, /branch\.name\.startsWith\('tasks\/'\)/);
  assert.match(source, /branch:taskBranchFor\(task_id\)/);
  assert.match(source, /base_branch:form\.base_branch\.trim\(\)/);
  assert.equal((source.match(/name="task_id"/g) || []).length, 1);
  assert.match(source, /t\('main_active_branch_label'\)/);
  assert.match(source, /t\('main_create_or_switch'\)/);
  assert.match(source, /t\('main_uncommitted_checkout_hint'\)/);
  assert.match(styles, /\.branch-manager\{/);
});

test('offers an opt-in local test setup and a manual setup tab', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<details className="test-setup"><summary>\{t\('main_test_setup'\)\}<\/summary>/);
  assert.doesNotMatch(source, /<details className="test-setup" open>/);
  assert.match(source, /name="test_setup_enabled" checked=\{form\.test_setup_enabled\}/);
  assert.match(source, /\/api\/test-setup/);
  assert.match(source, /tab==='test-setup'/);
  assert.match(source, /confirm_test_database:true/);
  assert.match(styles, /\.test-setup\{margin-bottom:14px/);
  assert.match(styles, /\.test-setup-toggle\{/);
  assert.match(styles, /\.run-test-setup\{/);
});

test('keeps execution details closed until the user opens them', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<details className="execution-details"><summary>/);
  assert.doesNotMatch(source, /<details className="execution-details" open>/);
  assert.match(styles, /\.execution-details\{margin-bottom:14px/);
});

test('shows the complete failed-test output from a dedicated details control', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /className="test-error-details"/);
  assert.match(source, /<summary>\{t\('main_view_details'\)\}<\/summary>/);
  assert.match(source, /t\('main_latest_test_output'\)/);
  assert.match(source, /<DirectionalOutput text=\{task\.test_output\}\/>/);
  assert.match(styles, /\.test-error-details\{margin-top:10px/);
});

test('keeps long chat and execution output within proportional workspace widths', () => {
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(styles, /grid-template-columns:minmax\(0,36%\) minmax\(0,1fr\)/);
  assert.doesNotMatch(styles, /\.card\{[^}]*width:1000px/); // the old dark theme's fixed-width card is gone
  assert.match(styles, /\.chat-message\{\s*width:90%;\s*min-width:0;\s*max-width:90%/);
  assert.match(styles, /\.chat-message p,[\s\S]*?overflow-wrap:anywhere;[\s\S]*?word-break:break-word/);
  assert.match(styles, /pre\{\s*min-width:0;\s*max-width:100%;[\s\S]*?overflow-wrap:anywhere/);
});

test('positions the main workspace and colors only exact Git diff lines', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(styles, /\.app>main\{\s*position:absolute;\s*right:0;\s*left:0;\s*width:100%;\s*margin-inline:auto/);
  assert.match(source, /const lineIsChanged=/);
  assert.match(source, /changedRanges=\{beforeChanges\}/);
  assert.match(source, /changedRanges=\{afterChanges\}/);
  assert.match(source, /beforeChanges:data\.before_changes\|\|\[\]/);
  assert.doesNotMatch(source, /changedRange=\{\[prefix/);
});

test('lets the Git preview width be resized by dragging its edge', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /className="preview-resizer"/);
  assert.match(source, /onPointerDown=\{beginPreviewResize\}/);
  assert.match(source, /onPointerMove=\{dragPreviewResize\}/);
  assert.match(source, /setPointerCapture\(event\.pointerId\)/);
  assert.match(source, /style=\{selection&&!collapsed&&previewWidth\?\{width:`\$\{previewWidth\}px`\}/);
  assert.match(styles, /\.preview-resizer\{[\s\S]*?cursor:col-resize;[\s\S]*?touch-action:none/);
  assert.match(styles, /\.project-sidebar\.preview-open\{\s*max-width:calc\(100vw - 8px\)/);
});

test('previews Markdown, images, PDF and Word files in the workspace viewer', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const markdown = readFileSync(new URL('./markdown.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<Eye size=\{16\}\/>/);
  assert.match(source, /<Code2 size=\{16\}\/>/);
  assert.match(source, /selection\.kind==='image'/);
  assert.match(source, /selection\.kind==='pdf'/);
  assert.match(source, /selection\.kind==='word'/);
  assert.match(source, /<MarkdownPreview content=\{selection\.content\}/);
  assert.match(markdown, /className="markdown-preview"/);
  assert.match(styles, /\.pdf-preview iframe\{/);
});

test('SDLC pipeline columns show a single task with previous/next navigation', () => {
  const source = readFileSync(new URL('./sdlc_dashboard.jsx', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /stageTasks\.slice\(0, 5\)/);
  assert.match(source, /\[currentTask\]\.map/);
  assert.match(source, /stageTasks\.length > 1/);
  assert.match(source, /event\.stopPropagation\(\)/);
  assert.match(source, /t\('previous'\)/);
  assert.match(source, /t\('next'\)/);
});

test('resolves Markdown image paths inside the selected repository', () => {
  assert.equal(resolveMarkdownAsset('docs/guide/readme.md', '../images/demo.png'), 'docs/images/demo.png');
  assert.equal(resolveMarkdownAsset('README.md', '/assets/logo.svg?raw=1'), 'assets/logo.svg');
  assert.equal(resolveMarkdownAsset('README.md', '../../secret.png'), null);
  assert.equal(resolveMarkdownAsset('README.md', 'https://example.com/image.png'), null);
});

test('creates a task from the admin menu with a priority and stage preview', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const wizard = readFileSync(new URL('./create_task.jsx', import.meta.url), 'utf8');

  assert.match(source, /view==='create-task'\?<CreateTaskPage/);
  assert.match(wizard, /id="new-task-priority"/);
  assert.match(wizard, /priority/);
  assert.match(wizard, /create-task-pipeline-stages/);
  assert.match(wizard, /direction === 'rtl' \? ArrowLeft : ArrowRight/);
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\[dir="rtl"\] \.create-task-pipeline-stages i\{transform:rotate\(180deg\)\}/);
  assert.match(wizard, /create-task-sources/);
  assert.match(wizard, /knowledge_sources/);
  assert.match(wizard, /taskDiscoveryApi\.startChat/);
  assert.match(wizard, /create_task_jira_relevant_question/);
  assert.match(wizard, /taskDiscoveryApi\.skipJira/);
  assert.match(wizard, /create_task_jira_auth_cookie/);
  assert.match(wizard, /normalizeJiraAuthMode/);
  assert.match(wizard, /jiraSavedMode === jira\.auth_mode/);
  assert.match(wizard, /jiraStatus\?\.cookie_saved/);
  assert.match(wizard, /jiraMode !== 'existing' \|\| !jiraConnected/);
  assert.match(wizard, /if \(issues\.length \|\| issuesLoading\) return;/);
  const api = readFileSync(new URL('./create_task.js', import.meta.url), 'utf8');
  assert.match(api, /projectSources\(projectId\)/);
  assert.match(api, /chat\/start/);
  assert.match(api, /jira\/skip/);
  const i18n = readFileSync(new URL('./i18n.ts', import.meta.url), 'utf8');
  assert.match(i18n, /"create_task": "گفتگو"/);
  assert.match(i18n, /"create_task_jira_auth_cookie": "کوکی نشست \(Cookie\)"/);
});

test('shows an undismissable login gate with three role panels before the app loads', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const modal = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(source, /useState\('admin'\)/);
  assert.match(source, /if\(!session\)return .*login-gate-page.*<AdminLoginModal mode=\{loginMode\} gate /);
  assert.match(source, /function completeLogin\(next,loginType\)/);
  assert.match(modal, /if \(gate\) return form;/);
  assert.match(modal, /autoComplete="username".*autoFocus=\{!gate\}/);
  assert.match(modal, /const LOGIN_ROLES = \[/);
  assert.match(modal, /t\('team_global_admin_panel'\)/);
  assert.match(source, /const adminArea=superAdmin\?t\('team_area_system'\):t\('team_area_team'\)/);
  for (const key of ['team_role_regular_user', 'team_role_team_admin', 'team_role_super_admin']) {
    assert.ok(modal.includes(`get label() { return t('${key}'); }`), `missing login role ${key}`);
  }
  assert.match(modal, /aria-pressed=\{selectedMode === item\.id\}/);
  assert.match(modal, /function canAccessPanel\(session, targetMode\)/);
  assert.match(modal, /if \(targetMode === 'super'\) return isSuperAdmin\(session\)/);
  assert.match(modal, /if \(targetMode === 'admin'\) return isTeamAdmin\(session\)/);
  assert.match(modal, /t\('team_no_access_not_(member|team_admin|super_admin)'\)/);
  assert.match(modal, /revokeSession\(session\)/);
  assert.match(modal, /\{!gate && <button[^>]*onClick=\{onClose\}>\{t\('dialog_cancel_button'\)\}<\/button>\}/);
  assert.match(styles, /\.team-admin-login-roles\s*\{[^}]*grid-template-columns:\s*repeat\(3,/);
});

test('keeps team admin controls readable without overlapping', () => {
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const adminStyles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');

  assert.match(styles, /\.app-topbar\{[^}]*display:flex;align-items:center;justify-content:space-between/);
  assert.match(adminStyles, /\.team-admin-login label\s*\{/);
  assert.match(adminStyles, /\.team-admin-card input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)/);
  assert.match(adminStyles, /\.team-admin-row-members\s*\{/);
  assert.match(adminStyles, /\.team-admin-row-assignments\s*\{/);
  assert.match(adminStyles, /\.team-admin-row-projects\s*\{/);
  assert.match(adminStyles, /\.team-admin-heading\s*\{[^}]*height:\s*auto/);
  assert.match(adminStyles, /\.team-admin-heading\s*\{[^}]*padding:\s*0/);
  assert.match(adminStyles, /\.team-admin-login\s*>\s*\*\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(panel, /team-admin-row-members team-admin-row-head/);
});

test('super admin panel creates a team together with its manager credentials', () => {
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(panel, /async function createTeam\(event\)/);
  assert.match(panel, /authJson\('\/api\/admin\/teams', json\(\{/);
  assert.match(panel, /owner_username: ownerUsername/);
  assert.match(panel, /owner_password: newTeamForm\.owner_password/);
  assert.match(panel, /\['new-team', t\('team_create_team'\), Plus\]/);
  assert.match(panel, /t\('team_admin_username'\)/);
  assert.match(panel, /t\('team_admin_password'\)/);
  assert.match(panel, /setNotice\(tf\('team_team_created', created\.name/);
  assert.match(styles, /\.team-admin-row-teams\s*\{/);
  assert.match(panel, /row\.owner_display_name \|\| row\.owner_username/);
  assert.match(panel, /if \(created\.owner\)/);
  assert.match(panel, /function refreshAdminUsers\(\)/);
});

test('super admin panel only creates teams and lists users and projects read-only', () => {
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(panel, /\['users', t\('team_users'\), UserRound\]/);
  assert.match(panel, /superAdmin \? \[/);
  assert.match(panel, /\{superAdmin && tab === 'users' && \(/);
  assert.match(panel, /\{superAdmin && tab === 'projects' && \(/);
  assert.match(panel, /\{!superAdmin && team && tab === 'members' && \(/);
  assert.match(panel, /\{!superAdmin && teams\.length > 1 && \(/);
  assert.doesNotMatch(panel, /setTab\('members'\)/);
  assert.match(styles, /\.team-admin-row-users\s*\{/);
  assert.match(styles, /\.team-admin-row-projects-readonly\s*\{/);
});

test('system users table lists team memberships and toggles account status', () => {
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(panel, /async function toggleAdminUser\(user\)/);
  assert.match(panel, /authJson\(`\/api\/admin\/users\/\$\{user\.id\}`, \{/);
  assert.match(panel, /user\.memberships/);
  assert.match(panel, /t\('team_user_teams'\)/);
  assert.match(panel, /t\('table_header_actions'\)/);
  assert.match(styles, /\.team-admin-team-chip\s*\{/);
});

test('new member username offers searchable suggestions from existing users', () => {
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(panel, /function MemberUsernameCombobox\(/);
  assert.match(panel, /\/api\/team\/\$\{teamId\}\/user-options/);
  assert.match(panel, /role="combobox"/);
  assert.match(panel, /role="listbox"/);
  assert.match(panel, /role="option"/);
  assert.match(panel, /password: memberForm\.password \|\| null/);
  assert.match(styles, /\.team-admin-combobox-dropdown\s*\{/);
});

test('super admin panel edits the team manager and can hand the team over', () => {
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(panel, /function openManagerEdit\(teamRow\)/);
  assert.match(panel, /async function saveManager\(event\)/);
  assert.match(panel, /method: 'PATCH'/);
  assert.match(panel, /authJson\(`\/api\/admin\/users\/\$\{targetId\}`, \{/);
  assert.match(panel, /authJson\(`\/api\/admin\/users\/\$\{targetId\}\/password`, json\(\{ password: managerForm\.password \}\)\)/);
  assert.match(panel, /authJson\(`\/api\/admin\/teams\/\$\{managerEdit\.id\}\/owner`, json\(\{ user_id: targetId \}\)\)/);
  assert.match(panel, /onClick=\{\(\) => openManagerEdit\(row\)\}/);
  assert.match(panel, /title=\{t\('team_edit_admin'\)\}/);
  assert.match(panel, /t\('team_admin_username'\)/);
  assert.match(panel, /t\('team_admin_display_name'\)/);
  assert.match(panel, /t\('team_new_password_optional'\)/);
  assert.match(panel, /t\('team_admin_account_status'\)/);
  assert.match(panel, /managerOptions\.map/);
  assert.match(panel, /selectManager\(event\.target\.value\)/);
  assert.match(styles, /\.team-admin-row-teams\s*\{[^}]*grid-template-columns:\s*minmax\(140px, 1\.1fr\) minmax\(130px, 1fr\) minmax\(140px, 1\.2fr\) 76px/);
  assert.match(styles, /\.team-admin-login select/);
});

test('team panel shows every explanation through one accessible info-hint pattern', () => {
  const ui = readFileSync(new URL('./ui.jsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const panelStyles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');
  const i18n = readFileSync(new URL('./i18n.ts', import.meta.url), 'utf8');

  assert.match(ui, /export function InfoHint\(/);
  assert.match(ui, /role="tooltip"/);
  assert.match(styles, /\.ui-hint-trigger\s*\{/);
  assert.match(styles, /\.ui-hint-popover\s*\{/);
  assert.match(panel, /import \{ ModalShell, confirmDialog, InfoHint \} from '\.\/ui\.jsx'/);
  for (const key of ['team_team_id_hint', 'team_admin_credentials_note', 'team_created_member_identity_note', 'team_system_role_readonly', 'team_scope_hint', 'team_single_team_only', 'team_change_admin_note']) {
    assert.ok(panel.includes(`t('${key}')`), `missing explanation ${key}`);
    assert.doesNotMatch(panel, new RegExp(`<p className="team-admin-hint">\\{t\\('${key}'\\)\\}`));
  }
  assert.ok(panel.includes("t('team_member_status_help')"));
  assert.ok(panel.includes("t('team_admin_status_help')"));
  assert.match(panelStyles, /\.team-admin-label-row\s*\{/);
  assert.match(panelStyles, /\.team-admin-col-head\s*\{/);
  for (const key of ['help_more_info', 'team_member_status_help', 'team_admin_status_help']) {
    assert.equal((i18n.match(new RegExp(`"${key}"`, 'g')) || []).length, 2, `missing en/fa translation for ${key}`);
  }
});

test('normal members get stage-review controls from scoped RBAC permissions', () => {
  const auth = readFileSync(new URL('./auth.js', import.meta.url), 'utf8');
  const reviews = readFileSync(new URL('./stage_reviews.jsx', import.meta.url), 'utf8');
  const dashboard = readFileSync(new URL('./sdlc_dashboard.jsx', import.meta.url), 'utf8');

  assert.match(auth, /export function hasPermission\(session, permission/);
  assert.match(auth, /session\.team_admin_projects/);
  assert.match(auth, /session\.access/);
  assert.match(reviews, /canDecide = false/);
  assert.match(reviews, /review\.decision === 'pending' && \(member\?\.id === review\.member_id \|\| canDecide\)/);
  assert.match(dashboard, /canDecide=\{hasPermission\(session, 'human_review\.respond', \{/);
  assert.match(dashboard, /projectId: selectedTask\.project_config_id, stageId: selectedTask\.stage_review\.stage/);
});

test('sidebar menu is tailored to the active panel role', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /const superAdmin=isSuperAdmin\(session\)/);
  assert.match(source, /const teamAdmin=isTeamAdmin\(session\)&&!superAdmin/);
  assert.match(source, /\['new-team',t\('team_create_team'\),Plus\]/);
  assert.match(source, /\['users',t\('team_users'\),UserRound\]/);
  assert.match(source, /\['members',t\('team_members'\),Users\]/);
  assert.match(source, /\['roles',t\('team_roles_and_permissions'\),KeyRound\]/);
  assert.match(source, /\['assignments',t\('team_project_stage_scope'\),Link2\]/);
  assert.match(source, /\{\(superAdmin\|\|teamAdmin\)&&<span className="admin-menu-section">\{adminArea\}<\/span>\}/);
  assert.match(source, /\{!superAdmin&&<span className="admin-menu-section admin-menu-section-secondary">\{workspaceArea\}<\/span>\}/);
  assert.match(source, /const workspaceArea=t\('workspace_label'\)/);
  assert.match(source, /\{!superAdmin&&sdlcMenu\.map/);
  assert.match(source, /<TeamAdminPanel session=\{session\} tab=\{adminTab\} onTabChange=\{setAdminTab\}\/>/);
});

test('super admin sidebar hides the workspace menu and keeps the system panel open', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /const sdlcMenu=superAdmin\?\[\]:\[/);
  assert.match(source, /if\(superAdmin&&view!=='team-admin'\)setView\('team-admin'\)/);
  assert.match(source, /const isSuper=isSuperAdmin\(next\);const target=isSuper\?'super'/);
  for (const view of ['overview', 'tasks', 'create-task', 'sdlc', 'releases']) {
    assert.match(source, new RegExp(`\\['${view}',t\\(`));
  }
});

test('admin shell shows the panel name once and labels the active role and page', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const panelStyles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(source, /<nav className="app-breadcrumb" aria-label=\{t\('nav_breadcrumb'\)\}/);
  assert.match(source, /<strong className="app-breadcrumb-page" aria-current="page">\{breadcrumbPage\}<\/strong>/);
  assert.match(source, /<small className="admin-menu-role">/);
  assert.doesNotMatch(source, /team_global_admin_panel|team_team_admin_panel/);
  assert.equal((panel.match(/team_global_admin_panel/g) || []).length, 1);
  assert.equal((panel.match(/team_team_admin_panel/g) || []).length, 1);
  assert.match(panel, /<h1>\{superAdmin \? t\('team_global_admin_panel'\) : t\('team_team_admin_panel'\)\}<\/h1>/);
  assert.match(panelStyles, /\.team-admin-hero\s*\{/);
  assert.match(panelStyles, /\.admin-menu-collapsed \.team-admin-tabs\s*\{\s*display:\s*flex;/);
  assert.match(styles, /\.app-breadcrumb\s*\{/);
  assert.match(styles, /\.admin-menu-name \.admin-menu-role\s*\{/);
});

test('unifies space switching through a single logout button in the header', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('./team_admin.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./team_admin.css', import.meta.url), 'utf8');

  assert.match(source, /className="topbar-logout-btn"/);
  assert.match(source, /onClick=\{logout\} title=\{t\('team_logout'\)\} aria-label=\{t\('team_logout'\)\}/);
  assert.match(source, /<LogOut size=\{15\}\/><span>\{t\('team_logout'\)\}<\/span><\/button>/);
  assert.doesNotMatch(source, /ورود به پنل ادمین/);
  assert.match(source, /if\(!session\)return .*<AdminLoginModal mode=\{loginMode\} gate /);
  assert.match(source, /function logout\(\)\{revokeSession\(session\);clearSession\(\);setSession\(null\)/);
  assert.doesNotMatch(panel, /onClick=\{onLogout\}/);
  assert.doesNotMatch(panel, /<LogOut/);
  assert.doesNotMatch(panel, /خروج/);
  assert.match(styles, /\.topbar-logout-btn\s*\{/);
});

test('authenticates every task request and streams updates with the session token', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks`,\{headers:authHeaders\(\)\}\)/);
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks\/\$\{task\.id\}\/events`,\{headers:authHeaders\(\),signal:controller\.signal\}\)/);
  assert.match(source, /headers:authHeaders\(\{'Content-Type':'application\/json'\}\)/);
  assert.match(source, /headers:authHeaders\(storedAdminHeaders\(\)\)/);
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks\/\$\{id\}`,{headers:authHeaders\(\)\}\)/);
});

test('lets the conversation owner keep it private or share it with one team', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const i18n = readFileSync(new URL('./i18n.ts', import.meta.url), 'utf8');

  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks\/\$\{task\.id\}\/share`,{method:'PATCH',headers:authHeaders\(\{'Content-Type':'application\/json'\}\)/);
  assert.match(source, /body:JSON\.stringify\(\{team_id:teamId\|\|null\}\)/);
  assert.match(source, /const isTaskOwner=!!task&&\(sessionUser\.is_super_admin/);
  assert.match(source, /className="session-sharing"/);
  assert.match(source, /t\('main_share_conversation'\)/);
  assert.match(source, /t\('main_private'\)/);
  assert.match(styles, /\.session-sharing\{/);
  assert.match(i18n, /"main_share_conversation"/);
  assert.match(i18n, /"main_shared_with_team"/);
});
