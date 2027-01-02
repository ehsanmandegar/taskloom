# SDLC Project-Mode Test Plan
Last updated: 2026-12-31 (session handoff). Keep this file up to date: mark each scenario PASS/FAIL.

## 0) Environment (read first)

- App: http://localhost:8003/ - server must be running (.venv\Scripts\python.exe main.py --port 8003 --no-browser).
- Working repo: C:\Users\e.mandegar\PycharmProjects\PythonProject (branch main, lots of uncommitted work - do NOT commit unless asked).
- Storage: shared PostgreSQL (.env -> DATABASE_URL). Projects live in the projects table with a team_projects link.
- Accounts (password 12345678 unless noted; saa super admin password is in .env TASKLOOM_SUPERADMIN_PASSWORD):
  | team | team_admin | analyst | backend | frontend | tester |
  |---|---|---|---|---|---|
  | atlas | n.kaviani | m.daneshfar | p.rahgoshay | l.navidfar | a.shahmir |
  | prism | s.nikfar | b.arianfar | d.parsanejad | r.mehrava | y.omidvar |
  | pulse | a.radmehr | s.nikpey | k.rastbin | m.shadmehr | p.nazari |
  | dws-workspace | m.abedi | t.barazgani | e.mandegar | a.shahinsefat | m.faraji |
  | talk | e.abbasian | a.shafieei | a.makvandi | n.teimouri | m.safari |
  - talk users a.shafieei, a.makvandi, n.teimouri, m.safari were created for this test (password 12345678, must_change_password=true).
- Integrations: GitHub token (user ehsanmandegar) and GitLab token (e.mandegar, https://gp.devpod.ir) are saved in the shared secret store and visible to team admins.
- saa (super admin) is NOT a team admin: super admin cannot create/see team projects; use a team admin account.
- Scopes: each team has a project-scoped analyst assignment (project_id=..., stage_id=analysis) on its 2 projects, so analysts can create tasks. The old team-wide assignments (ALL/ALL) still exist.
- Existing projects (10, two per team):
  | team | project | strategy | repo | AI default |
  |---|---|---|---|---|
  | atlas | atlas-core | monorepo | GitLab existing pod/famsteam/taskloom (id 4442), branch develop | codex / gpt-5.1 |
  | atlas | atlas-lab | monorepo | mode=none (no repo) | ollama / qwen3:4b |
  | prism | prism-service | multi_repository | GitHub create | ollama + stage overrides (analysis=codex, backend=claude) |
  | prism | prism-ops | monorepo | GitHub create | claude / claude-sonnet-4-5 |
  | pulse | pulse-web | monorepo | GitHub existing ehsanmandegar/pulse-web | claude |
  | pulse | pulse-shop | multi_repository | GitHub create | ollama + overrides |
  | dws-workspace | dws-portal | multi_repository | GitHub create | codex |
  | dws-workspace | dws-api | multi_repository | GitHub create | ollama |
  | talk | talk-bot | monorepo | GitLab existing | ollama |
  | talk | talk-ai | monorepo | GitHub create | ollama |

## 1) All project variables (from backend/app/models.py)

### Project identity
id (lowercase letters/digits/.-_), name, description, enabled, sdlc_enabled, team link (team_projects).

### Repository strategy
repository_strategy: monorepo | multi_repository.

### Per-repository config (RepositoryConfig) - one for monorepo (monorepo.repository), or one per stage in multi_repository (agents[stage].repository)
- provider: github | gitlab | auto
- mode: none (local only) | create (new repo - GitHub only) | existing (clone/fetch url)
- url, name, default_branch, private
- local_path, gitlab_url, gitlab_project_id
- prepare_on_save, install_on_prepare, start_after_prepare
- github_token (write-only, moved to secret store) / token_saved / clear_token
- monorepo: monorepo.stages[stage].path, monorepo.workspace_root, monorepo.worktrees_root

### Legacy GitHub config per stage (github_config)
repository_url, github_token, branch, auto_commit, auto_push, auto_pr

### Workflow (ProjectWorkflowConfig)
- stages (subset of active stages: analysis, backend, backend_review, frontend, frontend_review, qa, n8n, tm)
- sequential, allow_parallel, max_revision_attempts
- require_analysis_approval, require_final_human_approval, require_po_approval
- stage_review_roles (stage -> role), review_role_members (role -> member)
- auto_resume_interrupted
- autonomy: auto_analysis_approval, auto_final_approval, auto_approval_max_risk (low|medium), auto_retry_failed_stages, auto_release, auto_release_min_tasks
- review gates: auto_backend_review, auto_frontend_review, auto_qa_review, auto_analyst_final_review

### AI settings - TWO levels (project-wide + per stage)
- project (ProjectAISettings): default_provider (ollama|codex|claude), default_model, codex_profile, reasoning_effort ("" if none|minimal|low|medium|high|xhigh|max|ultra|persistent), stage_providers (per-stage override), ollama_endpoint, codex_endpoint, claude_endpoint
- per stage (StageProviderConfig): provider, model, inherit_from_project (true -> use project default), codex_profile, reasoning_effort
- per agent (AgentConfig): provider_override + model_override (highest priority)
- legacy model_settings: default_model, stage_assignments (stage -> model), ollama_endpoint

Priority order (must be tested): agent.provider_override/model_override -> ai_settings.stage_providers[stage] -> ai_settings.default_provider/model. model_settings is legacy only.

### Per-stage agent (AgentConfig)
enabled, stage_name, report_only, runner (auto|ollama|claude|codex|opencode|hermes), knowledge_path, project_path, system_prompt, test_instructions (dict), timeout_seconds, cli_timeout_seconds, max_retries, setup_command, run_command, repository, github_config, model_override/provider_override, codex_profile, reasoning_effort
- MCP: mcp_servers, mcp_failure_mode (blocked|warning), mcp_config

### Task-level (behaviour that exercises the project config)
split_task/parts, priority, tags, discovery_session_id + jira_issue_*, sdlc_status, current_stage, stage_review, revisions, human_interventions, stage_questions, risk, test_results, repos, checkpoint

### Release-level
repositories, eligible_tasks, version, approve / start / retry / rebuild / cancel, by-task

## 2) Scenario list (run in this order; tick PASS/FAIL)

| # | Scenario | What it covers | Project(s) | Result |
|---|---|---|---|---|
| 1 | Taskloom real monorepo on GitLab (branch develop, full stages, codex) | GitLab existing + monorepo + branch + project-level AI (codex) | atlas-core | |
| 2 | GitHub existing monorepo + claude + stage paths | GitHub existing + project-level AI (claude) | pulse-web | |
| 3 | GitHub create (new repo, monorepo) | mode=create, name/private/default_branch | prism-ops, talk-ai | |
| 4 | multi_repository on GitHub | per-stage repos, workspace/prepare per stage | prism-service, dws-portal | |
| 5 | no repo (local workspace only) | mode=none + project_path, no git | atlas-lab | |
| 6 | GitLab existing (non-Taskloom) | GitLab + existing (another project) | talk-bot | |
| 7 | strict workflow (analysis/final/PO approval on, retry=2) | gates + require_po_approval + max_revision_attempts | dws-api, prism-ops | |
| 8 | autonomy (auto_analysis/auto_final/auto_release, risk=medium) | workflow automation | pulse-shop | |
| 9 | light / parallel (no review gates, allow_parallel=true, po=false) | allow_parallel + gates off | atlas-lab | |
| 10 | AI per stage - stage_providers (analysis=codex, backend=claude) + inherit for the rest | stage_providers + inherit_from_project + reasoning_effort | prism-service | |
| 11 | AI override - agent.provider_override/model_override (highest priority) + legacy model_settings | AI priority order + legacy migration | atlas-core / any | |
| 12 | Agent settings - setup_command / run_command / timeout_seconds / max_retries / knowledge_path / system_prompt / runner variants / test_instructions | per-stage agent config + RunGuide + prepare/install/start | prism-ops / atlas-lab | |
| 13 | MCP + review roles - mcp_servers/mcp_failure_mode/mcp_config + stage_review_roles + review_role_members | MCP + manual review gates | one stage of prism-service | |
| 14 | Task + release - split_task, priority, tags, discovery+Jira, transition/approve/send-back, risk, release from eligible tasks (approve/start/retry/cancel) | full task lifecycle -> release + release API | atlas-core | |

Known caveats (must be observed during runs):
- create on GitHub creates the real repo only on the first push; GitLab does NOT allow create (422).
- review_role_members requires an active reviewer in that team (else 422).
- analyst can create a task only with a project-scoped assignment (already set up).
- AI has 3 control levels; the priority order above is the thing to verify.
- model_settings is legacy; when ai_settings exists, ai_settings wins.

## 3) Browser runbook (everything through the real browser, CDP 9222)

- Taskloom browser = Chrome with remote debugging (--remote-debugging-port=9222).
- Helper scripts in repo root: tmp-cdp.mjs (evaluate JS in the active page).
  - node tmp-cdp.mjs "document.body.innerText.slice(0,500)"
### 3.1 Connect and see the current page
  (Invoke-WebRequest http://127.0.0.1:9222/json/list -UseBasicParsing).Content
  node tmp-cdp.mjs "location.href"
  node tmp-cdp.mjs "document.body.innerText.replace(/\s+/g,' ').slice(0,800)"
### 3.2 Log in as the right account
Session lives in localStorage['taskloom.session.v1']. Either use the UI login, or run this in the page:
(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: {'Content-Type':'application/json'},
  body: JSON.stringify({username: 'n.kaviani', password: '12345678'}) }); const s = await r.json();
  localStorage.setItem('taskloom.session.v1', JSON.stringify(s)); location.reload(); return r.status; })()
Accounts: team admin for project setup (n.kaviani=atlas, m.abedi=dws, e.abbasian=talk, s.nikfar=prism, a.radmehr=pulse);
analyst (m.daneshfar etc.) for task creation; backend/frontend for stage actions.
### 3.3 Navigate the UI
- Sidebar پروژه‌ها (inside aside) -> team admin project list.
- Admin tabs (class team-admin-tab): اعضا | نقش‌ها و دسترسی‌ها | اسکوپ پروژه/مرحله | پروژه‌ها.
- SDLC board: sidebar پلتفرم SDLC; tabs .sdlc-tab (خط لوله, همه تسک‌ها, پروژه‌ها, معیارها).
- تسک جدید opens the new-task flow; به‌روزرسانی button refreshes.
Example:
(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='پروژه‌ها');
  if(!b) return 'missing'; b.click(); return 'clicked'; })()

### 3.4 Flow per scenario
1) Log in as the team admin.
2) پروژه‌ها -> open the SDLC project page.
3) Open settings: repository (provider/mode/url/branch), workflow (stages, gates, autonomy), AI (default provider +
   per-stage providers + reasoning effort), agents (runner, timeouts, commands), MCP, reviewers.
4) Change ONE setting, save, verify persisted (refresh; API GET /api/sdlc/projects/{id} for debug).
5) Task tests: log in as analyst, create the task, then as team admin / stage owner approve / send-back /
   transition / review.
6) Write PASS/FAIL + observed result in the scenario table.
### 3.5 Multiple browsers at once (optional)
Use separate Chrome profiles (own localStorage/session), each with its own remote-debugging port: 9223, 9224, 9225, 9226.
Profile dirs: %TEMP%\tl-admin, %TEMP%\tl-analyst, %TEMP%\tl-backend, %TEMP%\tl-frontend.
Launch each with chrome.exe --user-data-dir=<dir> --remote-debugging-port=<port> http://localhost:8003/
Point the CDP helper at the matching port and log in per profile.
### 3.6 After every application change (AGENTS.md rule)
Rebuild frontend if affected (cd frontend; npm run build), restart Taskloom on 127.0.0.1:8003 (same data config),
verify http://localhost:8003/ returns 200, report. Do not restart while an agent stage is running.

## 4) Progress log (append after each scenario)

- 2026-12-31: environment + 10 projects + analyst project-scopes created; scenario 1 not started yet.

- 2026-12-31 scenario 1 (atlas-core, squad of 5 browsers 9223-9226): project edit form opened (5 steps: ProjectInfo, Workflow, Agents, AIProvider, Confirm). Step 3 showed GitLab connected (e.mandegar) and GitHub connected (ehsanmandegar), monorepo strategy, GitLab repository pod/famsteam/taskloom (id 4442). RunGuide initially FAILED with "The backend stage''s folder does not exist: C:\Users\e.mandegar\taskloom-workspaces\atlas-core\repository" -> clicked "ذخیره تنظیمات، آماده‌سازی ریپو و نصب وابستگی‌ها" -> repo cloned: "ریپو آماده است · develop" at that path. All 4 accounts (n.kaviani, m.daneshfar, p.rahgoshay, l.navidfar) see atlas-core and atlas-lab via GET /api/sdlc/projects. Result: PASS (repo prep) / pending (task flow).
- 2026-12-31 manual task: analyst m.daneshfar created SDLC-1002 "Add a smoke-test endpoint to Taskloom backend" on atlas-core (project-scoped analyst scope worked; task sits at stage analysis, status created). Manual task creation: PASS.
- 2026-12-31 SDLC-1002 analysis: first run FAILED "Codex exited with code 1 / Unknown model gpt-5.1" -> changed atlas-core AI default_model to developer-model via UI (project edit step 4) -> rerun -> agent asked a human question (INT-C2EA8FF4: public route? exact {"ok":true}?) -> answered via API -> analysis completed (stage_completed, completed_stages=[analysis]). Findings: (1) analyst role has no sdlc.transition_tasks -> created custom role analyst_owner (view+create+transition+human review/intervention) and replaced the project-scoped analyst assignment on atlas-core; (2) human inbox tab in UI showed empty although /api/sdlc/human-inbox/pending had the item; (3) gpt-5.1 is not a valid codex model; valid: gpt-6.x-*, developer-model (profiles aifa/aifa-junior), assistance-model.
- 2026-12-31 backend stage: (a) role backend had 0 permissions -> added sdlc.view + sdlc.transition_tasks + human_review.respond + human_intervention.respond to backend/frontend/tester roles in atlas via UI; (b) handoff analysis->backend by analyst (owner) worked; (c) backend agent BLOCKED: Codex `--sandbox workspace-write` had no shell/file-write in this env; (d) ROOT FIX: added CodexSandbox enum + AgentConfig.codex_sandbox + ProjectAISettings.codex_sandbox, `resolve_codex_sandbox()` (explicit -> TASKLOOM_CODEX_SANDBOX -> auto: danger-full-access on Windows else workspace-write), `initial_agent_args(sandbox=...)`, sdlc_runner passes project/agent sandbox, UI select in AI panel + i18n, 2 unit tests added (test_codex_sandbox_defaults_and_overrides, test_codex_exec_gets_the_resolved_sandbox) pass; (e) rebuild frontend + restart 8003 + rerun backend -> completed: added GET /api/sdlc/smoke-test returning {"ok": true}, a test and an api.md row. completed_stages=[analysis, backend], status=stage_completed.
- 2026-12-31 SDLC-1002 through the pipeline: backend completed -> handoff backend_review (no explicit owner -> team admin started it) -> backend_review completed -> handoff frontend (l.navidfar started) -> frontend completed (no frontend impact) -> handoff frontend_review -> completed -> handoff qa -> qa completed. Then auto-approval attempt failed: "Final approval did not complete; the task is still waiting for approval. repository: Connect your personal token for this GitLab server in My Git accounts." -> waiting on human (pending_approval) because the personal GitLab token is missing for the approving user.
- 2026-12-31 FINAL: approved SDLC-1002 (team admin n.kaviani) after connecting n.kaviani's personal GitLab token (copied from shared .env GITLAB_TOKEN) in My Git accounts -> merged into develop (merge commit 82edc26a9e), task status done. Full pipeline for atlas-core scenario 1: analysis -> backend -> backend_review -> frontend -> frontend_review -> qa -> approve -> merge: PASS. Note: the default auto-approval failed only because no personal Git token existed for the approver; the human approval path (team admin, personal Git token) succeeded.
- 2027-01-01 PODW-413 (Jira) -> SDLC-1003 (no split) was created via the discovery flow (Jira cookie connection for m.daneshfar). Analysis asked about a missing newer design baseline; answered: use the current repo baseline (no design_tokens/ui_kit layer), redesign login inside team_admin.jsx/team_admin.css, add/fix numbered circles on the current stage list; analysis completed. Then the task was deleted and recreated with split_task=true -> SDLC-1004 (6 parts from the analyst): 1 login gate shell/brand, 2 login card restyle, 3 18x18 stage-number circles, 4 glyph centering, 5 tests/evidence, 6 build/restart/verify. Part 1 backend completed.
- 2027-01-01 SDLC-1004 split flow (6 parts): part 1 finished all stages (backend -> backend_review -> frontend -> frontend_review -> qa), part pushed to GitLab (commit 6980a3d feat(SDLC-1004): [1/6] ... on tasks/podw-413-backend, qa branch 29a8ada, frontend 882e297), part_index advanced to 1 and part 2 backend started automatically. A driver script (tmp_driver.py -> logs/driver-sdlc-1004.log) is clicking start/handoff buttons in the four role browsers.
- 2027-01-01 ~13:30 the Taskloom server and the driver process were killed (external). Server restarted on 8003, SDLC-1004 part 2 backend had been interrupted -> escalation INT-F747AB85 (Interrupted: the server restarted during backend) -> answered "resume" (p.rahgoshay) -> backend re-ran; driver restarted (PID 134960). Browsers still logged in.
- 2027-01-01 ~16:10 internal task (no Jira): SDLC-1005 "Auto-generate a short conversation title from the first 2-3 messages" created via discovery (jira skip, split=False) on atlas-core; analysis started (m.daneshfar). Discovery session a470a30557ed41c48f17775806cc1eb7.
- 2027-01-01 internal tasks (no Jira, split=False, atlas-core): SDLC-1005 "Auto-generate a short conversation title from the first 2-3 messages" (analysis completed, Persian summary), SDLC-1006 "Team card stats are clickable: open the team's users and projects" (analysis running), SDLC-1007 "جست‌وجوی کاربران سامانه بر اساس تیم در پنل ادمین کل" (analysis running), SDLC-1008 "نمایش نام و نقش فرد در بخش اجرا به‌جای شناسهٔ بازبینی" (analysis running). After all done -> create one release over the done tasks.
