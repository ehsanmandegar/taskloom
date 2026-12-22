"""
Hermes Agent Runtime Adapter - Integrates Hermes Agent CLI as a Runtime.

Hermes Agent is an open-source, self-improving AI agent framework by Nous Research.
It features a built-in learning loop that creates skills from experience and improves
them during use.

Key Features:
- Self-improving agent (learns skills from experience)
- Provider-agnostic (OpenAI, Anthropic, OpenRouter, 200+ models)
- Persistent memory across sessions
- Multi-platform (terminal, desktop, messaging, IDEs)
- Skill marketplace and self-learning
- MCP integration

CLI Documentation: https://hermes-agent.nousresearch.com/docs/user-guide/cli
"""

import asyncio
import shutil
import time
import json
import re
from pathlib import Path
from typing import Optional

from .runtime_adapter import (
    RuntimeAdapter,
    RuntimeInfo,
    RuntimeStatus,
    ExecutionConfig,
    ExecutionResult,
    parse_exit_code,
    validate_workdir,
    sanitize_session_id,
)
from .services import command


class HermesRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for Hermes Agent CLI.
    
    Hermes Agent is unique among coding agents:
    - Self-improving: Creates and refines skills from experience
    - Persistent memory: Builds a model of the user across sessions
    - Provider-agnostic: Works with any LLM provider
    - Skill system: Open-standard skills that improve during use
    
    For TaskLoom, Hermes can learn project-specific patterns and improve
    its performance on similar tasks over time.
    """
    
    def __init__(self):
        self._executable = "hermes"
        self._cached_version: Optional[str] = None
        self._cached_config: Optional[dict] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "hermes"
    
    def display_name(self) -> str:
        return "Hermes Agent"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete Hermes Agent information and status."""
        executable_path = shutil.which(self._executable)
        
        if not executable_path:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.not_installed,
                error_message="Hermes Agent not found on PATH. Install: npm install -g hermes-agent",
                supported_providers=["openai", "anthropic", "openrouter", "ollama", "openai_compatible"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "mcp_servers": True,
                    "self_improving": True,
                    "skill_learning": True,
                    "persistent_memory": True,
                    "provider_agnostic": True,
                }
            )
        
        # Get version
        version = await self._get_version_internal()
        
        # Check configuration (try to get config)
        try:
            await self._get_config_internal()
            status = RuntimeStatus.available
            error_msg = ""
        except Exception as exc:
            status = RuntimeStatus.not_configured
            error_msg = f"Hermes Agent not configured: {exc}. Run: hermes setup --portal"
        
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=status,
            version=version,
            executable_path=executable_path,
            error_message=error_msg,
            supported_providers=["openai", "anthropic", "openrouter", "ollama", "openai_compatible"],
            capabilities={
                "streaming": True,
                "session_continuation": True,
                "tool_calling": True,
                "mcp_servers": True,
                "self_improving": True,
                "skill_learning": True,
                "persistent_memory": True,
                "provider_agnostic": True,
                "background_sessions": True,
            }
        )
    
    async def is_available(self) -> bool:
        """Quick check if Hermes Agent is available."""
        if not shutil.which(self._executable):
            return False
        
        # If we have cached config, trust it
        if self._cached_config:
            return True
        
        # Otherwise do a quick version check
        try:
            version = await self._get_version_internal()
            return version != "unknown"
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get Hermes Agent version."""
        if self._cached_version:
            return self._cached_version
        return await self._get_version_internal()
    
    async def _get_version_internal(self) -> str:
        """Internal version detection."""
        try:
            code, output = await command(
                [self._executable, "--version"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                # Output format: "0.2.0" or "hermes version 0.2.0"
                match = re.search(r'\d+\.\d+\.\d+', output.strip())
                if match:
                    version = match.group(0)
                    self._cached_version = version
                    return version
        except Exception:
            pass
        return "unknown"
    
    async def _get_config_internal(self) -> dict:
        """Internal configuration check."""
        try:
            # Try to get configuration info
            code, output = await command(
                [self._executable, "config", "list"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                self._cached_config = {"configured": True}
                return self._cached_config
        except Exception:
            pass
        return {}
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for Hermes Agent."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"Hermes Agent does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Model is optional (Hermes has defaults)
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """
        Hermes Agent supports multiple providers.
        
        As a provider-agnostic framework, Hermes works with:
        - OpenAI
        - Anthropic
        - OpenRouter (200+ models)
        - Ollama (local models)
        - Any OpenAI-compatible API
        """
        return ["openai", "anthropic", "openrouter", "ollama", "openai_compatible", "runtime_managed"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """Execute Hermes Agent with the given configuration."""
        start_time = time.time()
        
        # Validate config
        valid, error = self.validate_config(config)
        if not valid:
            return ExecutionResult(
                exit_code=2,
                output="",
                success=False,
                error_message=f"Configuration validation failed: {error}",
                duration_seconds=time.time() - start_time
            )
        
        # Build command
        args = self._build_command(config)
        
        # Execute
        try:
            if output_callback:
                # Set output handler for streaming
                from .services import _command_output_handler
                token = _command_output_handler.set(output_callback)
                try:
                    exit_code, output = await command(
                        args,
                        config.workdir,
                        timeout=config.timeout_seconds
                    )
                finally:
                    _command_output_handler.reset(token)
            else:
                exit_code, output = await command(
                    args,
                    config.workdir,
                    timeout=config.timeout_seconds
                )
            
            duration = time.time() - start_time
            success, error_msg = parse_exit_code(exit_code, self.runtime_id())
            
            # Extract task ID if present
            task_id = self._extract_task_id(output)
            
            return ExecutionResult(
                exit_code=exit_code,
                output=output,
                success=success,
                error_message=error_msg,
                duration_seconds=duration,
                metadata={
                    "runtime": self.runtime_id(),
                    "provider": config.provider,
                    "model": config.model,
                    "task_id": task_id,
                }
            )
            
        except asyncio.TimeoutError:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"Hermes Agent execution timed out after {config.timeout_seconds}s",
                duration_seconds=duration
            )
        except Exception as exc:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"Hermes Agent execution failed: {exc}",
                duration_seconds=duration
            )
    
    def _build_command(self, config: ExecutionConfig) -> list[str]:
        """
        Build the Hermes Agent CLI command.
        
        Format:
            hermes chat [--model <model>] [--provider <provider>] 
                       [--non-interactive] [--task <description>] 
                       [--background] <prompt>
        
        Key features:
        - --model: Specify model
        - --provider: Specify provider (openai, anthropic, openrouter, ollama)
        - --non-interactive: Run without TUI (for SDLC)
        - --task: Short task description
        - --background: Run as background session
        - --quiet: Suppress verbose logging
        """
        args = [self._executable, "chat"]
        
        # Non-interactive mode (no TUI)
        args.append("--non-interactive")
        
        # Quiet mode (suppress verbose logging)
        args.append("--quiet")
        
        # Provider selection
        if config.provider and config.provider != "runtime_managed":
            # Map provider names to Hermes provider format
            provider_map = {
                "openai": "openai",
                "anthropic": "anthropic",
                "openai_compatible": "openrouter",  # Use OpenRouter for compatible APIs
                "ollama": "ollama",
                "openrouter": "openrouter",
            }
            hermes_provider = provider_map.get(config.provider, config.provider)
            args.extend(["--provider", hermes_provider])
        
        # Model selection
        if config.model:
            args.extend(["--model", config.model])
        
        # Task description (helps Hermes organize its work)
        task_desc = config.runtime_specific_options.get("task_description")
        if task_desc:
            args.extend(["--task", task_desc])
        
        # Background mode (for long-running tasks)
        if config.runtime_specific_options.get("background", False):
            args.append("--background")
        
        # Session ID for continuation
        if config.session_id:
            session = sanitize_session_id(config.session_id)
            if session:
                args.extend(["--session", session])
        
        # Prompt (must be last)
        args.append(config.prompt)
        
        return args
    
    def _extract_task_id(self, output: str) -> Optional[str]:
        """
        Extract task ID from Hermes output.
        
        Hermes outputs task IDs for tracking and continuation.
        Format: task_xxxxx or bg_xxxxx_xxxxx for background tasks
        """
        # Look for task IDs
        match = re.search(r'(?:task|bg)_[a-z0-9_]+', output)
        if match:
            return match.group(0)
        return None
    
    # ========== Advanced Features ==========
    
    def supports_streaming(self) -> bool:
        return True
    
    def supports_session_continuation(self) -> bool:
        return True
    
    def supports_tool_calling(self) -> bool:
        return True
    
    # ========== Helpers ==========
    
    async def get_available_models(self) -> list[str]:
        """
        Get available models from Hermes.
        
        Note: Hermes doesn't have a direct model listing command,
        but supports any model from its configured providers.
        
        Returns:
            list[str]: List of common model identifiers
        """
        # Return common models that Hermes typically supports
        return [
            "gpt-4",
            "gpt-3.5-turbo",
            "claude-3-5-sonnet-20241022",
            "claude-3-5-haiku-20241022",
            "llama-3.1-70b",
            "mixtral-8x7b",
        ]
    
    async def get_skills(self) -> list[dict]:
        """
        Get learned skills from Hermes.
        
        Returns:
            list[dict]: Skill information
        """
        try:
            code, output = await command(
                [self._executable, "skill", "list"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                # Parse skill list (format TBD based on actual CLI output)
                return []  # Placeholder
        except Exception:
            pass
        return []
    
    async def get_memory_stats(self) -> dict:
        """
        Get memory statistics from Hermes.
        
        Returns:
            dict: Memory usage and statistics
        """
        try:
            code, output = await command(
                [self._executable, "memory", "stats"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                # Parse memory stats
                return {}  # Placeholder
        except Exception:
            pass
        return {}
