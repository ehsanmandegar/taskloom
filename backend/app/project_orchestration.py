"""
Project creation orchestration service.

Handles step-by-step project creation with progress tracking,
error recovery, and cancellation support.
"""

from __future__ import annotations

import asyncio
import json
import uuid
from pathlib import Path
from typing import Any, AsyncGenerator
from datetime import datetime

from .project_creation_models import (
    ProjectCreationConfig,
    ProjectCreationOrchestration,
    CreationStep,
    CreationStepType,
    CreationStepStatus,
)
from .project_builder import BuildRequest, build, preview
from .scaffolding import Scaffolder
from . import live, paths, db


def _base_dir(config: ProjectCreationConfig) -> Path:
    value = (config.base_directory or "").strip()
    return Path(paths.resolve(value)).expanduser() if value else paths.workspace_root()


class OrchestrationError(Exception):
    """Error during orchestration"""
    pass


class ProjectOrchestrationService:
    """Service for orchestrating project creation with progress tracking"""
    
    def __init__(self, storage_path: Path, register_project=None):
        """Initialize orchestration service
        
        Args:
            storage_path: Directory to store orchestration state
        """
        self.register_project = register_project
        self.storage_path = storage_path
        self.storage_path.mkdir(parents=True, exist_ok=True)
        self._running_orchestrations: dict[str, bool] = {}
        self.scaffolder = Scaffolder()
    
    def create_orchestration(self, config: ProjectCreationConfig, *, owner: str = "", team_id: str = "") -> ProjectCreationOrchestration:
        """Create a new orchestration
        
        Args:
            config: Project creation configuration
        
        Returns:
            New orchestration instance
        """
        session_id = str(uuid.uuid4())
        orchestration = ProjectCreationOrchestration(
            session_id=session_id, owner_user_id=owner, team_id=team_id,
            config=config,
            status="planning"
        )
        
        # Plan all steps
        self._plan_steps(orchestration)
        
        # Save
        self._save_orchestration(orchestration)
        
        return orchestration
    
    def _plan_steps(self, orchestration: ProjectCreationOrchestration) -> None:
        """Plan all creation steps
        
        Args:
            orchestration: Orchestration to plan
        """
        config = orchestration.config
        spec = config.specification
        
        step_id = 0
        
        # Step 1: Validation
        orchestration.add_step(CreationStep(
            step_id=f"step-{step_id}",
            step_type=CreationStepType.validation,
            description="Validating project configuration",
            status=CreationStepStatus.pending
        ))
        step_id += 1
        
        # Step 2: AI Discovery (if enabled)
        if config.use_ai_discovery:
            orchestration.add_step(CreationStep(
                step_id=f"step-{step_id}",
                step_type=CreationStepType.ai_discovery,
                description="AI requirements analysis",
                status=CreationStepStatus.pending
            ))
            step_id += 1
        
        # Step 3: Directory creation
        orchestration.add_step(CreationStep(
            step_id=f"step-{step_id}",
            step_type=CreationStepType.directory_creation,
            description=f"Creating project directory: {spec.project_id}",
            status=CreationStepStatus.pending
        ))
        step_id += 1
        
        # Step 4-N: Stage scaffolding for each enabled stage
        for stage in spec.enabled_stages:
            orchestration.add_step(CreationStep(
                step_id=f"step-{step_id}",
                step_type=CreationStepType.stage_scaffolding,
                description=f"Scaffolding {stage} stage",
                status=CreationStepStatus.pending,
                stage=stage
            ))
            step_id += 1
            
            # Git initialization per stage (if multi-repo)
            if spec.repository_strategy == "multirepo":
                orchestration.add_step(CreationStep(
                    step_id=f"step-{step_id}",
                    step_type=CreationStepType.git_initialization,
                    description=f"Initializing Git repository for {stage}",
                    status=CreationStepStatus.pending,
                    stage=stage
                ))
                step_id += 1
        
        # Git initialization (if monorepo)
        if spec.repository_strategy == "monorepo":
            orchestration.add_step(CreationStep(
                step_id=f"step-{step_id}",
                step_type=CreationStepType.git_initialization,
                description="Initializing Git repository",
                status=CreationStepStatus.pending
            ))
            step_id += 1
        
        # Final step: Project registration
        orchestration.add_step(CreationStep(
            step_id=f"step-{step_id}",
            step_type=CreationStepType.project_registration,
            description="Registering project in TaskLoom",
            status=CreationStepStatus.pending
        ))
    
    async def execute_orchestration(self, session_id: str) -> None:
        """Execute the orchestration asynchronously
        
        Args:
            session_id: Orchestration session ID
        
        Raises:
            OrchestrationError: If orchestration fails
        """
        orchestration = self.get_orchestration(session_id)
        self._running_orchestrations[session_id] = True
        
        orchestration.status = "executing"
        self._save_orchestration(orchestration)
        
        try:
            for step in orchestration.steps:
                # Check for cancellation
                if not self._running_orchestrations.get(session_id, False):
                    orchestration.status = "cancelled"
                    self._save_orchestration(orchestration)
                    return
                
                # Execute step
                await self._execute_step(orchestration, step)
                
                # Check if step failed
                if step.status == CreationStepStatus.failed:
                    orchestration.status = "failed"
                    orchestration.error = step.error
                    break
            
            # If all steps completed successfully
            if orchestration.status == "executing":
                orchestration.status = "completed"
            
        except Exception as exc:
            orchestration.status = "failed"
            orchestration.error = str(exc)
        
        finally:
            self._running_orchestrations.pop(session_id, None)
            self._save_orchestration(orchestration)
    
    async def _execute_step(
        self,
        orchestration: ProjectCreationOrchestration,
        step: CreationStep
    ) -> None:
        """Execute a single creation step
        
        Args:
            orchestration: Current orchestration
            step: Step to execute
        """
        orchestration.mark_step_running(step.step_id)
        self._save_orchestration(orchestration)
        
        try:
            if step.step_type == CreationStepType.validation:
                result = await self._validate(orchestration.config)
            
            elif step.step_type == CreationStepType.ai_discovery:
                result = await self._ai_discovery(orchestration.config)
            
            elif step.step_type == CreationStepType.directory_creation:
                result = await self._create_directories(orchestration.config)
            
            elif step.step_type == CreationStepType.stage_scaffolding:
                result = await self._scaffold_stage(orchestration.config, step.stage)
            
            elif step.step_type == CreationStepType.git_initialization:
                result = await self._initialize_git(orchestration.config, step.stage)
            
            elif step.step_type == CreationStepType.project_registration:
                result = await self._register_project(orchestration)
            
            else:
                result = {"status": "skipped"}
            
            if result.get("status") == "failed":
                raise OrchestrationError(result.get("error") or "Creation step failed")
            orchestration.mark_step_completed(step.step_id, result)
            
        except Exception as exc:
            orchestration.mark_step_failed(step.step_id, str(exc))
        
        finally:
            self._save_orchestration(orchestration)
    
    async def _validate(self, config: ProjectCreationConfig) -> dict[str, Any]:
        """Validate project configuration
        
        Args:
            config: Configuration to validate
        
        Returns:
            Validation result
        """
        errors = []
        warnings = []
        
        spec = config.specification
        
        if not spec.project_name:
            errors.append("Project name is required")
        
        for value in [spec.project_id, *spec.enabled_stages]:
            if not value or value in {".", ".."} or Path(value).name != value or "/" in value or chr(92) in value:
                errors.append("Invalid project or stage identifier")
        
        if not spec.enabled_stages:
            errors.append("At least one stage must be enabled")
        
        if not spec.repository_strategy:
            errors.append("Repository strategy not selected")
        
        # Check if all stages have technologies
        for stage in spec.enabled_stages:
            if stage != "analysis":
                techs = spec.stage_technologies.get(stage, [])
                if not techs:
                    warnings.append(f"Stage {stage} has no technology selected")
        
        if errors:
            raise OrchestrationError("; ".join(errors))
        
        return {
            "valid": True,
            "errors": errors,
            "warnings": warnings
        }
    
    async def _ai_discovery(self, config: ProjectCreationConfig) -> dict[str, Any]:
        """Perform AI-powered requirements discovery
        
        Args:
            config: Configuration
        
        Returns:
            Discovery result
        """
        # TODO: Implement AI discovery
        # This would use the discovery AI to enrich the specification
        return {
            "status": "completed",
            "enriched": False,
            "note": "AI discovery not yet implemented"
        }
    
    async def _create_directories(self, config: ProjectCreationConfig) -> dict[str, Any]:
        """Create project directories
        
        Args:
            config: Configuration
        
        Returns:
            Directory creation result
        """
        spec = config.specification
        base_dir = _base_dir(config)
        project_dir = base_dir / spec.project_id
        
        # Create project root
        project_dir.mkdir(parents=True, exist_ok=False)
        
        # Create knowledge directory
        (project_dir / "knowledge").mkdir(exist_ok=True)
        
        # Create stage directories
        created_dirs = [str(project_dir), str(project_dir / "knowledge")]
        
        if spec.repository_strategy == "monorepo":
            # Create root README and .gitignore for monorepo
            self._create_monorepo_root_files(project_dir, spec)
            
            for stage in spec.enabled_stages:
                stage_dir = project_dir / stage
                stage_dir.mkdir(exist_ok=True)
                created_dirs.append(str(stage_dir))
        
        else:
            for stage in spec.enabled_stages:
                stage_dir = base_dir / f"{spec.project_id}-{stage}"
                stage_dir.mkdir(exist_ok=False)
                created_dirs.append(str(stage_dir))
        return {
            "project_dir": str(project_dir),
            "created_dirs": created_dirs
        }
    
    async def _scaffold_stage(self, config: ProjectCreationConfig, stage: str) -> dict[str, Any]:
        """Scaffold a specific stage
        
        Args:
            config: Configuration
            stage: Stage name
        
        Returns:
            Scaffolding result
        """
        spec = config.specification
        base_dir = _base_dir(config)
        project_dir = base_dir / spec.project_id
        
        # Get technologies for this stage
        technologies = spec.stage_technologies.get(stage, [])
        
        if not technologies:
            return {
                "stage": stage,
                "status": "skipped",
                "reason": "No technologies selected"
            }
        
        # Prepare template variables
        variables = {
            "project_name": spec.project_name,
            "project_id": spec.project_id,
            "stage": stage,
            "description": spec.description or ""
        }
        
        # Use scaffolder to generate project structure
        try:
            result = self.scaffolder.scaffold_stage(
                project_dir=project_dir if spec.repository_strategy == "monorepo" else base_dir / f"{spec.project_id}-{stage}",
                stage=stage,
                technologies=technologies,
                variables=variables,
                create_subdirs=(spec.repository_strategy == "monorepo")
            )
            
            return result
            
        except Exception as exc:
            return {
                "stage": stage,
                "status": "failed",
                "error": str(exc),
                "technologies": technologies
            }
    
    async def _initialize_git(self, config: ProjectCreationConfig, stage: str = "") -> dict[str, Any]:
        """Initialize Git repository
        
        Args:
            config: Configuration
            stage: Stage name (empty for monorepo)
        
        Returns:
            Git initialization result
        """
        from .sdlc_git import command
        
        spec = config.specification
        base_dir = _base_dir(config)
        
        if spec.repository_strategy == "monorepo":
            repo_dir = base_dir / spec.project_id
        else:
            repo_dir = base_dir / f"{spec.project_id}-{stage}"
        
        # Git init
        code, output = await command(["git", "init", "-q", "-b", "main"], repo_dir)
        if code != 0:
            raise OrchestrationError(f"Git init failed: {output}")
        
        # Create initial commit
        code, output = await command(["git", "add", "."], repo_dir)
        if code == 0:
            code, output = await command(
                ["git", "commit", "--allow-empty", "-m", "Initial commit"],
                repo_dir
            )
        
        if code != 0:
            raise OrchestrationError(f"Initial commit failed: {output}")
        for branch in ("sandbox", "develop"):
            code, output = await command(["git", "branch", branch], repo_dir)
            if code != 0:
                raise OrchestrationError(f"Could not create {branch}: {output}")
        
        return {
            "repository": str(repo_dir),
            "branch": "main",
            "initialized": True
        }
    
    async def _register_project(self, orchestration: ProjectCreationOrchestration) -> dict[str, Any]:
        """Register project in TaskLoom
        
        Args:
            orchestration: Current orchestration
        
        Returns:
            Registration result
        """
        spec = orchestration.config.specification
        
        # Store results
        
        # Find root path from directory creation step
        for step in orchestration.steps:
            if step.step_type == CreationStepType.directory_creation:
                orchestration.created_root_path = step.result.get("project_dir", "")
                break
        
        # Store repository paths
        for step in orchestration.steps:
            if step.step_type == CreationStepType.git_initialization:
                stage = step.stage or "root"
                orchestration.created_repositories[stage] = step.result.get("repository", "")
        
        if not self.register_project:
            raise OrchestrationError("Project registration is not configured.")
        self.register_project(orchestration)
        orchestration.created_project_id = spec.project_id
        return {
            "project_id": spec.project_id,
            "registered": True
        }
    
    def cancel_orchestration(self, session_id: str) -> bool:
        """Cancel a running orchestration
        
        Args:
            session_id: Orchestration session ID
        
        Returns:
            True if cancelled, False if not running
        """
        if session_id in self._running_orchestrations:
            self._running_orchestrations[session_id] = False
            return True
        return False
    
    def get_orchestration(self, session_id: str) -> ProjectCreationOrchestration:
        """Load orchestration by session ID
        
        Args:
            session_id: Orchestration session ID
        
        Returns:
            Orchestration instance
        
        Raises:
            OrchestrationError: If orchestration not found
        """
        if db.is_enabled():
            data = db.load_draft("creation", session_id)
            if data is None:
                raise OrchestrationError("Creation not found.")
            return ProjectCreationOrchestration.model_validate(data)
        path = self._orchestration_path(session_id)
        if not path.exists():
            raise OrchestrationError(f"Orchestration {session_id} not found")
        
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return ProjectCreationOrchestration(**data)
        except Exception as exc:
            raise OrchestrationError(f"Failed to load orchestration: {exc}")
    
    async def stream_progress(self, session_id: str) -> AsyncGenerator[str, None]:
        """Stream progress updates as SSE
        
        Args:
            session_id: Orchestration session ID
        
        Yields:
            JSON-encoded progress updates
        """
        last_state = None
        
        with live.subscribe() as sub:
            while True:
                try:
                    orchestration = self.get_orchestration(session_id)

                    # Create progress snapshot
                    current_state = {
                        "session_id": orchestration.session_id,
                        "status": orchestration.status,
                        "progress_percentage": self._calculate_progress(orchestration),
                        "current_step": self._get_current_step_description(orchestration),
                        "steps": [
                            {
                                "step_id": step.step_id,
                                "description": step.description,
                                "status": step.status,
                                "error": step.error
                            }
                            for step in orchestration.steps
                        ],
                        "error": orchestration.error
                    }

                    # Only yield if state changed
                    if current_state != last_state:
                        yield f"data: {json.dumps(current_state)}\n\n"
                        last_state = current_state

                    # Stop streaming if completed or failed
                    if orchestration.status in ("completed", "failed", "cancelled"):
                        break

                    # Wake only for this creation or an explicit resync.
                    while batch := await sub.receive():
                        if any(c.key == session_id or c.topic == "sync" for c in batch):
                            break

                except OrchestrationError:
                    # Orchestration not found yet
                    await sub.receive()
                except Exception as exc:
                    yield f"data: {json.dumps({'error': str(exc)})}\n\n"
                    break

    def _calculate_progress(self, orchestration: ProjectCreationOrchestration) -> float:
        """Calculate progress percentage
        
        Args:
            orchestration: Current orchestration
        
        Returns:
            Progress percentage (0-100)
        """
        total = len(orchestration.steps)
        if total == 0:
            return 0.0
        
        completed = sum(
            1 for step in orchestration.steps
            if step.status in (CreationStepStatus.completed, CreationStepStatus.skipped)
        )
        
        return (completed / total) * 100
    
    def _get_current_step_description(self, orchestration: ProjectCreationOrchestration) -> str:
        """Get current step description
        
        Args:
            orchestration: Current orchestration
        
        Returns:
            Current step description
        """
        for step in orchestration.steps:
            if step.status == CreationStepStatus.running:
                return step.description
        
        return ""
    
    def _orchestration_path(self, session_id: str) -> Path:
        """Get file path for orchestration
        
        Args:
            session_id: Orchestration session ID
        
        Returns:
            Path to orchestration file
        """
        return self.storage_path / f"{session_id}.json"
    
    def _save_orchestration(self, orchestration: ProjectCreationOrchestration) -> None:
        """Save orchestration to disk
        
        Args:
            orchestration: Orchestration to save
        """
        if db.is_enabled():
            db.save_draft("creation", orchestration.session_id, orchestration.model_dump(mode="json"))
        else:
            path = self._orchestration_path(orchestration.session_id)
            path.write_text(orchestration.model_dump_json(indent=2), encoding="utf-8")
        live.publish("creation", owner=orchestration.owner_user_id, key=orchestration.session_id)

    def _create_monorepo_root_files(self, project_dir: Path, spec: ProjectSpecification) -> None:
        """Create root-level files for monorepo
        
        Args:
            project_dir: Project directory
            spec: Project specification
        """
        # Create root README
        readme_content = f"""# {spec.project_name}

{spec.description or 'Multi-stage project created with TaskLoom.'}

## Project Structure

This is a monorepo containing multiple stages:

"""
        for stage in spec.enabled_stages:
            techs = spec.stage_technologies.get(stage, [])
            tech_list = ", ".join(techs) if techs else "No technology selected"
            readme_content += f"- `{stage}/` - {stage.capitalize()} ({tech_list})\n"
        
        readme_content += """- `knowledge/` - Project documentation and knowledge base

## Getting Started

Each stage has its own README with setup instructions. Navigate to the stage directory and follow the instructions.

## Development

Refer to individual stage READMEs for development instructions.
"""
        (project_dir / "README.md").write_text(readme_content, encoding='utf-8')
        
        # Create root .gitignore
        gitignore_content = """# OS
.DS_Store
Thumbs.db

# IDEs
.vscode/
.idea/
*.swp
*.swo

# Logs
*.log
logs/

# Environment
.env
.env.local
"""
        (project_dir / ".gitignore").write_text(gitignore_content, encoding='utf-8')
