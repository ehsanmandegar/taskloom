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

  assert.match(source, /taskloom-active-session/);
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks`\)/);
  assert.match(source, /session-picker/);
});

test('turns API validation details into readable form errors', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /const apiError=/);
  assert.match(source, /apiError\(d\.detail,'شروع تسک ناموفق بود'\)/);
});

test('loads Taskloom defaults while keeping the project path editable', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /fetch\(`\$\{API\}\/api\/defaults`\)/);
  assert.match(source, /setForm\(current=>current\.project_path\?current:\{\.\.\.current,\.\.\.loaded\}\)/);
  assert.match(source, /name="project_path" value=\{form\.project_path\} onChange=\{update\}/);
  assert.match(source, /current\.guide_paths===startupDefaults\.guide_paths\?'':current\.guide_paths/);
  assert.match(source, /mcp_server_name:current\.mcp_server_name===startupDefaults\.mcp_server_name\?'':current\.mcp_server_name/);
  assert.match(source, /base_branch:current\.base_branch===startupDefaults\.base_branch\?defaultBaseBranch\(value\):current\.base_branch/);
  assert.match(source, /برنچ مبنای پیش‌فرض همان پروژه تنظیم می‌شوند/);
});

test('lets each project profile choose its task base branch', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /base_branch:'main'/);
  assert.match(source, /defaultBaseBranch=.*?'sandbox':'main'/);
  assert.match(source, /base_branch:defaults\.base_branch\|\|'main'/);
  assert.match(source, /base_branch:profile\.base_branch\|\|defaultBaseBranch\(profile\.project_path\)/);
  assert.match(source, /base_branch:form\.base_branch\.trim\(\)/);
  assert.match(source, /name="base_branch" value=\{form\.base_branch\}/);
  assert.match(source, /برنچ مبنا/);
});

test('provides a project explorer and Git before/after viewer', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function WorkspaceSidebar/);
  assert.match(source, /\/api\/workspace\/tree/);
  assert.match(source, /\/api\/workspace\/changes/);
  assert.match(source, /\/api\/workspace\/diff/);
  assert.match(source, /قبل · HEAD/);
  assert.match(source, /بعد · Working tree/);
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

  assert.match(source, /aria-label="حذف پروفایل"/);
  assert.match(source, /<Trash2 size=\{16\}\/\><span>حذف<\/span>/);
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
  assert.match(source, /گفت‌وگو با \{taskAgentLabel\}/);
});

test('can request an automatic commit message from the task agent session', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /\/api\/tasks\/\$\{task\.id\}\/commit-message/);
  assert.match(source, /Generate commit message with \$\{taskAgentLabel\}/);
  assert.match(source, /onClick=\{generateCommitMessage\}/);
  assert.match(source, /<Sparkles size=\{14\}\/>AutoGenerate/);
  assert.match(source, /<GitCommit size=\{16\}\/>commit/);
  assert.match(source, /<Upload size=\{16\}\/>push/);
  assert.match(styles, /\.delivery \.suggest-commit\{height:32px;padding:0 9px;font-size:10px/);
});

test('keeps multiple browser-style workspaces mounted with independent persisted state', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function TaskWorkspace\(\{workspaceId,onIdentityChange,active\}\)/);
  assert.match(source, /taskloom-workspaces-v1/);
  assert.match(source, /taskloom-workspace-\$\{workspaceId\}-state/);
  assert.match(source, /workspaces\.map\(item=><div className="workspace-pane"/);
  assert.match(source, /className="tasks-shell" hidden=\{view!=='tasks'\}/);
  assert.match(source, /hidden=\{activeWorkspace!==item\.id\}/);
  assert.match(source, /className="workspace-tab-add"/);
  assert.match(source, /window\.location\.host\|\|`\$\{selectedAgentLabel\} محلی`/);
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
  assert.match(source, /پیش از commit، پیام را با agent انتخاب‌شده خودکار تولید کن/);
  assert.match(source, /auto_generate_commit_message:form\.auto_generate_commit_message/);
});

test('retries a failed commit after staging changes in the background', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function retryCommit\(\)\{if\(task\)action\('commit',\{message:task\.commit_message\|\|commitRetry\?\.message\|\|''\},true\)\}/);
  assert.match(source, /در حال اجرای git add \. و تلاش مجدد برای commit…/);
  assert.match(source, /نیاز به بازبینی انسانی دارد/);
  assert.match(source, /تلاش مجدد با git add \./);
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
  assert.match(source, /\$\{taskAgentLabel\} در حال پاسخ است/);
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
  assert.match(source, /fetch\(`\$\{API\}\/api\/tasks`\)/);
  assert.match(source, /setInterval\(refreshTasks,10000\)/);
  assert.match(source, /if\(!active\)return;let cancelled=false,inFlight=false;async function refreshTasks/);
  assert.match(source, /setTask\(current=>\{if\(!current\)return current;return items\.find\(item=>item\.id===current\.id\)\|\|current\}\)/);
});

test('shows the pending Todo count across every saved session', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /pendingTodoCount=sessions\.reduce/);
  assert.match(source, /کارهای بعدی \{pendingTodoCount\?`\(\$\{pendingTodoCount\}\)`:''\}/);
});

test('lets a Todo be scheduled using the local date and time', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /type="datetime-local"/);
  assert.match(source, /new Date\(todoScheduledFor\)\.toISOString\(\)/);
  assert.match(source, /scheduled_for&&<time className="todo-scheduled"/);
  assert.match(source, /زمان اجرا:/);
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
  assert.match(source, /> توقف<\/button>/);
  assert.match(source, /task\?\.status==='stopped'&&task\.live_response/);
  assert.match(source, /پاسخ \$\{taskAgentLabel\} متوقف شد/);
  assert.match(styles, /\.stop-run\{/);
  assert.match(styles, /\.status mark\.stopped/);
});

test('copies individual user and agent messages from the chat history', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /function copyMessage\(content,key\)/);
  assert.match(source, /navigator\.clipboard\?\.writeText/);
  assert.match(source, /className="chat-copy"/);
  assert.match(source, /کپی پیام \$\{message\.role==='user'\?'شما':taskAgentLabel\}/);
  assert.match(source, /copyMessage\(task\.live_response,`live-\$\{task\.id\}`\)/);
  assert.match(source, /aria-label=\{`کپی پاسخ \$\{taskAgentLabel\}`\}/);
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
  assert.match(source, /می‌دانم این Git repository تغییرات commit‌نشده دارد/);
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
  assert.match(source, /برنچ فعال/);
  assert.match(source, /ساخت یا سوییچ/);
  assert.match(source, /هیچ reset یا stashی انجام نمی‌شود/);
  assert.match(styles, /\.branch-manager\{/);
});

test('offers an opt-in local test setup and a manual setup tab', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

  assert.match(source, /<details className="test-setup"><summary>Setup تست<\/summary>/);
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
  assert.match(source, /<summary>مشاهده جزئیات<\/summary>/);
  assert.match(source, /خروجی کامل آخرین اجرای تست/);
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
  assert.match(source, /قبلی/);
  assert.match(source, /بعدی/);
});

test('resolves Markdown image paths inside the selected repository', () => {
  assert.equal(resolveMarkdownAsset('docs/guide/readme.md', '../images/demo.png'), 'docs/images/demo.png');
  assert.equal(resolveMarkdownAsset('README.md', '/assets/logo.svg?raw=1'), 'assets/logo.svg');
  assert.equal(resolveMarkdownAsset('README.md', '../../secret.png'), null);
  assert.equal(resolveMarkdownAsset('README.md', 'https://example.com/image.png'), null);
});

test('creates a task from the admin menu with a priority and stage preview', () => {
  const source = readFileSync(new URL('./main.jsx', import.meta.url), 'utf8');

  assert.match(source, /view==='create-task'\?<CreateTaskPage/);
  assert.match(source, /id="new-task-priority"/);
  assert.match(source, /priority:form\.priority/);
  assert.match(source, /create-task-pipeline-stages/);
});
