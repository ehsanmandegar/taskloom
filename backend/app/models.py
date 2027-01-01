from enum import Enum
from pathlib import Path
from datetime import datetime, timezone
from typing import Literal
import re

from pydantic import BaseModel, Field, field_validator, model_serializer, model_validator

from .stage_catalog import BUILTIN_STAGES


class RunStatus(str, Enum):
    done = "done"  # final approval given and the branch merged into develop
    queued = "queued"
    running = "running"
    testing = "testing"
    stopped = "stopped"
    passed = "passed"
    failed = "failed"
    blocked = "blocked"


class McpFailureMode(str, Enum):
    blocked = "blocked"
    warning = "warning"


class McpStatus(str, Enum):
    not_configured = "not_configured"
    checking = "checking"
    ready = "ready"
    warning = "warning"
    blocked = "blocked"


class GitProvider(str, Enum):
    auto = "auto"
    gitlab = "gitlab"
    github = "github"


class AgentType(str, Enum):
    codex = "codex"
    claude = "claude"


class TaskRole(str, Enum):
    analyst = "analyst"
    developer = "developer"
    tester = "tester"
    product_owner = "product_owner"


class RoleKnowledgeSettings(BaseModel):
    analyst: str = Field(default="", max_length=2000)
    developer: str = Field(default="", max_length=2000)
    tester: str = Field(default="", max_length=2000)
    product_owner: str = Field(default="", max_length=2000)

    @field_validator("analyst", "developer", "tester", "product_owner")
    @classmethod
    def clean_path(cls, value: str) -> str:
        return value.strip()


def valid_branch_name(value: str) -> str:
    value = value.strip()
    invalid_part = any(part in {"", ".", ".."} for part in value.split("/"))
    if (
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]*", value)
        or invalid_part
        or ".." in value
        or value.endswith((".", "/", ".lock"))
    ):
        raise ValueError("Branch name contains characters or sequences Git does not allow")
    return value


class TaskRequest(BaseModel):
    project_path: str = Field(min_length=1)
    guide_paths: list[str] = Field(default_factory=list)
    task_id: str = Field(min_length=2, max_length=80)
    session_name: str | None = Field(default=None, max_length=120)
    request: str = Field(min_length=5, max_length=20_000)
    base_branch: str = Field(default="sandbox", min_length=1, max_length=240)  # informational: tasks always start from sandbox
    test_command: str | None = Field(default=None, max_length=500)
    test_working_directory: str | None = Field(default=None, max_length=500)
    test_setup_enabled: bool = False
    confirm_dirty_worktree: bool = False
    auto_commit: bool = False
    auto_generate_commit_message: bool = False
    auto_push: bool = False
    auto_merge_request: bool = False
    mcp_server_name: str | None = Field(default=None, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    mcp_failure_mode: McpFailureMode = McpFailureMode.warning
    git_provider: GitProvider = GitProvider.auto
    agent_type: AgentType = AgentType.codex
    role: TaskRole = TaskRole.analyst

    @field_validator("task_id")
    @classmethod
    def valid_task_id(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", value):
            raise ValueError("Task ID may only contain letters, numbers, dot, dash and underscore")
        return value

    @field_validator("session_name")
    @classmethod
    def clean_session_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("base_branch")
    @classmethod
    def clean_base_branch(cls, value: str) -> str:
        return valid_branch_name(value)

    @field_validator("test_working_directory")
    @classmethod
    def clean_test_working_directory(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class ProjectProfile(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    project_path: str = Field(min_length=1)
    guide_paths: list[str] = Field(default_factory=list)
    base_branch: str = Field(default="main", min_length=1, max_length=240)
    test_command: str | None = Field(default=None, max_length=500)
    test_working_directory: str | None = Field(default=None, max_length=500)
    test_setup_enabled: bool = False
    auto_commit: bool = False
    auto_generate_commit_message: bool = False
    auto_push: bool = False
    auto_merge_request: bool = False
    mcp_server_name: str | None = Field(default=None, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    mcp_failure_mode: McpFailureMode = McpFailureMode.warning
    git_provider: GitProvider = GitProvider.auto
    agent_type: AgentType = AgentType.codex

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Profile name cannot be empty")
        return value

    @field_validator("base_branch")
    @classmethod
    def clean_base_branch(cls, value: str) -> str:
        return valid_branch_name(value)

    @field_validator("test_working_directory")
    @classmethod
    def clean_test_working_directory(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class ProjectDefaults(BaseModel):
    project_path: str
    workspace_root: str = ""
    guide_paths: list[str] = Field(default_factory=list)
    base_branch: str = "main"
    test_command: str | None = None
    test_working_directory: str | None = None
    test_setup_enabled: bool = False
    auto_commit: bool = False
    auto_generate_commit_message: bool = False
    auto_push: bool = False
    auto_merge_request: bool = False
    mcp_server_name: str | None = None
    mcp_failure_mode: McpFailureMode = McpFailureMode.warning
    git_provider: GitProvider = GitProvider.gitlab
    agent_type: AgentType = AgentType.codex


class CommitRequest(BaseModel):
    message: str = Field(min_length=3, max_length=200)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=20_000)


class TodoRequest(BaseModel):
    content: str = Field(min_length=1, max_length=20_000)
    project_path: str = Field(default="", max_length=2_000)
    branch: str = Field(default="", max_length=240)
    session_id: str = Field(default="", max_length=120)
    scheduled_for: datetime | None = None

    @field_validator("content")
    @classmethod
    def clean_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Todo cannot be empty")
        return value

    @field_validator("project_path", "branch", "session_id")
    @classmethod
    def clean_target(cls, value: str) -> str:
        return value.strip()

    @field_validator("scheduled_for")
    @classmethod
    def normalize_scheduled_for(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Scheduled time must include a timezone")
        return value.astimezone(timezone.utc)


class RenameTaskRequest(BaseModel):
    session_name: str = Field(min_length=1, max_length=120)

    @field_validator("session_name")
    @classmethod
    def clean_session_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Session name cannot be empty")
        return value


class TaskShareRequest(BaseModel):
    team_id: str | None = None

    @field_validator("team_id")
    @classmethod
    def clean_team_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class TaskRoleRequest(BaseModel):
    role: TaskRole


class TestSetupRequest(BaseModel):
    project_path: str = Field(min_length=1)
    confirm_test_database: bool = False


class BranchSwitchRequest(BaseModel):
    project_path: str = Field(min_length=1)
    branch: str = Field(min_length=1, max_length=240)
    base_branch: str = Field(default="main", min_length=1, max_length=240)

    @field_validator("branch", "base_branch")
    @classmethod
    def clean_branch(cls, value: str) -> str:
        return valid_branch_name(value)


class ChatMessage(BaseModel):
    role: str
    content: str


class TodoItem(BaseModel):
    id: str
    content: str
    project_path: str = ""
    branch: str = ""
    session_id: str = ""
    order: int = 0
    status: str = "pending"
    error: str = ""
    scheduled_for: datetime | None = None

    @field_validator("scheduled_for")
    @classmethod
    def normalize_scheduled_for(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Scheduled time must include a timezone")
        return value.astimezone(timezone.utc)


class GitIntegration(BaseModel):
    """What happened when a task branch was merged into `develop` at final approval (one per task+repository).

    `history` keeps every successful merge, so a task that is changed and approved again can be released
    again: each entry is a separate, exactly-isolatable piece of work (its own merge commit)."""
    status: str = "none"  # none, merging, merged, conflict, failed
    merged_into_develop: bool = False
    repo_root: str = ""
    merge_commit_sha: str = ""      # latest merge commit on develop
    merged_branch_head: str = ""    # tip of the task branch that merge brought in
    develop_before_sha: str = ""
    merged_at: datetime | None = None
    conflicts: list[str] = Field(default_factory=list)
    error: str = ""
    history: list[dict] = Field(default_factory=list)  # {merge_commit_sha, branch_head, merged_at, files}
    log: list[str] = Field(default_factory=list)       # Git operation log of the last attempt


class TaskState(BaseModel):
    id: str
    task_id: str
    session_name: str = ""
    owner_user_id: str | None = None
    shared_team_id: str | None = None
    project_path: str
    branch: str
    base_branch: str = "main"
    guide_paths: list[str] = Field(default_factory=list)
    role: TaskRole = TaskRole.analyst
    role_knowledge_path: str = ""
    test_command: str | None = None
    test_working_directory: str | None = None
    test_setup_enabled: bool = False
    auto_commit: bool = False
    auto_generate_commit_message: bool = False
    auto_push: bool = False
    auto_merge_request: bool = False
    test_setup_output: str = ""
    mcp_server_name: str | None = None
    mcp_failure_mode: McpFailureMode = McpFailureMode.warning
    mcp_status: McpStatus = McpStatus.not_configured
    mcp_message: str = ""
    git_provider: GitProvider = GitProvider.auto
    agent_type: AgentType = AgentType.codex
    status: RunStatus
    step: str
    logs: list[str] = Field(default_factory=list)
    live_output: str = ""
    live_response: str = ""
    summary: str = ""
    diff: str = ""
    changed_files: list[str] = Field(default_factory=list)
    test_output: str = ""
    commit_message: str = ""
    error: str | None = None
    committed: bool = False
    pushed: bool = False
    merge_request_url: str = ""
    codex_thread_id: str = ""
    messages: list[ChatMessage] = Field(default_factory=list)
    todos: list[TodoItem] = Field(default_factory=list)
    git_integration: GitIntegration = Field(default_factory=GitIntegration)  # DWS tasks; SDLC tasks keep it per repo


# ===== SDLC PLATFORM MODELS =====

class SDLCStatus(str, Enum):
    """Extended statuses for SDLC workflow"""
    created = "created"
    stage_completed = "stage_completed"
    analyzing = "analyzing"
    human_review = "human_review"
    analysis_approved = "analysis_approved"
    backend_running = "backend_running"
    n8n_running = "n8n_running"
    frontend_running = "frontend_running"
    stage_running = "stage_running"  # current_stage identifies a user-defined stage
    testing = "testing"  # Reusing existing
    human_qa = "human_qa"
    pending_approval = "pending_approval"
    revision = "revision"
    blocked = "blocked"  # Reusing existing
    failed = "failed"    # Reusing existing
    done = "done"


class StageRunner(str, Enum):
    """Who executes an SDLC stage.

    auto: a CLI coding agent (Claude Code, else Codex) when the stage has a project_path
    and a CLI is installed; otherwise a text-only Ollama report.
    """
    auto = "auto"
    ollama = "ollama"
    claude = "claude"
    codex = "codex"
    opencode = "opencode"
    hermes = "hermes"


class CodexSandbox(str, Enum):
    """How much freedom the Codex CLI gets inside a task worktree.

    auto: let Taskloom decide (an explicit TASKLOOM_CODEX_SANDBOX, else danger-full-access on
    Windows where `workspace-write` is effectively read-only, else workspace-write).
    """
    auto = "auto"
    workspace_write = "workspace-write"
    danger_full_access = "danger-full-access"
    read_only = "read-only"


class RepositoryMode(str, Enum):
    none = "none"          # the stage uses its own project_path; nothing is created or cloned
    create = "create"      # from scratch: Taskloom creates a private GitHub repo on the first push
    existing = "existing"  # Taskloom clones `url` once and fetches it before every task


class RepositoryStrategy(str, Enum):
    """Repository architecture for an SDLC project.
    
    monorepo: All stages work in one Git repository with separate folders and stage-specific branches.
    multi_repository: Each stage has its own independent Git repository with identical branch names.
    """
    monorepo = "monorepo"
    multi_repository = "multi_repository"


class StageConfig(BaseModel):
    """Stage-specific configuration within a project."""
    path: str = ""  # Relative path within monorepo (e.g., "backend", "frontend"), or empty for multi-repo
    
    @field_validator("path")
    @classmethod
    def clean_path(cls, value: str) -> str:
        return value.strip()


class RepositoryConfig(BaseModel):
    """The Git/GitHub repository one SDLC stage (agent) works in."""
    mode: RepositoryMode = RepositoryMode.none
    url: str = ""                 # https://github.com/<owner>/<name>; filled in after creation in `create` mode
    name: str = ""                # repo name to create; defaults to <project-id>-<stage>
    local_path: str = ""          # local clone; defaults to project_path, else ~/taskloom-workspaces/<project>/<stage>
    default_branch: str = "main"
    private: bool = True
    github_token: str = ""        # write-only: moved into the encrypted secret store on save
    token_saved: bool = False
    clear_token: bool = False
    provider: GitProvider = GitProvider.github
    gitlab_url: str = "https://gp.devpod.ir"
    gitlab_project_id: int | None = Field(default=None, gt=0)
    prepare_on_save: bool = False
    install_on_prepare: bool = False
    start_after_prepare: bool = False

    @field_validator("default_branch")
    @classmethod
    def clean_repository_branch(cls, value: str) -> str:
        return valid_branch_name(value.strip() or "main")

    @model_validator(mode="after")
    def validate_gitlab(self):
        if self.provider == GitProvider.gitlab:
            from .gitlab_integration import instance_url, repository_url, GitLabError
            try:
                self.gitlab_url = instance_url(self.gitlab_url)
                if self.url:
                    self.url = repository_url(self.url, self.gitlab_url)
                if self.mode == RepositoryMode.create:
                    raise ValueError("GitLab supports selecting an existing repository here")
            except GitLabError as exc:
                raise ValueError(str(exc)) from exc
        return self


ProjectRepository = RepositoryConfig  # name used by the first (project-level) version


ReasoningEffort = Literal["", "none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"]


class AgentConfig(BaseModel):
    """Configuration for a specific agent type within a project"""
    enabled: bool = True
    stage_name: str = ""
    report_only: bool | None = None  # None preserves the built-in stage's existing behaviour
    runner: StageRunner = StageRunner.auto
    knowledge_path: str = ""
    project_path: str = ""
    system_prompt: str = ""
    test_instructions: dict[str, str] = Field(default_factory=dict)
    timeout_seconds: int = 300  # Ollama request timeout
    cli_timeout_seconds: int = 3600  # Claude Code / Codex run timeout
    max_retries: int = 2
    setup_command: str = ""  # e.g. "npm install" / "pip install -r requirements.txt"; the dialog's Install button
    run_command: str = ""  # e.g. "npm run dev"; started by the ▶ button, runs in the stage's folder
    repository: RepositoryConfig = Field(default_factory=RepositoryConfig)
    github_config: dict[str, str | bool] = Field(default_factory=lambda: {
        "repository_url": "",
        "github_token": "",
        "branch": "main",
        "auto_commit": False,
        "auto_push": False,
        "auto_pr": False
    })
    
    # Provider/Model override fields (new in multi-provider support)
    codex_profile: str = ""
    reasoning_effort: ReasoningEffort = ""
    provider_override: str | None = Field(default=None, max_length=50)  # "ollama", "codex", "claude"
    model_override: str | None = Field(default=None, max_length=200)    # specific model name
    codex_sandbox: CodexSandbox = CodexSandbox.auto  # per-stage override for the Codex CLI sandbox

    # Per-Stage MCP Configuration (NEW!)
    mcp_servers: list[str] = Field(default_factory=list)  # List of MCP server names for this stage
    mcp_failure_mode: McpFailureMode = McpFailureMode.warning  # How to handle MCP failures
    mcp_config: dict[str, dict] = Field(default_factory=dict)  # Stage-specific MCP settings
    # Example mcp_config:
    # {
    #   "n8n-api": {
    #     "enabled": True,
    #     "timeout": 30,
    #     "retry_count": 3,
    #     "custom_params": {"workflow_id": "abc123"}
    #   },
    #   "sms-notifier": {
    #     "enabled": True,
    #     "trigger": "on_completion",  # on_start, on_completion, on_failure
    #     "recipients": ["+1234567890"]
    #   }
    # }
    
    def get_effective_provider(self, ai_settings: "ProjectAISettings", stage: str) -> tuple[str, str, bool]:
        """Get the effective provider and model for this agent config
        
        Priority:
        1. agent_config.provider_override + model_override (if set)
        2. ai_settings.stage_providers[stage] (if overridden)
        3. ai_settings defaults
        
        Returns: (provider_id, model_name, is_overridden)
        """
        # 1. Agent-level override (highest priority)
        if self.provider_override:
            provider = self.provider_override.strip().lower()
            model = self.model_override.strip() if self.model_override else ""
            
            if not model:
                # Use project default model for this provider
                model = ai_settings.default_model if provider == ai_settings.default_provider else ""
                if not model:
                    # Fallback to provider-specific default
                    if provider == "ollama":
                        model = "qwen3.5:0.8b"
                    elif provider == "codex":
                        model = "codex"
                    elif provider == "claude":
                        model = "claude"
            
            return provider, model, True
        
        # 2. No agent override, use project settings
        provider, model, inherited = ai_settings.get_provider_for_stage(stage)
        is_overridden = stage in ai_settings.stage_providers and not ai_settings.stage_providers[stage].inherit_from_project
        return provider, model, is_overridden


FIXED_STAGES = tuple(row.id for row in BUILTIN_STAGES)


class ProjectWorkflowConfig(BaseModel):
    """Workflow configuration for a project"""
    stages: list[str] = Field(default_factory=lambda: list(FIXED_STAGES))
    sequential: bool = True
    allow_parallel: bool = False
    max_revision_attempts: int = 3
    require_analysis_approval: bool = False
    require_final_human_approval: bool = False
    stage_review_roles: dict[str, str] = Field(default_factory=dict)
    review_role_members: dict[str, str] = Field(default_factory=dict)
    auto_resume_interrupted: bool = False  # re-run a stage cut off by a server restart without asking
    # --- autonomy policy: everything defaults to the old behaviour (a human decides); each switch hands one decision to Taskloom
    auto_analysis_approval: bool = False   # skip the analysis gate when the analysis is clean (no issues, no open questions)
    auto_final_approval: bool = False      # approve + merge into develop by itself when the task's risk is low enough
    auto_approval_max_risk: str = "low"    # low | medium: the highest risk level that may be approved without a human
    auto_retry_failed_stages: int = 0      # automatic re-runs of a failed stage before it is escalated to a human
    auto_release: bool = False             # draft + validate a release when enough merged tasks are waiting (a human still approves it)
    auto_release_min_tasks: int = 2
    
    # Team workflow extension: automatic review gates
    auto_backend_review: bool = True       # automatically run Backend Review gate after Backend stage
    auto_frontend_review: bool = True      # automatically run Frontend Review gate after Frontend stage
    auto_qa_review: bool = True            # automatically run QA Review gate after QA stage
    auto_analyst_final_review: bool = True # automatically run Analyst Final Review gate before PO approval
    require_po_approval: bool = True       # require Product Owner approval before release


class TaskSpecification(BaseModel):
    """Structured task specification created by Analyst"""
    id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    user_business_need: str = ""
    expected_behavior: str = ""
    scope: str = ""
    out_of_scope: str = ""
    acceptance_criteria: list[str] = Field(default_factory=list)
    edge_cases: list[str] = Field(default_factory=list)
    backend_requirements: str = ""
    frontend_requirements: str = ""
    dependencies: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    unresolved_questions: list[str] = Field(default_factory=list)
    qa_verification_requirements: str = ""


class BackendHandoff(BaseModel):
    """Backend implementation report with frontend handoff section"""
    id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    what_changed: str = ""
    api_contract: dict = Field(default_factory=dict)
    compatibility_notes: str = ""
    config_changes: list[str] = Field(default_factory=list)
    migrations: list[str] = Field(default_factory=list)
    operational_implications: str = ""
    changed_files: list[str] = Field(default_factory=list)
    commits: list[str] = Field(default_factory=list)
    frontend_handoff: dict = Field(default_factory=dict)


class QATestCase(BaseModel):
    """Individual QA test case"""
    id: str
    requirements: list[str] = Field(default_factory=list)
    description: str = ""
    environment: str = ""
    steps: list[str] = Field(default_factory=list)
    expected: str = ""
    actual: str = ""
    result: str = "pending"
    evidence: str = ""
    reproducible: bool = False


class QAReport(BaseModel):
    """QA test strategy and results report"""
    id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    test_strategy: str = "requirements-led, implementation-independent"
    test_cases: list[QATestCase] = Field(default_factory=list)
    coverage_gaps: list[str] = Field(default_factory=list)
    residual_risks: list[str] = Field(default_factory=list)
    overall_recommendation: str = "pending"


class PODecision(BaseModel):
    """Product Owner decision on task release readiness"""
    id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    decision: str = "pending"
    rationale: str = ""
    affected_requirements: list[str] = Field(default_factory=list)
    revision_required: bool = False
    return_to_stage: str = ""

class ModelInfo(BaseModel):
    """Information about an Ollama model"""
    name: str
    family: str = ""
    parameters: str = ""
    quantization: str = ""
    supports_tool_calls: bool = False
    description: str = ""
    modified_at: datetime | None = None
    size: int = 0
    
    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip()


class StageProviderConfig(BaseModel):
    """Provider and model configuration for a specific stage"""
    provider: str = "ollama"
    model: str = ""
    inherit_from_project: bool = True
    codex_profile: str = ""
    reasoning_effort: ReasoningEffort = ""
    
    @field_validator("provider")
    @classmethod
    def clean_provider(cls, value: str) -> str:
        value = value.strip().lower()
        valid_providers = {"ollama", "codex", "claude"}
        if value not in valid_providers:
            raise ValueError(f"Provider must be one of: {valid_providers}")
        return value
    
    @field_validator("model")
    @classmethod
    def clean_model(cls, value: str) -> str:
        return value.strip()


class ProjectAISettings(BaseModel):
    """AI provider and model configuration for a project"""
    default_provider: str = "ollama"
    default_model: str = "qwen3:4b"
    codex_profile: str = ""
    reasoning_effort: ReasoningEffort = ""
    codex_sandbox: CodexSandbox = CodexSandbox.auto
    stage_providers: dict[str, StageProviderConfig] = Field(default_factory=dict)
    ollama_endpoint: str = "http://localhost:11434"
    codex_endpoint: str = ""
    claude_endpoint: str = ""
    
    @field_validator("default_provider")
    @classmethod
    def clean_default_provider(cls, value: str) -> str:
        value = value.strip().lower()
        valid_providers = {"ollama", "codex", "claude"}
        if value not in valid_providers:
            raise ValueError(f"Default provider must be one of: {valid_providers}")
        return value
    
    @field_validator("default_model")
    @classmethod
    def clean_default_model(cls, value: str) -> str:
        return value.strip()
    
    @field_validator("ollama_endpoint", "codex_endpoint", "claude_endpoint")
    @classmethod  
    def clean_endpoint(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if not value:
            return value
        if not value.startswith(("http://", "https://")):
            value = f"http://{value}"
        return value
    
    def get_provider_for_stage(self, stage: str) -> tuple[str, str, bool]:
        stage_config = self.stage_providers.get(stage)
        if stage_config and not stage_config.inherit_from_project:
            return stage_config.provider, stage_config.model, False
        return self.default_provider, self.default_model, True
    
    def profile_for_stage(self, stage: str, agent: AgentConfig) -> str:
        if agent.provider_override or agent.runner != StageRunner.auto:
            return agent.codex_profile
        config = self.stage_providers.get(stage)
        if config and not config.inherit_from_project:
            return config.codex_profile
        return self.codex_profile

    def effort_for_stage(self, stage: str, agent: AgentConfig) -> str:
        if agent.provider_override or agent.runner != StageRunner.auto:
            return agent.reasoning_effort
        config = self.stage_providers.get(stage)
        if config and not config.inherit_from_project:
            return config.reasoning_effort
        return self.reasoning_effort

    def get_effective_config_for_stage(self, stage: str) -> dict:
        provider, model, inherited = self.get_provider_for_stage(stage)
        return {"provider": provider, "model": model, "inherited": inherited, "stage_has_override": stage in self.stage_providers}


class ProjectModelSettings(BaseModel):
    """Legacy AI model configuration for a project (backward compatibility)"""
    default_model: str = "qwen3:4b"
    stage_assignments: dict[str, str] = Field(default_factory=dict)
    ollama_endpoint: str = "http://localhost:11434"
    
    @field_validator("default_model")
    @classmethod
    def clean_default_model(cls, value: str) -> str:
        return value.strip()
    
    @field_validator("stage_assignments")
    @classmethod
    def clean_stage_assignments(cls, value: dict[str, str]) -> dict[str, str]:
        return {stage: model.strip() for stage, model in value.items() if stage.strip() and model.strip()}
    
    @field_validator("ollama_endpoint")
    @classmethod  
    def clean_ollama_endpoint(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if not value.startswith(("http://", "https://")):
            value = f"http://{value}"
        return value
    
    def get_model_for_stage(self, stage: str) -> str:
        return self.stage_assignments.get(stage, self.default_model)
    
    def to_ai_settings(self) -> ProjectAISettings:
        return ProjectAISettings(
            default_provider="ollama",
            default_model=self.default_model,
            stage_providers={
                stage: StageProviderConfig(
                    provider="ollama",
                    model=model,
                    inherit_from_project=False
                )
                for stage, model in self.stage_assignments.items()
            },
            ollama_endpoint=self.ollama_endpoint,
        )

class MonorepoConfig(BaseModel):
    """Monorepo-specific project configuration: one Git repository for all stages.
    
    When repository_strategy is "monorepo", this holds the shared repository settings
    and per-stage directory paths. Stage branches are named {task_id}-{stage}.
    """
    # Shared repository settings
    repository: RepositoryConfig = Field(default_factory=RepositoryConfig)
    # Per-stage directory paths relative to repository root (e.g. "backend", "frontend")
    stages: dict[str, StageConfig] = Field(default_factory=dict)
    # Local workspace root where the repository is cloned/initialized
    workspace_root: str = ""  # defaults to ~/taskloom-workspaces/{project_id}/repository
    # Where task-specific worktrees are created for concurrent stage isolation
    worktrees_root: str = ""  # defaults to ~/taskloom-workspaces/{project_id}/tasks

    def stage_path_in_repo(self, stage: str) -> str:
        """Relative path of a stage within the repository (defaults to stage name)."""
        config = self.stages.get(stage)
        if config and config.path:
            return config.path
        return stage


class SDLCProjectConfig(BaseModel):
    """SDLC-specific project configuration"""
    id: str
    name: str
    description: str = ""
    enabled: bool = True
    sdlc_enabled: bool = True
    workflow: ProjectWorkflowConfig = Field(default_factory=ProjectWorkflowConfig)
    agents: dict[str, AgentConfig] = Field(default_factory=dict)
    # Legacy project-level repository (one repo for all stages). On load it is moved into the
    # agents that have neither their own folder nor their own repository; kept only for parsing.
    repository: RepositoryConfig = Field(default_factory=RepositoryConfig)
    # Repository strategy for this project
    repository_strategy: RepositoryStrategy = RepositoryStrategy.multi_repository
    # Monorepo configuration (used when repository_strategy == "monorepo")
    monorepo: MonorepoConfig = Field(default_factory=MonorepoConfig)
    # AI provider and model configuration
    ai_settings: ProjectAISettings = Field(default_factory=ProjectAISettings)
    # Legacy model settings (backward compatibility)
    model_settings: ProjectModelSettings = Field(default_factory=ProjectModelSettings)

    @model_validator(mode="after")
    def move_project_repository_to_agents(self) -> "SDLCProjectConfig":
        legacy = self.repository
        if legacy.mode != RepositoryMode.none:
            for config in self.agents.values():
                if not config.project_path and config.repository.mode == RepositoryMode.none:
                    config.repository = legacy.model_copy(update={"github_token": "", "clear_token": False})
            self.repository = RepositoryConfig()
        return self

    def stage_repository(self, stage: str) -> RepositoryConfig:
        """Get the repository configuration for a stage.
        
        In monorepo mode: returns the shared monorepo.repository for all stages.
        In multi_repository mode: returns the stage's own repository from agents[stage].repository.
        """
        if self.repository_strategy == RepositoryStrategy.monorepo:
            return self.monorepo.repository
        config = self.agents.get(stage)
        return config.repository if config else RepositoryConfig()

    def stage_path(self, stage: str) -> str:
        """Where a stage works: its repository's folder, else its own project_path ("" if neither).
        
        In monorepo mode: returns the shared repository root (all stages share one working directory).
        In multi_repository mode: returns stage-specific repository path or project_path.
        """
        if self.repository_strategy == RepositoryStrategy.monorepo:
            # All stages work in the shared repository
            workspace = self.monorepo.workspace_root
            if not workspace:
                workspace = str(Path.home() / "taskloom-workspaces" / self.id / "repository")
            return workspace
        
        # Multi-repository mode: each stage has its own path
        config = self.agents.get(stage)
        if not config:
            return ""
        if config.repository.mode != RepositoryMode.none:
            return (config.repository.local_path or config.project_path
                    or str(Path.home() / "taskloom-workspaces" / self.id / stage))
        return config.project_path

    def stage_worktree_path(self, stage: str, task_id: str) -> str:
        """Path to a stage's isolated worktree for a task (only used in monorepo mode).
        
        In monorepo mode with concurrent stages, each stage gets its own worktree:
        ~/taskloom-workspaces/{project_id}/tasks/{task_id}/{stage}/
        
        In multi_repository mode: returns empty string (not used).
        """
        if self.repository_strategy != RepositoryStrategy.monorepo:
            return ""
        worktrees_root = self.monorepo.worktrees_root
        if not worktrees_root:
            worktrees_root = str(Path.home() / "taskloom-workspaces" / self.id / "tasks")
        return str(Path(worktrees_root) / task_id / stage)

    def stage_path_in_repo(self, stage: str) -> str:
        """Relative path of a stage within the repository (only used in monorepo mode).
        
        Returns the stage's configured subfolder (e.g., "backend", "frontend").
        In multi_repository mode: returns empty string (not applicable).
        """
        if self.repository_strategy != RepositoryStrategy.monorepo:
            return ""
        return self.monorepo.stage_path_in_repo(stage)

    def stage_repo_name(self, stage: str) -> str:
        return (self.stage_repository(stage).name or f"{self.id}-{stage}").strip()

    @field_validator("id")
    @classmethod
    def valid_id(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", value):
            raise ValueError("Project ID may only contain letters, numbers, dot, dash and underscore")
        return value


class Change(BaseModel):
    """File change information"""
    file: str
    description: str
    kind: str = "modified"  # modified, created, deleted
    diff_snapshot: str = Field(default="", exclude=True, repr=False)

    @model_serializer(mode="wrap")
    def serialize_change(self, handler, info):
        # Source text belongs in storage only, never task lists or subsequent agent prompts.
        data = handler(self)
        if self.diff_snapshot and (info.context or {}).get("task_storage"):
            data["diff_snapshot"] = self.diff_snapshot
        return data


class TestResults(BaseModel):
    """Structured test results"""
    executed: bool = False
    passed: bool = False
    results: list[dict] = Field(default_factory=list)


class RevisionRequest(BaseModel):
    """Request for revision from one agent to another"""
    requesting_agent: str
    target_agent: str
    reason: str
    description: str
    affected_files: list[str] = Field(default_factory=list)
    expected_result: str = ""
    priority: str = "normal"  # low, normal, high, critical


class HumanIntervention(BaseModel):
    """Request for human intervention"""
    id: str
    task_id: str
    requesting_agent: str
    reason: str
    description: str
    context: dict = Field(default_factory=dict)
    expected_action: str = ""
    response_options: list[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    responded_at: datetime | None = None
    response: str = ""
    status: str = "pending"  # pending, responded, expired


class AgentResult(BaseModel):
    """Structured output from SDLC agents"""
    agent: str
    status: str  # "completed", "needs_human", "needs_revision", "blocked", "failed"
    summary: str = ""
    changes: list[Change] = Field(default_factory=list)
    tests: TestResults = Field(default_factory=TestResults)
    recommendations: dict[str, list[str]] = Field(default_factory=dict)
    issues: list[str] = Field(default_factory=list)
    revision_request: RevisionRequest | None = None
    human_intervention: HumanIntervention | None = None
    raw_output: str = ""
    
    @field_validator("status")
    @classmethod
    def valid_status(cls, value: str) -> str:
        valid_statuses = {"completed", "needs_human", "needs_revision", "blocked", "failed"}
        if value not in valid_statuses:
            raise ValueError(f"Status must be one of: {valid_statuses}")
        return value


class TaskRepo(BaseModel):
    """A Git repository an SDLC task worked in, and what has been published from it."""
    path: str
    worktree_path: str = ""
    stage: str = ""
    branch: str
    base_branch: str
    commit_sha: str = ""
    pushed: bool = False
    pr_url: str = ""
    pr_number: int | None = None
    base_commit_sha: str = ""  # sandbox commit the branch was created from
    integration: GitIntegration = Field(default_factory=GitIntegration)


class SDLCTaskContext(BaseModel):
    """Complete context for SDLC agent execution"""
    task_id: str
    project_config: SDLCProjectConfig
    task_request: str
    previous_results: dict[str, AgentResult] = Field(default_factory=dict)
    agent_specific_knowledge: dict = Field(default_factory=dict)
    test_instructions: dict = Field(default_factory=dict)
    system_prompt: str = ""


class TimelineEvent(BaseModel):
    """One entry of a task's audit trail: what happened, who/what did it, and when."""
    at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    kind: str          # created, stage_started, stage_completed, stage_failed, auto_retry, escalated, human_response, approved, merged, ...
    message: str = ""
    stage: str = ""
    actor: str = "system"  # system | human | <stage agent>
    duration_seconds: float | None = None


class RiskAssessment(BaseModel):
    level: str = "low"  # low | medium | high
    score: int = 0
    reasons: list[str] = Field(default_factory=list)
    blocking: bool = False  # e.g. failing tests: never auto-approved


class StageQuestion(BaseModel):
    """A question a development/QA stage could not resolve alone. The analyst answers it; what the
    analyst cannot answer goes to a human operator, and the answer comes back through the analyst."""
    id: str
    asking_stage: str
    question: str
    answer: str = ""
    answered_by: str = ""  # "analysis" or "human" (the analyst needed an operator's answer)
    status: str = "open"  # open, answered
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StageReview(BaseModel):
    id: str
    stage: str
    role: str
    member_id: str
    final: bool = False
    decision: Literal["pending", "approve", "revise"] = "pending"


class TaskPart(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=4000)
    commits: dict[str, str] = Field(default_factory=dict)
    results: dict[str, AgentResult] = Field(default_factory=dict)


class StageComment(BaseModel):
    stage: str
    author: str
    body: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    jira: bool = False
    automatic: bool = False


class SDLCTask(BaseModel):
    """SDLC-specific task model extending TaskState"""
    # Inherit all TaskState fields
    base_task: TaskState
    
    # Task metadata
    stage_model_overrides: dict[str, StageProviderConfig] = Field(default_factory=dict)
    title: str = ""
    description: str = ""
    priority: str = "medium"
    tags: list[str] = Field(default_factory=list)

    split_task: bool = False
    parts: list[TaskPart] = Field(default_factory=list)
    part_index: int = 0
    part_push_failed: bool = False

    stage_comments: list[StageComment] = Field(default_factory=list)

    # Task discovery hand-off
    jira_issue_id: str = ""
    jira_issue_key: str = ""
    jira_issue_url: str = ""
    discovery_session_id: str = ""
    
    # SDLC-specific fields
    sdlc_status: SDLCStatus = SDLCStatus.created
    completed_stages: list[str] = Field(default_factory=list)
    current_stage: str = ""
    current_agent: str = ""
    execution_attempt: int = 0
    revision_count: int = 0
    previous_status: SDLCStatus | None = None
    transition_reason: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    
    # SDLC execution data
    project_config_id: str = ""
    agent_results: dict[str, AgentResult] = Field(default_factory=dict)
    human_interventions: list[HumanIntervention] = Field(default_factory=list)
    stage_review: StageReview | None = None
    revisions: list[RevisionRequest] = Field(default_factory=list)
    stage_questions: list[StageQuestion] = Field(default_factory=list)
    timeline: list[TimelineEvent] = Field(default_factory=list)
    risk: RiskAssessment | None = None
    stage_attempts: dict[str, int] = Field(default_factory=dict)  # automatic retries used per stage
    consult_question_id: str = ""  # while set, the analysis stage is answering that StageQuestion
    test_results: dict[str, TestResults] = Field(default_factory=dict)
    repos: dict[str, TaskRepo] = Field(default_factory=dict)  # keyed by repository root path
    version: int = 0  # optimistic-concurrency counter, bumped on every save
    
    # Checkpoint and recovery
    checkpoint_path: str = ""
    last_checkpoint: datetime | None = None

    # Team workflow extension fields
    task_specification: TaskSpecification | None = None  # Analyst's structured specification
    backend_handoff: BackendHandoff | None = None  # Backend's handoff to Frontend
    qa_report: QAReport | None = None  # QA's test report
    po_decision: PODecision | None = None  # Product Owner's decision

    # Workflow-specific gate states (for automatic review)
    backend_review_status: str = "pending"  # pending, reviewing, approved, needs_revision
    frontend_review_status: str = "pending"  # pending, reviewing, approved, needs_revision
    qa_review_status: str = "pending"  # pending, reviewing, approved, needs_revision
    analyst_final_review_status: str = "pending"  # pending, reviewing, completed
    analyst_final_summary: str = ""  # Analyst's final assessment

    # Knowledge paths for role isolation
    analyst_knowledge_path: str = ""
    backend_knowledge_path: str = ""
    frontend_knowledge_path: str = ""
    qa_knowledge_path: str = ""


class SDLCTaskRequest(BaseModel):
    """Request to create a new SDLC task"""
    split_task: bool = False
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=100000)
    project_id: str = Field(min_length=1)
    priority: str = Field(default="medium")
    tags: list[str] = Field(default_factory=list)
    jira_issue_id: str = Field(default="", max_length=120)
    jira_issue_key: str = Field(default="", max_length=80)
    jira_issue_url: str = Field(default="", max_length=1000)
    discovery_session_id: str = Field(default="", max_length=64)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Task title cannot be empty")
        return value

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        return value.strip()

    @field_validator("priority")
    @classmethod
    def valid_priority(cls, value: str) -> str:
        if value not in {"low", "medium", "high", "critical"}:
            return "medium"
        return value


class HumanInterventionResponse(BaseModel):
    """Response to a human intervention request"""
    intervention_id: str
    response: str
    
    @field_validator("response")
    @classmethod
    def clean_response(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Response cannot be empty")
        return value


class StageTransitionRequest(BaseModel):
    """Request to transition task to next stage"""
    task_id: str
    stage: str
    force: bool = False
    model_override: StageProviderConfig | None = None
    
    @field_validator("stage")
    @classmethod
    def valid_stage(cls, value: str) -> str:
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,49}", value):
            raise ValueError("Invalid stage identifier")
        return value


# ===== TEAM WORKFLOW EXTENSION MODELS =====

