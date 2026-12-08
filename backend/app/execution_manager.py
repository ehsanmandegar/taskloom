"""
Execution Manager - Unified entry point for all AI agent execution.

This manager coordinates execution across all runtimes (CLI-based and native),
using the configuration hierarchy to determine which runtime, provider, and model
to use for each stage.

Architecture:
    SDLC Orchestrator
      ↓
    ExecutionManager
      ↓
    ConfigurationResolver
      ↓
    RuntimeAdapter.execute()

The ExecutionManager:
- Resolves runtime/provider/model configuration
- Validates configuration before execution
- Selects appropriate RuntimeAdapter
- Tracks execution metadata
- Provides unified error handling
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Optional, Callable

from .models import SDLCProjectConfig, SDLCTask, AgentConfig, AgentResult, Change, TestResults
from .runtime_adapter import ExecutionConfig, ExecutionResult
from .runtime_registry import runtime_registry, RuntimeRegistry
from .provider_registry import provider_registry, ProviderRegistry
from .model_registry import model_registry, ModelRegistry
from .config_resolver import config_resolver, ConfigurationResolver
from .native_agent_runtime import NativeAgentRuntime, ProviderConfig


class ExecutionManager:
    """
    Unified execution manager for all AI agent executions.
    
    This manager provides a single entry point for executing agents,
    regardless of whether they use CLI runtimes (Codex, Claude) or
    the native runtime with API providers (Ollama, AVALAI).
    """
    
    def __init__(
        self,
        runtime_registry: Optional[RuntimeRegistry] = None,
        provider_registry: Optional[ProviderRegistry] = None,
        model_registry: Optional[ModelRegistry] = None,
        config_resolver: Optional[ConfigurationResolver] = None,
    ):
        """
        Initialize execution manager.
        
        Args:
            runtime_registry: Runtime registry instance
            provider_registry: Provider registry instance
            model_registry: Model registry instance
            config_resolver: Configuration resolver instance
        """
        self.runtime_registry = runtime_registry or globals()["runtime_registry"]
        self.provider_registry = provider_registry or globals()["provider_registry"]
        self.model_registry = model_registry or globals()["model_registry"]
        self.config_resolver = config_resolver or globals()["config_resolver"]
    
    async def execute_stage(
        self,
        stage: str,
        task: SDLCTask,
        project: SDLCProjectConfig,
        prompt: str,
        workdir: Path,
        extra_read_dirs: list[Path] = None,
        output_callback: Optional[Callable] = None,
        task_provider: Optional[str] = None,
        task_model: Optional[str] = None,
        task_runtime: Optional[str] = None,
    ) -> AgentResult:
        """
        Execute an SDLC stage with appropriate runtime.
        
        This is the main entry point for all stage execution. It:
        1. Resolves configuration (runtime, provider, model)
        2. Validates configuration
        3. Selects and executes with appropriate runtime
        4. Returns normalized agent result
        
        Args:
            stage: Stage name (e.g., "analysis", "backend", "frontend", "qa")
            task: SDLC task being executed
            project: Project configuration
            prompt: Stage prompt to execute
            workdir: Working directory for execution
            extra_read_dirs: Additional directories agent can read
            output_callback: Optional callback for streaming output
            task_provider: Optional task-level provider override
            task_model: Optional task-level model override
            task_runtime: Optional task-level runtime override
        
        Returns:
            AgentResult: Normalized result with status, changes, tests, etc.
        """
        start_time = time.time()
        
        # Resolve configuration
        resolved, error = await self.config_resolver.resolve(
            stage=stage,
            project=project,
            task_provider=task_provider,
            task_model=task_model,
            task_runtime=task_runtime,
        )
        
        if error:
            # Configuration resolution failed
            return self._error_result(
                stage=stage,
                message=f"Configuration error: {error.message}",
                suggestion=error.suggestion,
            )
        
        # Build execution config
        from .execution_combos import apply_combo_env

        runtime_options = {
            "extra_read_dirs": [str(d) for d in (extra_read_dirs or [])],
        }
        # Gateway credentials (e.g. claude+avalai) travel through env vars
        apply_combo_env(resolved.runtime_id, resolved.provider, runtime_options)

        exec_config = ExecutionConfig(
            workdir=workdir,
            prompt=prompt,
            provider=resolved.provider,
            model=resolved.model,
            tools=[],  # TODO: Get from configuration
            timeout_seconds=resolved.timeout_seconds,
            runtime_specific_options=runtime_options,
        )
        
        # Execute with appropriate runtime
        try:
            if resolved.runtime_id == "native":
                # Use native agent runtime with provider
                result = await self._execute_native(resolved, exec_config, output_callback)
            else:
                # Use CLI runtime adapter
                result = await self._execute_cli(resolved.runtime_id, exec_config, output_callback)
            
            # Convert to AgentResult
            return self._convert_to_agent_result(
                stage=stage,
                result=result,
                resolved=resolved,
                duration=time.time() - start_time,
            )
            
        except Exception as exc:
            return self._error_result(
                stage=stage,
                message=f"Execution failed: {exc}",
            )
    
    async def _execute_native(
        self,
        resolved,
        exec_config: ExecutionConfig,
        output_callback: Optional[Callable],
    ) -> ExecutionResult:
        """Execute with native agent runtime."""
        # Get provider configuration
        provider_config_obj = self.provider_registry.get_provider(resolved.provider)
        if not provider_config_obj:
            raise RuntimeError(f"Provider '{resolved.provider}' not found")
        
        # Get API key
        api_key = self.provider_registry.get_api_key(resolved.provider)
        
        # Create provider config for native runtime
        provider_config = ProviderConfig(
            provider_id=provider_config_obj.provider_id,
            base_url=provider_config_obj.base_url,
            api_key=api_key,
            model=resolved.model,
            timeout=exec_config.timeout_seconds,
        )
        
        # Create and execute native runtime
        native_runtime = NativeAgentRuntime(
            provider=provider_config,
            max_iterations=10,
            temperature=0.3,
        )
        
        return await native_runtime.execute(exec_config, output_callback)
    
    async def _execute_cli(
        self,
        runtime_id: str,
        exec_config: ExecutionConfig,
        output_callback: Optional[Callable],
    ) -> ExecutionResult:
        """Execute with CLI runtime adapter."""
        # Get runtime adapter
        adapter = self.runtime_registry.get(runtime_id)
        if not adapter:
            raise RuntimeError(f"Runtime '{runtime_id}' not found")
        
        # Execute
        return await adapter.execute(exec_config, output_callback)
    
    def _convert_to_agent_result(
        self,
        stage: str,
        result: ExecutionResult,
        resolved,
        duration: float,
    ) -> AgentResult:
        """Convert ExecutionResult to AgentResult."""
        # Parse agent response for structured data
        from .sdlc_runner import parse_agent_report
        report = parse_agent_report(result.output)
        
        # Determine status
        status = "completed" if result.success else "failed"
        if report:
            report_status = report.get("status")
            if report_status in ["completed", "needs_human", "needs_revision", "blocked"]:
                status = report_status
        
        # Extract summary
        summary = str(report.get("summary", "")) if report else result.output[:500]
        if not summary and not result.success:
            summary = result.error_message
        
        # Extract issues
        issues = []
        if report and report.get("issues"):
            issues = [str(i) for i in report.get("issues", [])]
        if not result.success and result.error_message:
            issues.append(result.error_message)
        
        # Build agent result
        return AgentResult(
            agent=stage,
            status=status,
            summary=summary,
            changes=[],  # Will be computed by snapshot comparison
            tests=TestResults(),  # Will be run after agent completes
            recommendations=report.get("recommendations", {}) if report else {},
            issues=issues,
            raw_output=result.output,
        )
    
    def _error_result(
        self,
        stage: str,
        message: str,
        suggestion: str = "",
    ) -> AgentResult:
        """Create an error agent result."""
        full_message = message
        if suggestion:
            full_message = f"{message}\n\nSuggestion: {suggestion}"
        
        return AgentResult(
            agent=stage,
            status="failed",
            summary=message,
            changes=[],
            tests=TestResults(),
            recommendations={},
            issues=[full_message],
            raw_output="",
        )
    
    # ========== Validation ==========
    
    async def validate_configuration(
        self,
        stage: str,
        project: SDLCProjectConfig,
        task_provider: Optional[str] = None,
        task_model: Optional[str] = None,
        task_runtime: Optional[str] = None,
    ) -> tuple[bool, str]:
        """
        Validate stage configuration before execution.
        
        Args:
            stage: Stage name
            project: Project configuration
            task_provider: Optional provider override
            task_model: Optional model override
            task_runtime: Optional runtime override
        
        Returns:
            tuple: (is_valid, error_message)
        """
        resolved, error = await self.config_resolver.resolve(
            stage=stage,
            project=project,
            task_provider=task_provider,
            task_model=task_model,
            task_runtime=task_runtime,
        )
        
        if error:
            return False, f"{error.message} ({error.suggestion})"
        
        return True, ""
    
    # ========== Info ==========
    
    async def get_execution_info(
        self,
        stage: str,
        project: SDLCProjectConfig,
    ) -> dict:
        """
        Get information about how a stage would be executed.
        
        Useful for UI display and debugging.
        
        Args:
            stage: Stage name
            project: Project configuration
        
        Returns:
            dict: Execution information
        """
        resolved, error = await self.config_resolver.resolve(stage, project)
        
        if error:
            return {
                "valid": False,
                "error": error.message,
                "suggestion": error.suggestion,
            }
        
        # Get runtime info
        runtime_info = None
        if resolved.runtime_id == "native":
            runtime_info = {
                "runtime_id": "native",
                "display_name": "TaskLoom Native Agent Runtime",
                "type": "native",
            }
        else:
            adapter = self.runtime_registry.get(resolved.runtime_id)
            if adapter:
                info = await adapter.get_info()
                runtime_info = {
                    "runtime_id": info.runtime_id,
                    "display_name": info.display_name,
                    "version": info.version,
                    "status": info.status.value,
                }
        
        # Get provider info
        provider_info = None
        provider_config = self.provider_registry.get_provider(resolved.provider)
        if provider_config:
            status, message = await self.provider_registry.test_connection(resolved.provider)
            provider_info = {
                "provider_id": provider_config.provider_id,
                "display_name": provider_config.display_name,
                "type": provider_config.provider_type.value,
                "status": status.value,
                "message": message,
            }
        
        # Get model info
        model_info = None
        model = self.model_registry.get_model(resolved.model)
        if model:
            model_info = {
                "model_id": model.model_id,
                "display_name": model.display_name,
                "family": model.model_family,
                "capabilities": model.capabilities.to_dict(),
            }
        
        return {
            "valid": True,
            "stage": stage,
            "runtime": runtime_info,
            "provider": provider_info,
            "model": model_info,
            "configuration_sources": {
                "provider": resolved.provider_source,
                "model": resolved.model_source,
                "runtime": resolved.runtime_source,
            },
            "is_overridden": resolved.is_overridden,
            "workdir": resolved.workdir,
            "timeout_seconds": resolved.timeout_seconds,
        }


# Global singleton instance
execution_manager = ExecutionManager()
