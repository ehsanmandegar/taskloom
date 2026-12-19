# نمایهٔ مسیرهای HTTP

[فهرست کتاب](README.md) · 200 تعریف در main.py و accounts.py. ستون آخر مدل صریح response_model را نشان می‌دهد. خط تیره یعنی مدل در دکوراتور تعیین نشده است.


## admin

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/admin/permissions` | [admin_permissions](../../backend/app/accounts.py#L1448) | `—` |
| GET | `/api/admin/teams` | [admin_list_teams](../../backend/app/accounts.py#L1513) | `—` |
| POST | `/api/admin/teams` | [admin_create_team](../../backend/app/accounts.py#L1518) | `—` |
| POST | `/api/admin/teams/{team_id}/owner` | [admin_set_owner](../../backend/app/accounts.py#L1534) | `—` |
| GET | `/api/admin/users` | [admin_list_users](../../backend/app/accounts.py#L1453) | `—` |
| POST | `/api/admin/users` | [admin_create_user](../../backend/app/accounts.py#L1468) | `—` |
| PATCH | `/api/admin/users/{user_id}` | [admin_update_user](../../backend/app/accounts.py#L1480) | `—` |
| POST | `/api/admin/users/{user_id}/password` | [admin_reset_password](../../backend/app/accounts.py#L1499) | `—` |

## agent

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| POST | `/api/agent/chat` | [agent_chat](../../backend/app/main.py#L3792) | `—` |

## agents

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/agents/{agent_type}/status` | [selected_agent_status](../../backend/app/main.py#L484) | `—` |

## ai

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/ai/providers` | [get_ai_providers](../../backend/app/main.py#L2890) | `—` |
| GET | `/api/ai/providers` | [get_ai_providers](../../backend/app/main.py#L3388) | `—` |
| GET | `/api/ai/providers/{provider_id}/models` | [get_provider_models](../../backend/app/main.py#L2936) | `—` |
| GET | `/api/ai/providers/{provider_id}/models` | [get_provider_models](../../backend/app/main.py#L3756) | `—` |
| POST | `/api/ai/providers/{provider_id}/refresh` | [refresh_provider_models](../../backend/app/main.py#L2949) | `—` |
| POST | `/api/ai/providers/{provider_id}/refresh` | [refresh_provider_models](../../backend/app/main.py#L3777) | `—` |
| GET | `/api/ai/providers/{provider_id}/status` | [get_provider_status](../../backend/app/main.py#L2901) | `—` |
| GET | `/api/ai/providers/{provider_id}/status` | [get_provider_status](../../backend/app/main.py#L3414) | `—` |

## auth

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| POST | `/api/auth/change-password` | [change_password](../../backend/app/accounts.py#L1433) | `—` |
| POST | `/api/auth/login` | [login](../../backend/app/accounts.py#L1402) | `—` |
| POST | `/api/auth/logout` | [logout](../../backend/app/accounts.py#L1425) | `—` |
| GET | `/api/auth/me` | [me](../../backend/app/accounts.py#L1420) | `—` |

## branches

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/branches` | [list_branches](../../backend/app/main.py#L537) | `—` |
| POST | `/api/branches/switch` | [switch_branch](../../backend/app/main.py#L592) | `—` |

## codex

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/codex/status` | [codex_status](../../backend/app/main.py#L476) | `—` |

## defaults

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/defaults` | [defaults](../../backend/app/main.py#L492) | `ProjectDefaults` |

## execution

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/execution/combo-models` | [get_execution_combos](../../backend/app/main.py#L3001) | `—` |
| POST | `/api/execution/combos/{combo_id}/apply` | [apply_execution_combo](../../backend/app/main.py#L3018) | `—` |
| POST | `/api/execution/preview` | [preview_execution_config](../../backend/app/main.py#L3226) | `—` |
| GET | `/api/execution/profiles` | [get_execution_profiles](../../backend/app/main.py#L3271) | `—` |
| GET | `/api/execution/profiles/{profile_id}` | [get_execution_profile](../../backend/app/main.py#L3302) | `—` |
| POST | `/api/execution/profiles/{profile_id}/apply` | [apply_execution_profile](../../backend/app/main.py#L3329) | `—` |
| GET | `/api/execution/providers/{provider_id}/runtimes` | [get_runtimes_for_provider](../../backend/app/main.py#L3132) | `—` |
| POST | `/api/execution/resolve` | [resolve_execution_config](../../backend/app/main.py#L3169) | `—` |
| GET | `/api/execution/runtimes` | [get_runtimes](../../backend/app/main.py#L2969) | `—` |
| GET | `/api/execution/runtimes/{runtime_id}` | [get_runtime_info](../../backend/app/main.py#L3073) | `—` |
| GET | `/api/execution/runtimes/{runtime_id}/validate` | [validate_runtime](../../backend/app/main.py#L3107) | `—` |

## health

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/health` | [health](../../backend/app/main.py#L471) | `—` |

## integrations

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| DELETE | `/api/integrations/github` | [delete_github_connection](../../backend/app/main.py#L1910) | `—` |
| GET | `/api/integrations/github` | [github_connection_status](../../backend/app/main.py#L1897) | `—` |
| PUT | `/api/integrations/github` | [save_github_connection](../../backend/app/main.py#L1902) | `—` |
| DELETE | `/api/integrations/gitlab` | [delete_gitlab_connection](../../backend/app/main.py#L1887) | `—` |
| GET | `/api/integrations/gitlab` | [gitlab_connection_status](../../backend/app/main.py#L1877) | `—` |
| PUT | `/api/integrations/gitlab` | [save_gitlab_connection](../../backend/app/main.py#L1882) | `—` |
| GET | `/api/integrations/gitlab/projects` | [gitlab_projects](../../backend/app/main.py#L1916) | `—` |
| GET | `/api/integrations/gitlab/projects/{project_id}/branches` | [gitlab_branches](../../backend/app/main.py#L1921) | `—` |
| DELETE | `/api/integrations/jira` | [delete_jira_connection](../../backend/app/main.py#L1951) | `—` |
| GET | `/api/integrations/jira` | [jira_connection_status](../../backend/app/main.py#L1936) | `—` |
| PUT | `/api/integrations/jira` | [save_jira_connection](../../backend/app/main.py#L1941) | `—` |
| GET | `/api/integrations/jira/issues` | [jira_issues](../../backend/app/main.py#L1972) | `—` |
| GET | `/api/integrations/jira/issues/{key}` | [jira_issue](../../backend/app/main.py#L1985) | `—` |
| GET | `/api/integrations/jira/projects` | [jira_projects](../../backend/app/main.py#L1956) | `—` |
| GET | `/api/integrations/jira/projects/{project_key}/issue-types` | [jira_issue_types](../../backend/app/main.py#L1964) | `—` |

## mcp

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/mcp/servers` | [list_available_mcp_servers](../../backend/app/main.py#L4135) | `—` |
| GET | `/api/mcp/servers/{server_name}` | [get_mcp_server_info](../../backend/app/main.py#L4140) | `—` |

## ollama

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/ollama/connection` | [check_ollama_connection](../../backend/app/main.py#L2752) | `—` |
| GET | `/api/ollama/models` | [get_ollama_models](../../backend/app/main.py#L2741) | `—` |
| GET | `/api/ollama/models/{model_name}` | [get_ollama_model_info](../../backend/app/main.py#L2763) | `—` |

## profiles

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/profiles` | [list_profiles](../../backend/app/main.py#L532) | `list[ProjectProfile]` |
| DELETE | `/api/profiles/{name}` | [delete_profile](../../backend/app/main.py#L630) | `—` |
| PUT | `/api/profiles/{name}` | [put_profile](../../backend/app/main.py#L620) | `ProjectProfile` |

## project-creation

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| POST | `/api/project-creation/cancel/{session_id}` | [cancel_creation](../../backend/app/main.py#L3700) | `—` |
| POST | `/api/project-creation/conversations` | [start_conversation](../../backend/app/main.py#L3459) | `ConversationResponse` |
| GET | `/api/project-creation/conversations/{session_id}` | [get_conversation](../../backend/app/main.py#L3525) | `ConversationResponse` |
| POST | `/api/project-creation/conversations/{session_id}/messages` | [send_message](../../backend/app/main.py#L3494) | `ConversationResponse` |
| PUT | `/api/project-creation/conversations/{session_id}/specification` | [update_specification](../../backend/app/main.py#L3546) | `—` |
| POST | `/api/project-creation/create` | [create_project_from_conversation](../../backend/app/main.py#L3595) | `—` |
| GET | `/api/project-creation/progress/{session_id}` | [get_creation_progress](../../backend/app/main.py#L3629) | `—` |
| GET | `/api/project-creation/progress/{session_id}/stream` | [stream_creation_progress](../../backend/app/main.py#L3677) | `—` |
| GET | `/api/project-creation/technologies` | [get_technologies](../../backend/app/main.py#L3568) | `—` |
| GET | `/api/project-creation/technologies/{stage}` | [get_stage_technologies](../../backend/app/main.py#L3581) | `—` |
| GET | `/api/project-creation/templates` | [get_scaffolding_templates](../../backend/app/main.py#L3717) | `—` |
| GET | `/api/project-creation/templates/{technology}/{stage}` | [get_template_info](../../backend/app/main.py#L3737) | `—` |

## releases

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/releases` | [list_releases](../../backend/app/main.py#L4054) | `—` |
| POST | `/api/releases` | [create_release](../../backend/app/main.py#L4063) | `—` |
| GET | `/api/releases/by-task/{task_id}` | [releases_of_task](../../backend/app/main.py#L4048) | `—` |
| GET | `/api/releases/eligible-tasks` | [list_release_tasks](../../backend/app/main.py#L4035) | `—` |
| GET | `/api/releases/repositories` | [list_release_repositories](../../backend/app/main.py#L4029) | `—` |
| GET | `/api/releases/{release_id}` | [get_release](../../backend/app/main.py#L4074) | `—` |
| POST | `/api/releases/{release_id}/approve` | [approve_release](../../backend/app/main.py#L4088) | `—` |
| POST | `/api/releases/{release_id}/cancel` | [cancel_release](../../backend/app/main.py#L4107) | `—` |
| POST | `/api/releases/{release_id}/rebuild` | [rebuild_release](../../backend/app/main.py#L4101) | `—` |
| POST | `/api/releases/{release_id}/retry` | [retry_release](../../backend/app/main.py#L4095) | `—` |
| POST | `/api/releases/{release_id}/start` | [start_release](../../backend/app/main.py#L4079) | `—` |

## role-knowledge

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/role-knowledge` | [get_role_knowledge](../../backend/app/main.py#L398) | `RoleKnowledgeSettings` |
| PUT | `/api/role-knowledge` | [put_role_knowledge](../../backend/app/main.py#L403) | `RoleKnowledgeSettings` |

## sdlc

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| POST | `/api/sdlc/agent-settings/{stage}/suggestions` | [suggest_agent_settings](../../backend/app/main.py#L1304) | `—` |
| GET | `/api/sdlc/human-inbox/pending` | [list_pending_human_interventions](../../backend/app/main.py#L2541) | `list[HumanIntervention]` |
| POST | `/api/sdlc/human-intervention` | [create_human_intervention_request](../../backend/app/main.py#L2482) | `dict` |
| POST | `/api/sdlc/human-intervention/{intervention_id}/respond` | [respond_to_human_intervention](../../backend/app/main.py#L2501) | `dict` |
| GET | `/api/sdlc/metrics` | [sdlc_metrics](../../backend/app/main.py#L2252) | `—` |
| POST | `/api/sdlc/project-builder` | [build_sdlc_project](../../backend/app/main.py#L1288) | `—` |
| GET | `/api/sdlc/projects` | [list_sdlc_projects](../../backend/app/main.py#L1278) | `list[SDLCProjectConfig]` |
| POST | `/api/sdlc/projects` | [create_sdlc_project](../../backend/app/main.py#L1350) | `SDLCProjectConfig` |
| DELETE | `/api/sdlc/projects/{project_id}` | [delete_sdlc_project](../../backend/app/main.py#L1399) | `—` |
| GET | `/api/sdlc/projects/{project_id}` | [get_sdlc_project](../../backend/app/main.py#L1340) | `SDLCProjectConfig` |
| PUT | `/api/sdlc/projects/{project_id}` | [update_sdlc_project](../../backend/app/main.py#L1367) | `SDLCProjectConfig` |
| POST | `/api/sdlc/projects/{project_id}/agents/{agent}/repository/prepare` | [prepare_stage_repository](../../backend/app/main.py#L2443) | `—` |
| GET | `/api/sdlc/projects/{project_id}/agents/{stage}/run` | [stage_run_status](../../backend/app/main.py#L1539) | `—` |
| GET | `/api/sdlc/projects/{project_id}/agents/{stage}/run-guide` | [get_run_guides](../../backend/app/main.py#L1472) | `—` |
| PUT | `/api/sdlc/projects/{project_id}/agents/{stage}/run-guide/{mode}` | [save_run_guide](../../backend/app/main.py#L1480) | `—` |
| POST | `/api/sdlc/projects/{project_id}/agents/{stage}/run/start` | [start_stage_run](../../backend/app/main.py#L1497) | `—` |
| POST | `/api/sdlc/projects/{project_id}/agents/{stage}/run/stop` | [stop_stage_run](../../backend/app/main.py#L1533) | `—` |
| GET | `/api/sdlc/projects/{project_id}/agents/{stage}/workspace` | [stage_workspace](../../backend/app/main.py#L1436) | `—` |
| POST | `/api/sdlc/projects/{project_id}/agents/{stage}/workspace/open` | [open_stage_workspace](../../backend/app/main.py#L1447) | `—` |
| GET | `/api/sdlc/projects/{project_id}/ai-settings` | [get_project_ai_settings](../../backend/app/main.py#L3869) | `—` |
| PUT | `/api/sdlc/projects/{project_id}/ai-settings` | [update_project_ai_settings](../../backend/app/main.py#L3879) | `—` |
| GET | `/api/sdlc/projects/{project_id}/default-workflow` | [get_default_workflow](../../backend/app/main.py#L2728) | `list[str]` |
| GET | `/api/sdlc/projects/{project_id}/model-settings` | [get_project_model_settings](../../backend/app/main.py#L2778) | `—` |
| PUT | `/api/sdlc/projects/{project_id}/model-settings` | [update_project_model_settings](../../backend/app/main.py#L2805) | `—` |
| GET | `/api/sdlc/projects/{project_id}/run` | [sdlc_run_overview](../../backend/app/main.py#L1490) | `—` |
| GET | `/api/sdlc/projects/{project_id}/stage-config/{stage}` | [get_stage_provider_config](../../backend/app/main.py#L3913) | `—` |
| GET | `/api/sdlc/projects/{project_id}/stage-model/{stage}` | [get_stage_model](../../backend/app/main.py#L2847) | `—` |
| GET | `/api/sdlc/projects/{project_id}/stages/{stage}/mcp` | [get_stage_mcp_config](../../backend/app/main.py#L4148) | `—` |
| PUT | `/api/sdlc/projects/{project_id}/stages/{stage}/mcp` | [update_stage_mcp_config](../../backend/app/main.py#L4166) | `—` |
| DELETE | `/api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}` | [remove_mcp_server_from_stage](../../backend/app/main.py#L4243) | `—` |
| POST | `/api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}` | [add_mcp_server_to_stage](../../backend/app/main.py#L4195) | `—` |
| GET | `/api/sdlc/projects/{project_id}/tasks/count` | [count_sdlc_project_tasks](../../backend/app/main.py#L1392) | `—` |
| GET | `/api/sdlc/review-members` | [list_review_members](../../backend/app/main.py#L1767) | `—` |
| POST | `/api/sdlc/review-members` | [create_review_member](../../backend/app/main.py#L1772) | `—` |
| GET | `/api/sdlc/reviews` | [list_stage_reviews](../../backend/app/main.py#L1807) | `—` |
| GET | `/api/sdlc/stages` | [list_shared_stages](../../backend/app/main.py#L1262) | `—` |
| POST | `/api/sdlc/stages` | [create_shared_stage](../../backend/app/main.py#L1267) | `—` |
| GET | `/api/sdlc/tasks` | [list_sdlc_tasks](../../backend/app/main.py#L1565) | `list[SDLCTask]` |
| POST | `/api/sdlc/tasks` | [create_sdlc_task](../../backend/app/main.py#L1589) | `SDLCTask` |
| DELETE | `/api/sdlc/tasks/{task_id}` | [delete_sdlc_task](../../backend/app/main.py#L1545) | `—` |
| GET | `/api/sdlc/tasks/{task_id}` | [get_sdlc_task](../../backend/app/main.py#L1579) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/analyst-final-review` | [submit_analyst_final_review](../../backend/app/main.py#L2628) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/approve` | [approve_sdlc_task](../../backend/app/main.py#L2196) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/backend-review` | [submit_backend_review](../../backend/app/main.py#L2558) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/frontend-review` | [submit_frontend_review](../../backend/app/main.py#L2576) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/github/commit-push` | [github_commit_push](../../backend/app/main.py#L2391) | `—` |
| POST | `/api/sdlc/tasks/{task_id}/github/create-pr` | [github_create_pr](../../backend/app/main.py#L2412) | `—` |
| POST | `/api/sdlc/tasks/{task_id}/github/validate` | [validate_github](../../backend/app/main.py#L2374) | `—` |
| POST | `/api/sdlc/tasks/{task_id}/po-approval` | [submit_po_decision](../../backend/app/main.py#L2651) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/qa-review` | [submit_qa_review](../../backend/app/main.py#L2594) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/release-ready` | [mark_task_release_ready](../../backend/app/main.py#L2691) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/reviews/{review_id}` | [decide_stage_review](../../backend/app/main.py#L1832) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/send-back` | [send_back_sdlc_task](../../backend/app/main.py#L1714) | `SDLCTask` |
| POST | `/api/sdlc/tasks/{task_id}/transition` | [transition_sdlc_task](../../backend/app/main.py#L1667) | `SDLCTask` |
| GET | `/api/sdlc/tasks/{task_id}/workflow-status` | [get_workflow_status](../../backend/app/main.py#L2707) | `dict` |

## task-discovery

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/task-discovery/projects/{project_id}/sources` | [get_discovery_project_sources](../../backend/app/main.py#L2001) | `—` |
| POST | `/api/task-discovery/sessions` | [create_discovery_session](../../backend/app/main.py#L1993) | `TaskDiscoverySession` |
| GET | `/api/task-discovery/sessions/{session_id}` | [get_discovery_session](../../backend/app/main.py#L2009) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/approve` | [approve_discovery_task](../../backend/app/main.py#L2081) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/chat` | [chat_with_discovery_analyst](../../backend/app/main.py#L2057) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/chat/start` | [start_discovery_chat](../../backend/app/main.py#L2049) | `TaskDiscoverySession` |
| PUT | `/api/task-discovery/sessions/{session_id}/draft` | [update_discovery_draft](../../backend/app/main.py#L2073) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/final` | [finalize_discovery_task](../../backend/app/main.py#L2065) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/jira/new` | [create_discovery_jira_issue](../../backend/app/main.py#L2025) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/jira/select` | [select_discovery_jira_issue](../../backend/app/main.py#L2017) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/jira/skip` | [skip_discovery_jira](../../backend/app/main.py#L2033) | `TaskDiscoverySession` |
| POST | `/api/task-discovery/sessions/{session_id}/runner` | [select_discovery_runner](../../backend/app/main.py#L2041) | `TaskDiscoverySession` |

## tasks

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/tasks` | [list_tasks](../../backend/app/main.py#L515) | `list[TaskState]` |
| POST | `/api/tasks` | [create_task](../../backend/app/main.py#L639) | `TaskState` |
| DELETE | `/api/tasks/{run_id}` | [delete_task](../../backend/app/main.py#L1045) | `—` |
| GET | `/api/tasks/{run_id}` | [task_status](../../backend/app/main.py#L997) | `TaskState` |
| PATCH | `/api/tasks/{run_id}` | [rename_task](../../backend/app/main.py#L1002) | `TaskState` |
| POST | `/api/tasks/{run_id}/approve` | [approve_task](../../backend/app/main.py#L2292) | `TaskState` |
| POST | `/api/tasks/{run_id}/commit` | [commit](../../backend/app/main.py#L1157) | `—` |
| POST | `/api/tasks/{run_id}/commit-message` | [suggest_commit_message](../../backend/app/main.py#L1169) | `—` |
| GET | `/api/tasks/{run_id}/events` | [task_events](../../backend/app/main.py#L1061) | `—` |
| POST | `/api/tasks/{run_id}/merge-request` | [merge_request](../../backend/app/main.py#L1189) | `—` |
| POST | `/api/tasks/{run_id}/messages` | [send_message](../../backend/app/main.py#L1087) | `TaskState` |
| POST | `/api/tasks/{run_id}/push` | [push](../../backend/app/main.py#L1178) | `—` |
| PATCH | `/api/tasks/{run_id}/role` | [set_task_role](../../backend/app/main.py#L1036) | `TaskState` |
| PATCH | `/api/tasks/{run_id}/share` | [share_task](../../backend/app/main.py#L1011) | `TaskState` |
| POST | `/api/tasks/{run_id}/stop` | [stop_task](../../backend/app/main.py#L1136) | `TaskState` |
| POST | `/api/tasks/{run_id}/todos` | [add_todo](../../backend/app/main.py#L1095) | `TaskState` |
| DELETE | `/api/tasks/{run_id}/todos/{todo_id}` | [delete_todo](../../backend/app/main.py#L1113) | `TaskState` |
| POST | `/api/tasks/{run_id}/todos/{todo_id}/send` | [send_todo](../../backend/app/main.py#L1124) | `TaskState` |

## team

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/team` | [list_admin_teams](../../backend/app/accounts.py#L1556) | `—` |
| GET | `/api/team/{team_id}` | [team_details](../../backend/app/accounts.py#L1562) | `—` |
| PATCH | `/api/team/{team_id}` | [patch_team](../../backend/app/accounts.py#L1572) | `—` |
| GET | `/api/team/{team_id}/assignments` | [team_assignments](../../backend/app/accounts.py#L1762) | `—` |
| POST | `/api/team/{team_id}/assignments` | [create_team_assignment](../../backend/app/accounts.py#L1768) | `—` |
| DELETE | `/api/team/{team_id}/assignments/{assignment_id}` | [delete_team_assignment](../../backend/app/accounts.py#L1778) | `—` |
| GET | `/api/team/{team_id}/audit` | [team_audit](../../backend/app/accounts.py#L1811) | `—` |
| GET | `/api/team/{team_id}/members` | [team_members](../../backend/app/accounts.py#L1587) | `—` |
| POST | `/api/team/{team_id}/members` | [create_team_member](../../backend/app/accounts.py#L1630) | `—` |
| PATCH | `/api/team/{team_id}/members/{user_id}` | [patch_team_member](../../backend/app/accounts.py#L1673) | `—` |
| POST | `/api/team/{team_id}/members/{user_id}/password` | [team_reset_password](../../backend/app/accounts.py#L1700) | `—` |
| GET | `/api/team/{team_id}/permissions` | [team_permissions](../../backend/app/accounts.py#L1581) | `—` |
| GET | `/api/team/{team_id}/projects` | [team_projects](../../backend/app/accounts.py#L1786) | `—` |
| POST | `/api/team/{team_id}/projects` | [link_team_project](../../backend/app/accounts.py#L1792) | `—` |
| DELETE | `/api/team/{team_id}/projects/{project_id}` | [unlink_team_project](../../backend/app/accounts.py#L1803) | `—` |
| GET | `/api/team/{team_id}/roles` | [team_roles](../../backend/app/accounts.py#L1721) | `—` |
| POST | `/api/team/{team_id}/roles` | [create_team_role](../../backend/app/accounts.py#L1728) | `—` |
| DELETE | `/api/team/{team_id}/roles/{role_id}` | [delete_team_role](../../backend/app/accounts.py#L1754) | `—` |
| PUT | `/api/team/{team_id}/roles/{role_id}/permissions` | [set_team_role_permissions](../../backend/app/accounts.py#L1738) | `—` |
| GET | `/api/team/{team_id}/user-options` | [team_user_options](../../backend/app/accounts.py#L1599) | `—` |

## test-setup

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| POST | `/api/test-setup` | [run_manual_test_setup](../../backend/app/main.py#L702) | `—` |

## workspace-root

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/workspace-root` | [get_workspace_root](../../backend/app/main.py#L501) | `—` |
| PUT | `/api/workspace-root` | [put_workspace_root](../../backend/app/main.py#L506) | `—` |

## workspace

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/api/workspace/changes` | [project_git_changes](../../backend/app/main.py#L574) | `—` |
| GET | `/api/workspace/diff` | [project_file_diff](../../backend/app/main.py#L584) | `—` |
| GET | `/api/workspace/file` | [project_file](../../backend/app/main.py#L554) | `—` |
| GET | `/api/workspace/raw` | [project_raw_file](../../backend/app/main.py#L562) | `—` |
| GET | `/api/workspace/tree` | [project_file_tree](../../backend/app/main.py#L545) | `—` |

## UI

| روش | مسیر | تابع | مدل پاسخ |
|---|---|---|---|
| GET | `/{path:path}` | [spa](../../backend/app/main.py#L4124) | `—` |
