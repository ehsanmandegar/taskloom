"""
Scaffolder service for generating project structures from templates.
"""

from __future__ import annotations
import re
from pathlib import Path
from typing import Dict, List, Any, Optional
import subprocess

from .template_registry import TemplateRegistry, Template


class ScaffoldingError(Exception):
    """Error during scaffolding"""
    pass


class Scaffolder:
    """Service for scaffolding projects from templates"""
    
    def __init__(self):
        self.registry = TemplateRegistry()
    
    def scaffold_stage(
        self,
        project_dir: Path,
        stage: str,
        technologies: List[str],
        variables: Dict[str, Any],
        create_subdirs: bool = True
    ) -> Dict[str, Any]:
        """Scaffold a project stage with selected technologies
        
        Args:
            project_dir: Base project directory
            stage: Stage name (e.g., "frontend", "backend")
            technologies: List of technology names
            variables: Template variables (e.g., {"project_name": "myapp"})
            create_subdirs: Whether to create stage subdirectories
        
        Returns:
            Dictionary with scaffolding results
        """
        if not technologies:
            return {
                "stage": stage,
                "status": "skipped",
                "reason": "No technologies selected"
            }
        
        # Get the primary technology (first one)
        primary_tech = technologies[0].lower()
        
        # Get template
        template = self.registry.get_template(primary_tech, stage)
        
        if not template:
            return {
                "stage": stage,
                "status": "no_template",
                "technologies": technologies,
                "message": f"No template found for {primary_tech} in {stage}"
            }
        
        # Determine target directory
        if create_subdirs:
            target_dir = project_dir / stage
        else:
            target_dir = project_dir
        
        target_dir.mkdir(parents=True, exist_ok=True)
        
        # Generate files
        created_files = []
        for file_path, content_template in template.files.items():
            full_path = target_dir / file_path
            
            # Create parent directories
            full_path.parent.mkdir(parents=True, exist_ok=True)
            
            # Render template with variables
            content = self._render_template(content_template, variables)
            
            # Write file
            full_path.write_text(content, encoding='utf-8')
            created_files.append(str(full_path.relative_to(project_dir)))
        
        # Execute setup commands if requested
        commands_executed = []
        commands_failed = []
        
        return {
            "stage": stage,
            "status": "success",
            "technology": primary_tech,
            "technologies": technologies,
            "files_created": created_files,
            "file_count": len(created_files),
            "target_dir": str(target_dir),
            "template_metadata": template.metadata,
            "setup_commands": template.commands,
            "commands_executed": commands_executed,
            "commands_failed": commands_failed
        }
    
    def execute_setup_commands(
        self,
        project_dir: Path,
        stage: str,
        technology: str,
        timeout: int = 300
    ) -> Dict[str, Any]:
        """Execute setup commands for a scaffolded stage
        
        Args:
            project_dir: Base project directory
            stage: Stage name
            technology: Technology name
            timeout: Command timeout in seconds
        
        Returns:
            Execution results
        """
        template = self.registry.get_template(technology.lower(), stage)
        
        if not template or not template.commands:
            return {
                "status": "no_commands",
                "message": "No setup commands to execute"
            }
        
        target_dir = project_dir / stage
        
        commands_executed = []
        commands_failed = []
        
        for cmd in template.commands:
            try:
                result = subprocess.run(
                    cmd,
                    shell=True,
                    cwd=target_dir,
                    capture_output=True,
                    text=True,
                    timeout=timeout
                )
                
                if result.returncode == 0:
                    commands_executed.append({
                        "command": cmd,
                        "status": "success",
                        "output": result.stdout[:500]  # Limit output
                    })
                else:
                    commands_failed.append({
                        "command": cmd,
                        "status": "failed",
                        "error": result.stderr[:500]
                    })
            except subprocess.TimeoutExpired:
                commands_failed.append({
                    "command": cmd,
                    "status": "timeout",
                    "error": f"Command timed out after {timeout}s"
                })
            except Exception as exc:
                commands_failed.append({
                    "command": cmd,
                    "status": "error",
                    "error": str(exc)
                })
        
        return {
            "status": "completed" if not commands_failed else "partial",
            "commands_executed": commands_executed,
            "commands_failed": commands_failed,
            "success_count": len(commands_executed),
            "failure_count": len(commands_failed)
        }
    
    def scaffold_monorepo(
        self,
        project_dir: Path,
        stages: Dict[str, List[str]],
        variables: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Scaffold a complete monorepo project
        
        Args:
            project_dir: Base project directory
            stages: Dictionary mapping stage names to technology lists
            variables: Template variables
        
        Returns:
            Complete scaffolding results
        """
        results = {
            "strategy": "monorepo",
            "project_dir": str(project_dir),
            "stages": {},
            "total_files": 0,
            "success_count": 0,
            "failure_count": 0
        }
        
        # Create root files
        self._create_monorepo_root_files(project_dir, variables)
        
        # Scaffold each stage
        for stage, technologies in stages.items():
            stage_result = self.scaffold_stage(
                project_dir,
                stage,
                technologies,
                variables,
                create_subdirs=True
            )
            
            results["stages"][stage] = stage_result
            
            if stage_result["status"] == "success":
                results["success_count"] += 1
                results["total_files"] += stage_result.get("file_count", 0)
            else:
                results["failure_count"] += 1
        
        return results
    
    def scaffold_multirepo(
        self,
        base_dir: Path,
        project_name: str,
        stages: Dict[str, List[str]],
        variables: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Scaffold multiple separate repositories
        
        Args:
            base_dir: Base directory to create repos in
            project_name: Project name
            stages: Dictionary mapping stage names to technology lists
            variables: Template variables
        
        Returns:
            Complete scaffolding results
        """
        results = {
            "strategy": "multirepo",
            "base_dir": str(base_dir),
            "repositories": {},
            "total_files": 0,
            "success_count": 0,
            "failure_count": 0
        }
        
        # Create a separate repo for each stage
        for stage, technologies in stages.items():
            repo_name = f"{project_name}-{stage}"
            repo_dir = base_dir / repo_name
            repo_dir.mkdir(parents=True, exist_ok=True)
            
            # Scaffold without subdirectory (stage is the repo)
            stage_result = self.scaffold_stage(
                repo_dir,
                stage,
                technologies,
                variables,
                create_subdirs=False
            )
            
            results["repositories"][stage] = {
                "name": repo_name,
                "path": str(repo_dir),
                "result": stage_result
            }
            
            if stage_result["status"] == "success":
                results["success_count"] += 1
                results["total_files"] += stage_result.get("file_count", 0)
            else:
                results["failure_count"] += 1
        
        return results
    
    def _create_monorepo_root_files(self, project_dir: Path, variables: Dict[str, Any]):
        """Create root-level files for monorepo
        
        Args:
            project_dir: Project directory
            variables: Template variables
        """
        project_name = variables.get("project_name", "project")
        
        # Create root README
        readme_content = f"""# {project_name}

Multi-stage project created with TaskLoom.

## Project Structure

This is a monorepo containing multiple stages:

- `frontend/` - Frontend application
- `backend/` - Backend services
- `testing/` - Test suites
- `deployment/` - Deployment configurations
- `knowledge/` - Project documentation and knowledge base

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
    
    def _render_template(self, template: str, variables: Dict[str, Any]) -> str:
        """Render a template string with variables
        
        Args:
            template: Template string with {{variable}} placeholders
            variables: Dictionary of variable values
        
        Returns:
            Rendered string
        """
        result = template
        
        # Replace {{variable}} with values
        for key, value in variables.items():
            placeholder = f"{{{{{key}}}}}"
            result = result.replace(placeholder, str(value))
        
        return result
    
    def get_available_technologies(self, stage: Optional[str] = None) -> List[str]:
        """Get list of available technologies
        
        Args:
            stage: Optional stage filter
        
        Returns:
            List of technology names
        """
        templates = self.registry.list_templates(stage)
        return [t.technology for t in templates]
    
    def get_template_info(self, technology: str, stage: str) -> Optional[Dict[str, Any]]:
        """Get information about a template
        
        Args:
            technology: Technology name
            stage: Stage name
        
        Returns:
            Template information or None
        """
        template = self.registry.get_template(technology.lower(), stage)
        
        if not template:
            return None
        
        return {
            "technology": template.technology,
            "stage": template.stage,
            "file_count": len(template.files),
            "files": list(template.files.keys()),
            "commands": template.commands,
            "dependencies": template.dependencies,
            "metadata": template.metadata
        }
