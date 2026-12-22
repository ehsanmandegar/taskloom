"""
Execution Profiles - Named configurations for common execution scenarios.

Execution profiles provide pre-configured settings for common use cases,
making it easy to switch between different execution modes without manually
configuring all parameters.

Examples:
- "fast": Use fastest available model for quick iterations
- "accurate": Use most capable model for important tasks
- "local-only": Only use local runtimes (no cloud APIs)
- "cost-effective": Use cheapest models while maintaining quality
- "development": Local development settings
- "production": Production-ready settings
"""

from copy import deepcopy
from dataclasses import dataclass
from typing import Optional

from .models import StageRunner


@dataclass
class ExecutionProfile:
    """
    Named execution profile with pre-configured settings.
    
    Profiles provide a convenient way to switch between different
    execution modes without manually configuring each parameter.
    """
    # Identity
    id: str
    name: str
    description: str
    
    # Provider/Runtime preferences
    preferred_provider: str = "ollama"
    preferred_model: Optional[str] = None
    preferred_runtime: Optional[str] = None
    fallback_provider: Optional[str] = None
    
    # Execution parameters
    timeout_seconds: int = 1800
    max_retries: int = 2
    allow_cloud: bool = True
    allow_local: bool = True
    
    # Stage-specific overrides
    stage_overrides: dict[str, dict] = None
    
    def __post_init__(self):
        if self.stage_overrides is None:
            self.stage_overrides = {}


# Built-in execution profiles
BUILTIN_PROFILES = {
    "fast": ExecutionProfile(
        id="fast",
        name="Fast Execution",
        description="Use fastest available models for quick iterations",
        preferred_provider="ollama",
        preferred_model="qwen3.5:0.8b",  # Small, fast model
        timeout_seconds=600,
        max_retries=1,
    ),
    
    "accurate": ExecutionProfile(
        id="accurate",
        name="Accurate Execution",
        description="Use most capable models for important tasks",
        preferred_provider="anthropic",
        preferred_model="claude-3-5-sonnet-20241022",
        fallback_provider="openai",
        timeout_seconds=3600,
        max_retries=3,
    ),
    
    "local-only": ExecutionProfile(
        id="local-only",
        name="Local Model",
        description="Use Ollama as the default provider; stage settings remain editable",
        preferred_provider="ollama",
        preferred_model="qwen3:4b",
        allow_cloud=False,
        allow_local=True,
    ),
    
    "cost-effective": ExecutionProfile(
        id="cost-effective",
        name="Cost Effective",
        description="Use cheapest models while maintaining quality",
        preferred_provider="ollama",
        preferred_model="qwen3.5:0.8b",
        fallback_provider="anthropic",
    ),
    
    "development": ExecutionProfile(
        id="development",
        name="Development",
        description="Local development with fast iterations",
        preferred_provider="ollama",
        preferred_model="qwen3.5:0.8b",
        timeout_seconds=1200,
        max_retries=2,
        allow_cloud=True,
        allow_local=True,
    ),
    
    "production": ExecutionProfile(
        id="production",
        name="Production",
        description="Production-ready with high quality models",
        preferred_provider="anthropic",
        preferred_model="claude-3-5-sonnet-20241022",
        fallback_provider="openai",
        timeout_seconds=3600,
        max_retries=3,
    ),
    
    "balanced": ExecutionProfile(
        id="balanced",
        name="Balanced",
        description="Balance between speed and quality",
        preferred_provider="ollama",
        preferred_model="qwen3:4b",
        fallback_provider="anthropic",
        timeout_seconds=1800,
        max_retries=2,
    ),
    
    "avalai": ExecutionProfile(
        id="avalai",
        name="AVALAI",
        description="Use AVALAI API with GPT models",
        preferred_provider="avalai",
        preferred_model="gpt-6.1-terra",
        fallback_provider="ollama",
        timeout_seconds=2400,
        max_retries=2,
        allow_cloud=True,
        allow_local=False,
    ),
    
    "analysis-focused": ExecutionProfile(
        id="analysis-focused",
        name="Analysis Focused",
        description="High-quality models for analysis, faster for implementation",
        preferred_provider="anthropic",
        preferred_model="claude-3-5-sonnet-20241022",
        stage_overrides={
            "analysis": {
                "provider": "anthropic",
                "model": "claude-3-5-sonnet-20241022",
                "timeout_seconds": 3600,
            },
            "backend": {
                "provider": "ollama",
                "model": "qwen3:4b",
                "timeout_seconds": 1200,
            },
            "frontend": {
                "provider": "ollama",
                "model": "qwen3:4b",
                "timeout_seconds": 1200,
            },
            "qa": {
                "provider": "ollama",
                "model": "qwen3.5:0.8b",
                "timeout_seconds": 900,
            },
        }
    ),
}


class ExecutionProfileManager:
    """
    Manages execution profiles.
    
    Provides methods to get, list, and apply execution profiles.
    """
    
    def __init__(self):
        self._profiles = dict(BUILTIN_PROFILES)
    
    def get(self, profile_id: str) -> Optional[ExecutionProfile]:
        """Get a profile by ID."""
        return self._profiles.get(profile_id)
    
    def list_all(self) -> list[ExecutionProfile]:
        """Get all available profiles."""
        return list(self._profiles.values())
    
    def list_ids(self) -> list[str]:
        """Get all profile IDs."""
        return list(self._profiles.keys())
    
    def register(self, profile: ExecutionProfile):
        """Register a custom profile."""
        if profile.id in BUILTIN_PROFILES:
            raise ValueError(f"Cannot override built-in profile '{profile.id}'")
        self._profiles[profile.id] = profile
    
    def apply_to_project(self, profile_id: str, project_config: dict, *, replace_overrides: bool = False) -> dict:
        """
        Apply a profile to a project configuration.
        
        Args:
            profile_id: Profile to apply
            project_config: Project configuration dict
            replace_overrides: Replace stage and agent model overrides so the
                preset takes effect throughout the project. Other settings stay intact.
        
        Returns:
            Updated project configuration
        """
        profile = self.get(profile_id)
        if not profile:
            raise ValueError(f"Profile '{profile_id}' not found")
        
        # Work on a copy: previewing a preset must not mutate the caller's form.
        project_config = deepcopy(project_config)
        if replace_overrides:
            project_config.setdefault("ai_settings", {})["stage_providers"] = {}
            for agent in project_config.get("agents", {}).values():
                agent["provider_override"] = None
                agent["model_override"] = None

        # Update project defaults
        if "ai_settings" not in project_config:
            project_config["ai_settings"] = {}
        
        project_config["ai_settings"]["default_provider"] = profile.preferred_provider
        if profile.preferred_model:
            project_config["ai_settings"]["default_model"] = profile.preferred_model
        
        # Apply stage-specific overrides
        if profile.stage_overrides:
            if "stage_providers" not in project_config["ai_settings"]:
                project_config["ai_settings"]["stage_providers"] = {}
            
            for stage, overrides in profile.stage_overrides.items():
                project_config["ai_settings"]["stage_providers"][stage] = {
                    "provider": overrides.get("provider", profile.preferred_provider),
                    "model": overrides.get("model", profile.preferred_model or ""),
                    "inherit_from_project": False,
                }
        
        # Update agent configs
        if "agents" in project_config:
            for stage, agent_config in project_config["agents"].items():
                # Apply timeout
                agent_config["cli_timeout_seconds"] = profile.timeout_seconds
                agent_config["max_retries"] = profile.max_retries
                
                # Apply stage-specific overrides if present
                if stage in profile.stage_overrides:
                    overrides = profile.stage_overrides[stage]
                    if "timeout_seconds" in overrides:
                        agent_config["cli_timeout_seconds"] = overrides["timeout_seconds"]
        
        return project_config
    
    def get_profile_summary(self, profile_id: str) -> dict:
        """
        Get a human-readable summary of a profile.
        
        Args:
            profile_id: Profile ID
        
        Returns:
            Profile summary dict
        """
        profile = self.get(profile_id)
        if not profile:
            return {"error": f"Profile '{profile_id}' not found"}
        
        return {
            "id": profile.id,
            "name": profile.name,
            "description": profile.description,
            "settings": {
                "provider": profile.preferred_provider,
                "model": profile.preferred_model or "(default)",
                "timeout": f"{profile.timeout_seconds}s",
                "retries": profile.max_retries,
                "allow_cloud": profile.allow_cloud,
                "allow_local": profile.allow_local,
            },
            "stage_overrides": {
                stage: {
                    "provider": overrides.get("provider"),
                    "model": overrides.get("model"),
                }
                for stage, overrides in profile.stage_overrides.items()
            } if profile.stage_overrides else {},
        }


# Global singleton instance
profile_manager = ExecutionProfileManager()
