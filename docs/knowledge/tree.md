# درخت پروژه

[فهرست کتاب](README.md) · [نمایهٔ API](api.md)

فایل‌های مرجع و کد موجود در فضای کار، به تفکیک پوشه. داده‌های زمان اجرا در data و backend/data، وابستگی‌ها، کش‌ها و فایل‌های آزمایشی موقت از درخت کنار گذاشته شده‌اند. [ابزارهای مهاجرت زبان](../../frontend/scripts/i18n-migration/) جداگانه بایگانی شده‌اند.

## [backend](../../backend/)

<details>
<summary>نمایش شاخهٔ backend</summary>

```text
backend/
├── app/
│   ├── scaffolding/
│   │   ├── __init__.py
│   │   ├── scaffolder.py
│   │   └── template_registry.py
│   ├── __init__.py
│   ├── accounts.py
│   ├── agent_settings_suggestions.py
│   ├── avalai_runtime_adapter.py
│   ├── claude_runtime_adapter.py
│   ├── codex_runtime_adapter.py
│   ├── config.py
│   ├── config_resolver.py
│   ├── db.py
│   ├── execution_combos.py
│   ├── execution_manager.py
│   ├── execution_profiles.py
│   ├── file_lock.py
│   ├── git_flow.py
│   ├── github_integration.py
│   ├── gitlab_integration.py
│   ├── guide_mcp.py
│   ├── hermes_runtime_adapter.py
│   ├── jira_integration.py
│   ├── main.py
│   ├── model_registry.py
│   ├── models.py
│   ├── native_agent_runtime.py
│   ├── ollama_runtime_adapter.py
│   ├── opencode_runtime_adapter.py
│   ├── paths.py
│   ├── process_tools.py
│   ├── project_builder.py
│   ├── project_conversation.py
│   ├── project_creation_models.py
│   ├── project_orchestration.py
│   ├── provider_registry.py
│   ├── providers.py
│   ├── releases.py
│   ├── review_members.py
│   ├── run_guides.py
│   ├── run_processes.py
│   ├── runtime_adapter.py
│   ├── runtime_registry.py
│   ├── sdlc_git.py
│   ├── sdlc_policy.py
│   ├── sdlc_runner.py
│   ├── secret_store.py
│   ├── services.py
│   ├── stage_catalog.py
│   ├── stage_mcp_manager.py
│   ├── task_discovery.py
│   ├── technology_registry.py
│   └── workspace_launcher.py
├── assets/
│   └── taskloom.ico
├── docs/
│   ├── architecture.md
│   ├── development-guide.md
│   └── testing-guide.md
├── scripts/
│   ├── create_roles_table.sql
│   ├── create_taskloom_schema.sql
│   ├── import_taskloom_data.py
│   ├── import_taskloom_state.py
│   └── test_taskloom_schema.sql
├── __init__.py
├── demo_create_project.py
└── README.md
```

</details>

## [docs](../../docs/)

<details>
<summary>نمایش شاخهٔ docs</summary>

```text
docs/
├── analysis/
│   ├── docs/
│   │   ├── architecture/
│   │   │   └── architecture.md
│   │   ├── decisions/
│   │   │   ├── ANALYSIS-REPOSITORY-STRATEGY.md
│   │   │   ├── IMPLEMENTATION-STATUS-REPOSITORY-STRATEGY.md
│   │   │   ├── REPOSITORY-STRATEGY-IMPLEMENTATION.md
│   │   │   ├── REPOSITORY-STRATEGY-SUMMARY.md
│   │   │   └── team-workflow-extension-implementation-summary.md
│   │   ├── graphify/
│   │   │   ├── .graphify_build_state.json
│   │   │   ├── .graphify_labels.json
│   │   │   ├── .graphify_labels.json.sig
│   │   │   ├── .graphify_labels.pending.json
│   │   │   ├── .graphify_root
│   │   │   ├── graph.html
│   │   │   ├── graph.json
│   │   │   ├── GRAPH_REPORT.md
│   │   │   └── manifest.json
│   │   ├── specifications/
│   │   │   ├── api.md
│   │   │   ├── multi-model-ai-guide.md
│   │   │   └── per-stage-model-configuration.md
│   │   ├── workflows/
│   │   │   ├── design-and-automation.md
│   │   │   └── git-release-flow.md
│   │   ├── ai-execution-audit.md
│   │   ├── AI-EXECUTION-INDEX.md
│   │   ├── architecture-diagram.md
│   │   ├── implementation-roadmap.md
│   │   ├── known-issues.md
│   │   ├── README.md
│   │   ├── sdlc-platform-guide.md
│   │   └── team-workflow-prompt.md
│   └── README.md
├── examples/
│   ├── example-multi-model-config.json
│   ├── example_mcp_setup.py
│   └── mcp-config.example.toml
├── guides/
│   ├── 04-taskloom-project-contract.md
│   ├── AI-EXECUTION-SYSTEM-OVERVIEW.md
│   ├── AVALAI-GUIDE-FA.md
│   ├── AVALAI-README.md
│   ├── BROWSER_TEST_COMPLETE_GUIDE.md
│   ├── create_task.md
│   ├── LIVE_UI_GUIDE.md
│   ├── MCP_FEATURE_SUMMARY_FA.md
│   ├── QUICK-REFERENCE.md
│   ├── QUICK_START.md
│   ├── RUNTIME_STATUS_MODAL.md
│   ├── SCAFFOLDING_SYSTEM.md
│   ├── STAGE-OVERRIDE-UNIFICATION.md
│   ├── STAGE_MCP_GUIDE.md
│   ├── test_combo_ui.md
│   └── TEST_UI_GUIDE.md
├── history/
│   ├── AI-EXECUTION-REFACTOR-AUDIT.md
│   ├── AVALAI-INTEGRATION-CHANGELOG.md
│   ├── CHANGELOG_PROJECT_CREATION.md
│   ├── IMPLEMENTATION-CHECKLIST.md
│   ├── IMPLEMENTATION_STATUS.md
│   ├── MIGRATION-PLAN.md
│   ├── NEXT-STEPS-REPOSITORY-STRATEGY.md
│   ├── NEXT_STEPS.md
│   ├── RESTRUCTURING-REPORT.md
│   ├── TASKLOOM_PROJECT_CREATION_IMPLEMENTATION.md
│   └── TASKLOOM_TEST_IMPLEMENTATION.md
├── knowledge/
│   ├── analysis/
│   │   └── README.md
│   ├── backend/
│   │   └── README.md
│   ├── delivery/
│   │   └── README.md
│   ├── execution/
│   │   └── README.md
│   ├── frontend/
│   │   └── README.md
│   ├── n8n/
│   │   └── README.md
│   ├── operations/
│   │   └── README.md
│   ├── qa/
│   │   └── README.md
│   ├── api.md
│   ├── README.md
│   └── tree.md
├── my_problem/
│   └── elements.md
├── n8n/
│   └── README.md
├── qa/
│   ├── docs/
│   │   └── testing-strategy.md
│   └── README.md
├── screenshots/
│   ├── 01_swagger_ui.png
│   ├── 02_ollama_models.png
│   ├── 03_project_created.png
│   ├── 04_task_created.png
│   ├── 05_analysis_completed.png
│   ├── 05_backend_completed.png
│   ├── 05_n8n_completed.png
│   ├── browser_test_screenshot.png
│   ├── mcp_servers_screenshot.png
│   └── project_data_screenshot.png
├── accounts-and-rbac.md
├── gitlab-integration.md
├── README.md
├── review.md
├── runtime-adapter-architecture.md
├── shared-postgresql.md
└── shared-workflow-stages.md
```

</details>

## [frontend](../../frontend/)

<details>
<summary>نمایش شاخهٔ frontend</summary>

```text
frontend/
├── docs/
│   ├── CONVERSION_COMPLETE.md
│   ├── development-guide.md
│   ├── I18N_CONVERSION_STATUS.md
│   ├── I18N_MIGRATION_GUIDE.md
│   └── ui-map.md
├── examples/
│   └── intro-website/
│       ├── src/
│       │   ├── main.js
│       │   └── style.css
│       ├── .eslintrc.json
│       ├── .prettierrc
│       ├── index.html
│       ├── package.json
│       ├── README.md
│       └── vite.config.js
├── scripts/
│   └── tokenize_css.py
├── src/
│   ├── agent_settings_fields.jsx
│   ├── agent_settings_fields.test.jsx
│   ├── ai_configuration.jsx
│   ├── ai_provider_config.jsx
│   ├── api_client.js
│   ├── api_client.test.jsx
│   ├── auth.js
│   ├── combo_management.jsx
│   ├── combo_selector.jsx
│   ├── config_viewer.css
│   ├── config_viewer.jsx
│   ├── config_viewer.test.jsx
│   ├── create_task.js
│   ├── create_task.jsx
│   ├── create_task.test.jsx
│   ├── dashboard.jsx
│   ├── design.css
│   ├── execution_config_panel.jsx
│   ├── git_tasks.js
│   ├── git_tasks.jsx
│   ├── git_tasks.test.js
│   ├── gitlab.js
│   ├── gitlab.jsx
│   ├── gitlab.test.js
│   ├── gitlab.test.jsx
│   ├── gitlab_branch_picker.jsx
│   ├── gitlab_branch_picker.test.jsx
│   ├── gitlab_project_picker.css
│   ├── i18n.ts
│   ├── info_hint.test.jsx
│   ├── language_selector.jsx
│   ├── main.jsx
│   ├── main.test.js
│   ├── markdown.jsx
│   ├── model_settings.jsx
│   ├── preview.js
│   ├── priority_select.jsx
│   ├── priority_select.test.jsx
│   ├── profile_selector.jsx
│   ├── profile_selector.test.jsx
│   ├── project_builder.js
│   ├── project_builder.jsx
│   ├── project_builder.test.js
│   ├── project_conversation.jsx
│   ├── project_creation_progress.jsx
│   ├── project_creation_review.jsx
│   ├── release_management.css
│   ├── release_management.jsx
│   ├── releases.js
│   ├── releases.test.js
│   ├── repository_strategy.jsx
│   ├── runtime_selector.jsx
│   ├── runtime_selector.test.jsx
│   ├── runtime_status.jsx
│   ├── runtime_status.test.jsx
│   ├── scrollbars.css
│   ├── sdlc_automation.js
│   ├── sdlc_automation.jsx
│   ├── sdlc_automation.test.js
│   ├── sdlc_dashboard.jsx
│   ├── sdlc_pipeline_view.jsx
│   ├── sdlc_roles.jsx
│   ├── sdlc_stats_summary.jsx
│   ├── sdlc_tabs.jsx
│   ├── selects.css
│   ├── stage_reviews.jsx
│   ├── stage_reviews.test.jsx
│   ├── styles.css
│   ├── team_admin.css
│   ├── team_admin.jsx
│   ├── team_admin_members.test.jsx
│   ├── technology_selector.jsx
│   ├── theme.js
│   ├── theme.test.js
│   ├── timer.js
│   ├── timer.test.js
│   ├── translation_context.jsx
│   ├── ui.jsx
│   ├── ui_tag.jsx
│   ├── workflow_flow.css
│   ├── workflow_flow.js
│   ├── workflow_flow.jsx
│   ├── workflow_flow.test.js
│   ├── workflow_flow.test.jsx
│   ├── workflow_stages.js
│   ├── workflow_stages.jsx
│   ├── workflow_stages.test.js
│   └── workflow_stages.test.jsx
├── index.html
├── package-lock.json
├── package.json
├── README.md
├── vite.config.js
└── vitest.config.js
```

</details>

## [tests](../../tests/)

<details>
<summary>نمایش شاخهٔ tests</summary>

```text
tests/
├── backend/
│   ├── conftest.py
│   ├── gitflow_helpers.py
│   ├── test_accounts.py
│   ├── test_agent_settings_suggestions.py
│   ├── test_api.py
│   ├── test_avalai_runtime.py
│   ├── test_cli_runtime_adapters.py
│   ├── test_codex_runtime_adapter.py
│   ├── test_command_stdin.py
│   ├── test_execution_integration.py
│   ├── test_execution_presets.py
│   ├── test_execution_preview.py
│   ├── test_git_flow.py
│   ├── test_github_integration.py
│   ├── test_gitlab_integration.py
│   ├── test_multi_provider.py
│   ├── test_native_agent_runtime.py
│   ├── test_packaging.py
│   ├── test_paths.py
│   ├── test_project_builder.py
│   ├── test_project_delete.py
│   ├── test_project_repository.py
│   ├── test_releases.py
│   ├── test_run_guides.py
│   ├── test_sdlc_approval.py
│   ├── test_sdlc_autonomy.py
│   ├── test_sdlc_autonomy_flow.py
│   ├── test_sdlc_consult.py
│   ├── test_sdlc_git.py
│   ├── test_sdlc_lifecycle.py
│   ├── test_sdlc_locking.py
│   ├── test_sdlc_recovery.py
│   ├── test_sdlc_runner.py
│   ├── test_sdlc_send_back.py
│   ├── test_secret_store.py
│   ├── test_stage_catalog.py
│   ├── test_task_conversations.py
│   ├── test_task_discovery.py
│   └── test_workspace_open.py
├── browser/
│   ├── selenium-tests/
│   │   ├── complete-workflow-selenium.py
│   │   ├── README_SELENIUM.md
│   │   └── requirements.txt
│   ├── taskloomtest/
│   │   └── screenshots/
│   │       ├── 01-homepage.png
│   │       ├── 02-after-click.png
│   │       ├── 03-typed-name.png
│   │       ├── 05-set-path.png
│   │       ├── 07-clicked-create.png
│   │       ├── 08-after-create.png
│   │       ├── 09-new-task.png
│   │       ├── 10-typed-task.png
│   │       ├── flow-01-dashboard.png
│   │       ├── flow-02-new-project-form.png
│   │       ├── flow-03-project-info-filled.png
│   │       ├── flow-04-sdlc-enabled.png
│   │       ├── sdlc-01-dashboard.png
│   │       ├── sdlc-02-projects-tab.png
│   │       ├── sdlc-03-new-project-form.png
│   │       ├── sdlc-06-new-task-form.png
│   │       ├── sdlc-09-pipeline-stages.png
│   │       ├── sdlc-10-agents.png
│   │       ├── sdlc-11-filter-found.png
│   │       └── sdlc-12-full-platform.png
│   ├── tests/
│   │   ├── api.spec.js
│   │   ├── app.spec.js
│   │   ├── complete-workflow.spec.js
│   │   ├── performance.spec.js
│   │   ├── real-user-test.spec.js
│   │   ├── sdlc-complete-flow.spec.js
│   │   ├── sdlc-platform-test.spec.js
│   │   └── ui-interaction.spec.js
│   ├── .github-workflows-example.yml
│   ├── .gitignore
│   ├── DIRECTORY_STRUCTURE.txt
│   ├── generate-report.js
│   ├── package.json
│   ├── playwright.config.js
│   ├── PROJECT_OVERVIEW.md
│   ├── QUICK_START.md
│   ├── README.md
│   ├── REAL_USER_TEST_GUIDE.md
│   ├── SDLC_COMPLETE_FLOW_TEST.md
│   ├── SDLC_PLATFORM_TEST_GUIDE.md
│   ├── SIMPLE_START.md
│   ├── TEST_RESULTS_SUMMARY.md
│   └── WORKFLOW_TEST_GUIDE_FA.md
├── manual/
│   ├── download_chromedriver.ps1
│   ├── download_edgedriver.ps1
│   ├── test_avalai_connection.py
│   ├── test_browser_api_only.py
│   ├── test_combo_implementation.py
│   ├── test_complete_workflow.py
│   ├── test_config_resolver.py
│   ├── test_e2e_flow.py
│   ├── test_full_workflow_visual.py
│   ├── test_phase2_integration.py
│   ├── test_providers.py
│   ├── test_runtime_adapters.py
│   ├── test_scaffolding.py
│   ├── test_ui_edge_browser.py
│   ├── test_ui_full_workflow.py
│   ├── test_ui_real_browser.py
│   ├── test_ui_simple.py
│   ├── validate_implementation.py
│   └── verify_phase2_complete.py
└── README.md
```

</details>

## فایل‌های ریشه

```text
├── .env.example
├── .gitignore
├── .graphifyignore
├── AGENT-GUIDE.md
├── build_exe.py
├── check_tasks.py
├── claude-ollama-settings.json
├── main.py
├── pyproject.toml
├── README.md
├── requirements.txt
├── start_all_services.ps1
├── TASKLOOM.bat
├── TASKLOOM.ps1
└── taskloom_live_ui.py
```
