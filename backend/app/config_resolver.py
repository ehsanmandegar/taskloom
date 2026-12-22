"""
Configuration Resolver - Resolves runtime and model configuration from hierarchy.

This module implements the configuration resolution logic that determines which
runtime, provider, and model to use for a specific SDLC stage execution.

Configuration hierarchy (highest to lowest priority):
1. Task-level overrides (from task execution request)
2. Agent-level overrides (AgentConfig.provider_override, model_override)
3. Stage-level settings (ProjectAISettings.stage_providers)
4. Project defaults (ProjectAISettings.default_provider, default_model)
5. Global defaults (environment variables, hardcoded fallbacks)

The resolver validates the resolved configuration against available runtimes
and provides clear error messages when configuration is invalid.
"""

from dataclasses import dataclass
from typing import Optional

from .models import SDLCProjectConfig, AgentConfig, ProjectAISettings
from .runtime_registry import runtime_registry


@dataclass
class ResolvedConfig:
    """
    Resolved configuration for SDLC stage execution.
    
    This contains the final, validated configuration after applying
    the entire hierarchy and validating against available runtimes.
    """
    # What to run
    stage: str
    provider: str
    model: str
    runtime_id: str
    
    # Where it came from (for debugging)
    provider_source: str  # "task", "agent", "stage", "project", "global"
    model_source: str     # "task", "agent", "stage", "project", "global"
    runtime_source: str   # "explicit", "auto_selected"
    
    # Configuration context
    is_overridden: bool   # True if any level overrode project defaults
    workdir: str
    timeout_seconds: int
    
    # Agent config (for additional settings)
    agent_config: AgentConfig


@dataclass
class ResolutionError:
    """Error during configuration resolution."""
    stage: str
    error_type: str  # "runtime_unavailable", "provider_unsupported", "model_invalid", "config_invalid"
    message: str
    suggestion: str = ""


class ConfigurationResolver:
    """
    Resolves runtime, provider, and model configuration for SDLC stages.
    
    This class implements the configuration hierarchy logic and validates
    resolved configuration against available runtimes.
    """
    
    def __init__(self, registry=None):
        """
        Initialize configuration resolver.
        
        Args:
            registry: RuntimeRegistry instance (defaults to global singleton)
        """
        self.registry = registry or runtime_registry
    
    async def resolve(
        self,
        stage: str,
        project: SDLCProjectConfig,
        task_provider: Optional[str] = None,
        task_model: Optional[str] = None,
        task_runtime: Optional[str] = None
    ) -> tuple[Optional[ResolvedConfig], Optional[ResolutionError]]:
        """
        Resolve configuration for a stage execution.
        
        Args:
            stage: Stage name (e.g., "analysis", "backend")
            project: Project configuration
            task_provider: Optional task-level provider override
            task_model: Optional task-level model override
            task_runtime: Optional task-level runtime override
        
        Returns:
            tuple: (ResolvedConfig, None) on success, (None, ResolutionError) on failure
        """
        # Get agent config for this stage
        agent_config = project.agents.get(stage)
        if not agent_config:
            return None, ResolutionError(
                stage=stage,
                error_type="config_invalid",
                message=f"Stage '{stage}' not found in project configuration",
                suggestion="Check project configuration and ensure stage exists"
            )
        
        if not agent_config.enabled:
            return None, ResolutionError(
                stage=stage,
                error_type="config_invalid",
                message=f"Stage '{stage}' is disabled in project configuration",
                suggestion="Enable stage in project settings"
            )
        
        # Resolve provider and model through hierarchy
        provider, model, provider_source, model_source, is_overridden = self._resolve_provider_and_model(
            stage, project, agent_config, task_provider, task_model
        )
        
        # Resolve runtime
        runtime_id, runtime_source, runtime_error = await self._resolve_runtime(
            provider, task_runtime, agent_config
        )
        
        if runtime_error:
            return None, runtime_error
        
        # Validate runtime supports provider
        if not self.registry.supports_provider(runtime_id, provider):
            return None, ResolutionError(
                stage=stage,
                error_type="provider_unsupported",
                message=f"Runtime '{runtime_id}' does not support provider '{provider}'",
                suggestion=f"Use one of these runtimes: {', '.join(self.registry.find_runtimes_for_provider(provider))}"
            )
        
        # Validate runtime is available
        valid, error = await self.registry.validate_runtime(runtime_id)
        if not valid:
            return None, ResolutionError(
                stage=stage,
                error_type="runtime_unavailable",
                message=error,
                suggestion="Install or configure the runtime"
            )
        
        # Get workdir
        workdir = project.stage_path(stage)
        if not workdir:
            return None, ResolutionError(
                stage=stage,
                error_type="config_invalid",
                message=f"No working directory configured for stage '{stage}'",
                suggestion="Set project_path or repository for this stage"
            )
        
        # Build resolved config
        resolved = ResolvedConfig(
            stage=stage,
            provider=provider,
            model=model,
            runtime_id=runtime_id,
            provider_source=provider_source,
            model_source=model_source,
            runtime_source=runtime_source,
            is_overridden=is_overridden,
            workdir=workdir,
            timeout_seconds=agent_config.cli_timeout_seconds,
            agent_config=agent_config
        )
        
        return resolved, None
    
    def _resolve_provider_and_model(
        self,
        stage: str,
        project: SDLCProjectConfig,
        agent_config: AgentConfig,
        task_provider: Optional[str],
        task_model: Optional[str]
    ) -> tuple[str, str, str, str, bool]:
        """
        Resolve provider and model through configuration hierarchy.
        
        Returns:
            tuple: (provider, model, provider_source, model_source, is_overridden)
        """
        # 1. Task-level overrides (highest priority)
        # If task_provider is given, use it; otherwise if only task_model is given,
        # use the provider from agent/stage/project but override the model
        if task_provider or task_model:
            if task_provider:
                provider = task_provider.strip().lower()
                model = task_model.strip() if task_model else ""
                
                if not model:
                    # Use project default model if provider matches
                    if provider == project.ai_settings.default_provider:
                        model = project.ai_settings.default_model
                    else:
                        # Fallback to provider-specific default
                        model = self._get_provider_default_model(provider)
                
                return provider, model, "task", "task" if task_model else "project", True
            else:
                # Only task_model provided - use provider from lower levels
                # Get provider from agent/stage/project
                if agent_config.provider_override:
                    provider = agent_config.provider_override.strip().lower()
                    provider_source = "agent"
                elif stage in project.ai_settings.stage_providers:
                    stage_config = project.ai_settings.stage_providers[stage]
                    if not stage_config.inherit_from_project:
                        provider = stage_config.provider.strip().lower()
                        provider_source = "stage"
                    else:
                        provider = project.ai_settings.default_provider.strip().lower()
                        provider_source = "project"
                else:
                    provider = project.ai_settings.default_provider.strip().lower()
                    provider_source = "project"
                
                model = task_model.strip()
                return provider, model, provider_source, "task", True
        
        # 2. Agent-level overrides
        if agent_config.provider_override:
            provider = agent_config.provider_override.strip().lower()
            model = agent_config.model_override.strip() if agent_config.model_override else ""
            
            if not model:
                # Use project default model if provider matches
                if provider == project.ai_settings.default_provider:
                    model = project.ai_settings.default_model
                else:
                    # Fallback to provider-specific default
                    model = self._get_provider_default_model(provider)
            
            return provider, model, "agent", "agent" if agent_config.model_override else "project", True
        
        # 3. Stage-level settings
        ai_settings = project.ai_settings
        if stage in ai_settings.stage_providers:
            stage_config = ai_settings.stage_providers[stage]
            if not stage_config.inherit_from_project:
                # Stage has explicit override
                provider = stage_config.provider.strip().lower()
                model = stage_config.model.strip() if stage_config.model else self._get_provider_default_model(provider)
                return provider, model, "stage", "stage", True
        
        # 4. Project defaults
        provider = ai_settings.default_provider.strip().lower()
        model = ai_settings.default_model.strip()
        
        if not model:
            model = self._get_provider_default_model(provider)
        
        return provider, model, "project", "project", False
    
    async def _resolve_runtime(
        self,
        provider: str,
        task_runtime: Optional[str],
        agent_config: AgentConfig
    ) -> tuple[Optional[str], str, Optional[ResolutionError]]:
        """
        Resolve which runtime to use.
        
        Priority:
        1. Task-level runtime override
        2. Auto-select based on provider and agent.runner preference
        
        Returns:
            tuple: (runtime_id, source, error)
        """
        # 1. Task-level runtime override
        if task_runtime:
            runtime_id = task_runtime.strip().lower()
            if not self.registry.get(runtime_id):
                return None, "", ResolutionError(
                    stage="",
                    error_type="runtime_unavailable",
                    message=f"Runtime '{runtime_id}' not found",
                    suggestion=f"Available runtimes: {', '.join(self.registry.list_ids())}"
                )
            return runtime_id, "explicit", None
        
        # 2. Auto-select based on provider and agent.runner
        # Legacy runner field takes precedence if set
        from .models import StageRunner
        if agent_config.runner != StageRunner.auto:
            # Map legacy runner to runtime_id
            legacy_map = {
                StageRunner.codex: "codex",
                StageRunner.claude: "claude",
                StageRunner.ollama: "ollama",
                StageRunner.opencode: "opencode",
                StageRunner.hermes: "hermes",
            }
            runtime_id = legacy_map.get(agent_config.runner)
            if runtime_id and runtime_id in self.registry.list_ids():
                # Verify it supports the provider
                if not self.registry.supports_provider(runtime_id, provider):
                    # The named runner cannot serve this provider; fall through
                    # to auto-selection below instead of failing outright.
                    runtime_id = None
                else:
                    return runtime_id, "explicit", None
        
        # Auto-select: find first available runtime for provider
        adapter = await self.registry.auto_select_runtime(provider)
        if adapter:
            return adapter.runtime_id(), "auto_selected", None
        
        # No runtime available for this provider
        compatible = self.registry.find_runtimes_for_provider(provider)
        if compatible:
            return None, "", ResolutionError(
                stage="",
                error_type="runtime_unavailable",
                message=f"No available runtime for provider '{provider}'",
                suggestion=f"Install one of: {', '.join(compatible)}"
            )
        else:
            return None, "", ResolutionError(
                stage="",
                error_type="provider_unsupported",
                message=f"Provider '{provider}' is not supported by any runtime",
                suggestion=f"Use one of: {', '.join(self._get_all_supported_providers())}"
            )
    
    def _get_provider_default_model(self, provider: str) -> str:
        """Get default model for a provider."""
        defaults = {
            "ollama": "qwen3.5:0.8b",
            "openai": "gpt-4",
            "anthropic": "claude-3-5-sonnet-20241022",
            "codex": "codex",
            "claude": "claude",
            "avalai": "gpt-6.1-terra",
        }
        return defaults.get(provider, "")
    
    def _get_all_supported_providers(self) -> list[str]:
        """Get all providers supported by any runtime."""
        providers = set()
        for adapter in self.registry.list_all():
            providers.update(adapter.supported_providers())
        return sorted(providers)
    
    async def get_resolution_summary(
        self,
        stage: str,
        project: SDLCProjectConfig,
        task_provider: Optional[str] = None,
        task_model: Optional[str] = None,
        task_runtime: Optional[str] = None
    ) -> dict:
        """
        Get a human-readable summary of configuration resolution.
        
        Useful for debugging and UI display.
        
        Returns:
            dict: Summary with resolution details
        """
        resolved, error = await self.resolve(
            stage, project, task_provider, task_model, task_runtime
        )
        
        if error:
            return {
                "success": False,
                "stage": stage,
                "error": {
                    "type": error.error_type,
                    "message": error.message,
                    "suggestion": error.suggestion,
                }
            }
        
        return {
            "success": True,
            "stage": stage,
            "configuration": {
                "provider": resolved.provider,
                "model": resolved.model,
                "runtime": resolved.runtime_id,
            },
            "sources": {
                "provider": resolved.provider_source,
                "model": resolved.model_source,
                "runtime": resolved.runtime_source,
            },
            "overridden": resolved.is_overridden,
            "workdir": resolved.workdir,
            "timeout": resolved.timeout_seconds,
        }


# Global singleton instance
config_resolver = ConfigurationResolver()
