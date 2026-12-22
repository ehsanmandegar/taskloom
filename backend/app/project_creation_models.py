"""
Data models for the enhanced project creation system.

This module extends the basic project builder with conversational
requirements gathering, technology selection, and AI configuration.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Literal
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Technology Selection Models

class TechnologyCategory(str, Enum):
    """Technology category"""
    frontend_framework = "frontend_framework"
    backend_framework = "backend_framework"
    database = "database"
    testing_framework = "testing_framework"
    workflow_automation = "workflow_automation"
    language = "language"
    build_tool = "build_tool"
    package_manager = "package_manager"


class Technology(BaseModel):
    """A technology choice for a stage"""
    id: str = Field(description="Unique technology identifier")
    name: str = Field(description="Display name")
    category: TechnologyCategory = Field(description="Technology category")
    tags: list[str] = Field(default_factory=list, description="Searchable tags")
    description: str = Field(default="", description="Brief description")
    compatible_stages: list[str] = Field(default_factory=list, description="Stages this tech applies to")
    setup_commands: dict[str, str] = Field(default_factory=dict, description="Setup commands by platform")
    test_commands: dict[str, str] = Field(default_factory=dict, description="Test commands by platform")


class TechnologyRegistry(BaseModel):
    """Registry of available technologies"""
    version: str = "1.0"
    technologies: list[Technology] = Field(default_factory=list)
    
    def find_by_id(self, tech_id: str) -> Technology | None:
        """Find technology by ID"""
        return next((t for t in self.technologies if t.id == tech_id), None)
    
    def filter_by_stage(self, stage: str) -> list[Technology]:
        """Get technologies compatible with a stage"""
        return [t for t in self.technologies if stage in t.compatible_stages or not t.compatible_stages]


# ---------------------------------------------------------------------------
# Conversation Models

class ConversationRole(str, Enum):
    """Role in conversation"""
    system = "system"
    user = "user"
    assistant = "assistant"


class ConversationMessage(BaseModel):
    """A single conversation message"""
    role: ConversationRole
    content: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now())
    metadata: dict[str, Any] = Field(default_factory=dict)


class ConversationState(str, Enum):
    """State of the conversation"""
    gathering_requirements = "gathering_requirements"
    refining_architecture = "refining_architecture"
    selecting_technologies = "selecting_technologies"
    configuring_ai = "configuring_ai"
    reviewing = "reviewing"
    completed = "completed"
    cancelled = "cancelled"


class ProjectSpecification(BaseModel):
    """Structured project specification extracted from conversation"""
    version: str = "1.0"
    
    # Basic Information
    project_name: str = ""
    project_id: str = ""
    description: str = ""
    
    # Project Type & Architecture
    project_type: Literal["web", "api", "full_stack", "automation", "library"] = "full_stack"
    architecture_notes: str = ""
    
    # Stage Configuration
    enabled_stages: list[str] = Field(default_factory=list)
    stage_technologies: dict[str, list[str]] = Field(default_factory=dict)  # stage -> tech_ids
    stage_descriptions: dict[str, str] = Field(default_factory=dict)  # stage -> description
    
    # Database Configuration
    database_enabled: bool = False
    database_technology: str = ""
    
    # Requirements
    functional_requirements: list[str] = Field(default_factory=list)
    non_functional_requirements: list[str] = Field(default_factory=list)
    open_questions: list[str] = Field(default_factory=list)
    
    # Repository Strategy
    repository_strategy: Literal["monorepo", "multirepo"] = "monorepo"
    
    # AI Configuration
    discovery_provider: str = ""  # Provider for requirements gathering
    discovery_model: str = ""
    initialization_provider: str = ""  # Provider for project creation
    initialization_model: str = ""
    
    # Additional metadata
    created_at: datetime = Field(default_factory=lambda: datetime.now())
    updated_at: datetime = Field(default_factory=lambda: datetime.now())
    language: Literal["en", "fa"] = "en"


class ProjectConversation(BaseModel):
    """Complete conversation session for project creation"""
    owner_user_id: str = ""
    session_id: str
    state: ConversationState = ConversationState.gathering_requirements
    messages: list[ConversationMessage] = Field(default_factory=list)
    specification: ProjectSpecification = Field(default_factory=ProjectSpecification)
    created_at: datetime = Field(default_factory=lambda: datetime.now())
    updated_at: datetime = Field(default_factory=lambda: datetime.now())
    
    def add_message(self, role: ConversationRole, content: str, metadata: dict[str, Any] | None = None) -> None:
        """Add a message to the conversation"""
        self.messages.append(ConversationMessage(
            role=role,
            content=content,
            metadata=metadata or {}
        ))
        self.updated_at = datetime.now()


# ---------------------------------------------------------------------------
# AI Configuration Models

class AIExecutionRole(str, Enum):
    """Role of AI in project creation"""
    discovery = "discovery"  # Requirements gathering and architecture
    initialization = "initialization"  # Project creation and scaffolding


class AIConfiguration(BaseModel):
    """AI configuration for a specific role"""
    role: AIExecutionRole
    provider_id: str = Field(description="Provider ID (ollama, codex, claude)")
    model_name: str = Field(default="", description="Model name or ID")
    available: bool = Field(default=False, description="Is this configuration available?")
    unavailable_reason: str = Field(default="", description="Why is it unavailable?")
    parameters: dict[str, Any] = Field(default_factory=dict, description="Provider-specific parameters")


class ProjectCreationConfig(BaseModel):
    """Complete configuration for project creation"""
    specification: ProjectSpecification
    discovery_ai: AIConfiguration | None = None
    initialization_ai: AIConfiguration | None = None
    
    # Workflow settings
    use_ai_discovery: bool = True
    use_ai_scaffolding: bool = True
    base_directory: str = ""
    
    # Validation results
    warnings: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    ready_to_create: bool = False


# ---------------------------------------------------------------------------
# Orchestration Models

class CreationStepType(str, Enum):
    """Type of creation step"""
    validation = "validation"
    ai_discovery = "ai_discovery"
    ai_enrichment = "ai_enrichment"
    directory_creation = "directory_creation"
    file_generation = "file_generation"
    git_initialization = "git_initialization"
    stage_scaffolding = "stage_scaffolding"
    project_registration = "project_registration"


class CreationStepStatus(str, Enum):
    """Status of a creation step"""
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"
    skipped = "skipped"


class CreationStep(BaseModel):
    """A single step in project creation"""
    step_id: str
    step_type: CreationStepType
    status: CreationStepStatus = CreationStepStatus.pending
    description: str
    stage: str = ""  # For stage-specific steps
    started_at: datetime | None = None
    completed_at: datetime | None = None
    result: dict[str, Any] = Field(default_factory=dict)
    error: str = ""


class ProjectCreationOrchestration(BaseModel):
    """Orchestration state for project creation"""
    session_id: str
    config: ProjectCreationConfig
    steps: list[CreationStep] = Field(default_factory=list)
    current_step_index: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now())
    updated_at: datetime = Field(default_factory=lambda: datetime.now())
    
    # Results
    owner_user_id: str = ""
    team_id: str = ""
    created_project_id: str = ""
    created_root_path: str = ""
    created_repositories: dict[str, str] = Field(default_factory=dict)  # stage -> path
    
    # Overall status
    status: Literal["planning", "executing", "completed", "failed", "cancelled"] = "planning"
    error: str = ""
    
    def add_step(self, step: CreationStep) -> None:
        """Add a creation step"""
        self.steps.append(step)
    
    def mark_step_running(self, step_id: str) -> None:
        """Mark a step as running"""
        for step in self.steps:
            if step.step_id == step_id:
                step.status = CreationStepStatus.running
                step.started_at = datetime.now()
                break
        self.updated_at = datetime.now()
    
    def mark_step_completed(self, step_id: str, result: dict[str, Any] | None = None) -> None:
        """Mark a step as completed"""
        for step in self.steps:
            if step.step_id == step_id:
                step.status = CreationStepStatus.completed
                step.completed_at = datetime.now()
                if result:
                    step.result = result
                break
        self.updated_at = datetime.now()
    
    def mark_step_failed(self, step_id: str, error: str) -> None:
        """Mark a step as failed"""
        for step in self.steps:
            if step.step_id == step_id:
                step.status = CreationStepStatus.failed
                step.completed_at = datetime.now()
                step.error = error
                break
        self.updated_at = datetime.now()


# ---------------------------------------------------------------------------
# API Request/Response Models

class StartConversationRequest(BaseModel):
    """Request to start a new project creation conversation"""
    initial_idea: str = Field(min_length=10, max_length=4000)
    language: Literal["en", "fa"] = "en"


class ConversationMessageRequest(BaseModel):
    """Request to send a message in conversation"""
    message: str = Field(min_length=1, max_length=4000)


class UpdateSpecificationRequest(BaseModel):
    """Request to update project specification"""
    specification: ProjectSpecification


class FinalizeConfigurationRequest(BaseModel):
    """Request to finalize configuration and start creation"""
    config: ProjectCreationConfig


class ConversationResponse(BaseModel):
    """Response with conversation state"""
    session_id: str
    state: ConversationState
    messages: list[ConversationMessage]
    specification: ProjectSpecification
    suggestions: list[str] = Field(default_factory=list, description="AI suggestions or questions")


class CreationProgressResponse(BaseModel):
    """Response with creation progress"""
    session_id: str
    status: str
    current_step: str = ""
    progress_percentage: float = 0.0
    steps: list[CreationStep] = Field(default_factory=list)
    error: str = ""
