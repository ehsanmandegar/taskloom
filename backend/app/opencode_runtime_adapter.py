"""
OpenCode Runtime Adapter - Integrates OpenCode CLI as a Runtime.

OpenCode is an open-source coding agent that runs from the terminal with support
for multiple AI providers (OpenAI, Anthropic, Ollama, etc.). It provides agent mode
with autonomous multi-step task execution.

Key Features:
- Provider-agnostic (supports 200+ models)
- Agent mode for autonomous task execution
- Session management and continuation
- MCP server integration
- File operations and tool calling
- JSON output format for scripting

CLI Documentation: https://opencode.ai/docs/cli/commands
"""

import asyncio
import shutil
import time
import json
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


class OpenCodeRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for OpenCode CLI.
    
    OpenCode is a provider-agnostic coding agent that works with any AI provider.
    Unlike Codex (OpenAI-only) or Claude (Anthropic-only), OpenCode can use:
    - OpenAI models
    - Anthropic Claude
    - Ollama (local models)
    - OpenRouter
    - Any OpenAI-compatible API
    
    This adapter uses the `opencode run` command for non-interactive execution,
    which is perfect for TaskLoom's orchestrated SDLC workflow.
    """
    
    def __init__(self):
        self._executable = "opencode"
        self._cached_version: Optional[str] = None
        self._cached_models: Optional[list] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "opencode"
    
    def display_name(self) -> str:
        return "OpenCode CLI"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete OpenCode CLI information and status."""
        executable_path = shutil.which(self._executable)
        
        if not executable_path:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.not_installed,
                error_message="OpenCode CLI not found on PATH. Install: npm install -g @opencode/cli",
                supported_providers=["openai", "anthropic", "ollama", "openai_compatible"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "mcp_servers": True,
                    "agent_mode": True,
                    "provider_agnostic": True,
                }
            )
        
        # Get version
        version = await self._get_version_internal()
        
        # Check configuration
        try:
            # Try to list available models to verify configuration
            await self._get_models_internal()
            status = RuntimeStatus.available
            error_msg = ""
        except Exception as exc:
            status = RuntimeStatus.not_configured
            error_msg = f"OpenCode CLI not configured: {exc}"
        
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=status,
            version=version,
            executable_path=executable_path,
            error_message=error_msg,
            supported_providers=["openai", "anthropic", "ollama", "openai_compatible"],
            capabilities={
                "streaming": True,
                "session_continuation": True,
                "tool_calling": True,
                "mcp_servers": True,
                "agent_mode": True,
                "provider_agnostic": True,
                "auto_approval": True,
            }
        )
    
    async def is_available(self) -> bool:
        """Quick check if OpenCode is available."""
        if not shutil.which(self._executable):
            return False
        
        # If we have cached models, trust it
        if self._cached_models:
            return True
        
        # Otherwise do a quick version check
        try:
            version = await self._get_version_internal()
            return version != "unknown"
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get OpenCode CLI version."""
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
                # Output format: "2.1.0" or "@opencode/cli version 2.1.0"
                version = output.strip().split()[-1]
                self._cached_version = version
                return version
        except Exception:
            pass
        return "unknown"
    
    async def _get_models_internal(self) -> list:
        """Internal model discovery via `opencode models` (plain text, one
        provider/model per line; --format json is not supported)."""
        try:
            code, output = await command(
                [self._executable, "models"],
                Path.cwd(),
                timeout=15
            )
            if code == 0:
                models = [
                    {"id": line.strip()}
                    for line in output.splitlines()
                    if line.strip() and "/" in line.strip()
                ]
                self._cached_models = models
                return models
        except Exception:
            pass
        return []
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for OpenCode."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"OpenCode does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Model is optional (OpenCode has defaults)
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """
        OpenCode supports multiple providers.
        
        Unlike Codex (OpenAI-only) or Claude (Anthropic-only), OpenCode is
        provider-agnostic and can work with any configured provider.
        """
        return ["openai", "anthropic", "ollama", "openai_compatible", "runtime_managed"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """Execute OpenCode CLI with the given configuration."""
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
            
            # Extract session ID if present for continuation
            session_id = self._extract_session_id(output)
            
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
                    "session_id": session_id,
                }
            )
            
        except asyncio.TimeoutError:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"OpenCode execution timed out after {config.timeout_seconds}s",
                duration_seconds=duration
            )
        except Exception as exc:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"OpenCode execution failed: {exc}",
                duration_seconds=duration
            )
    
    def _build_command(self, config: ExecutionConfig) -> list[str]:
        """
        Build the OpenCode CLI command.
        
        Format:
            opencode run [--model <model>] [--session <session_id>] [--continue] 
                        [--auto] [--archived] [--format json] --file <files> <prompt>
        
        Key flags:
        - --model: Specify model (e.g., "anthropic/claude-sonnet-5-5")
        - --session: Continue a specific session
        - --continue: Continue the last session
        - --auto: Auto-approve permissions (useful for SDLC)
        - --archived: Create session archived (for CI/scripts)
        - --format json: Output as newline-delimited JSON
        """
        args = [self._executable, "run"]
        
        # Model selection (OpenCode uses provider/model format)
        if config.model:
            # Format: "anthropic/claude-sonnet-5-5" or just "gpt-4"
            if config.provider and "/" not in config.model:
                model_spec = f"{config.provider}/{config.model}"
            else:
                model_spec = config.model
            args.extend(["--model", model_spec])
        
        # Session continuation
        if config.session_id:
            session = sanitize_session_id(config.session_id)
            if session:
                args.extend(["--session", session])
        
        # Auto-approve permissions (for SDLC automated execution)
        args.append("--auto")

        # JSON output format (easier to parse)
        args.extend(["--format", "json"])
        
        # Attach specific files if requested
        file_attachments = config.runtime_specific_options.get("file_attachments", [])
        for file_path in file_attachments:
            args.extend(["--file", str(file_path)])
        
        # Agent mode (if requested)
        agent_name = config.runtime_specific_options.get("agent")
        if agent_name:
            args.extend(["--agent", agent_name])
        
        # Prompt (must be last)
        args.append(config.prompt)
        
        return args
    
    def _extract_session_id(self, output: str) -> Optional[str]:
        """
        Extract session ID from OpenCode output for continuation.
        
        OpenCode outputs session IDs in format: ses_xxxxx
        """
        import re
        match = re.search(r'ses_[a-z0-9]{6,}', output)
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
        Get available models from OpenCode.
        
        Returns:
            list[str]: List of model identifiers
        """
        if self._cached_models:
            return [m.get("id", "") for m in self._cached_models if m.get("id")]
        
        models = await self._get_models_internal()
        return [m.get("id", "") for m in models if m.get("id")]
    
    async def get_auth_status(self) -> dict:
        """
        Get authentication status for configured providers.
        
        Returns:
            dict: Provider authentication status
        """
        try:
            code, output = await command(
                [self._executable, "auth", "list", "--format", "json"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                return json.loads(output)
        except Exception:
            pass
        return {}
    
    async def list_mcp_servers(self) -> list[dict]:
        """
        List configured MCP servers.
        
        Returns:
            list[dict]: MCP server configurations
        """
        try:
            code, output = await command(
                [self._executable, "mcp", "list", "--format", "json"],
                Path.cwd(),
                timeout=10
            )
            if code == 0:
                return json.loads(output)
        except Exception:
            pass
        return []
