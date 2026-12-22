"""
Claude Runtime Adapter - Integrates Claude Code CLI as a Runtime.

This adapter wraps the Claude Code CLI to implement the RuntimeAdapter interface,
isolating all Claude-specific logic from the SDLC orchestrator.
"""

import asyncio
import os
import re
import shutil
import time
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


class ClaudeRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for Claude Code CLI.
    
    Claude Code is Anthropic's coding agent CLI that works with Claude models
    via the Claude API. It supports:
    - MCP server integration
    - Session continuation
    - Tool calling
    - Accept edits mode (for SDLC, allows file edits but restricts shell commands)
    """
    
    def __init__(self):
        self._executable = "claude"
        self._cached_version: Optional[str] = None
        self._cached_models: Optional[list[str]] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "claude"
    
    def display_name(self) -> str:
        return "Claude Code CLI"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete Claude Code CLI information and status."""
        executable_path = shutil.which(self._executable)
        
        if not executable_path:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.not_installed,
                error_message="Claude Code CLI not found on PATH. Install it from: https://docs.anthropic.com/claude/docs/claude-cli",
                supported_providers=["anthropic"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "mcp_servers": True,
                    "accept_edits_mode": True,
                }
            )
        
        # Get version
        version = await self._get_version_internal()
        
        # Check if CLI is configured (has API key)
        try:
            # Try to get model list as a configuration check
            await self._get_models_internal()
            status = RuntimeStatus.available
            error_msg = ""
        except Exception as exc:
            status = RuntimeStatus.not_configured
            error_msg = f"Claude CLI not configured: {exc}"
        
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=status,
            version=version,
            executable_path=executable_path,
            error_message=error_msg,
            supported_providers=["anthropic"],
            capabilities={
                "streaming": True,
                "session_continuation": True,
                "tool_calling": True,
                "mcp_servers": True,
                "accept_edits_mode": True,
            }
        )
    
    async def is_available(self) -> bool:
        """Quick check if Claude Code CLI is available."""
        if not shutil.which(self._executable):
            return False
        
        # If we have cached models, trust it
        if self._cached_models:
            return True
        
        # Otherwise do a quick version check (doesn't require API)
        try:
            version = await self._get_version_internal()
            return version != "unknown"
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get Claude Code CLI version."""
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
                # Output format: "Claude Code CLI version 1.2.3" or "1.2.3"
                # Extract version number
                match = re.search(r'\d+\.\d+\.\d+', output.strip())
                if match:
                    version = match.group(0)
                    self._cached_version = version
                    return version
        except Exception:
            pass
        return "unknown"
    
    async def _get_models_internal(self) -> list[str]:
        """Internal model discovery."""
        try:
            # Claude CLI may have a command to list models
            # For now, return known Claude models
            # TODO: Use actual CLI command if available
            models = [
                "claude-3-5-sonnet-20241022",
                "claude-3-5-haiku-20241022",
                "claude-3-opus-20240229",
            ]
            self._cached_models = models
            return models
        except Exception:
            return []
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for Claude."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"Claude Code CLI does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Model validation is done by CompatibilityValidator
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """Claude Code runs Anthropic models, and any Anthropic-compatible
        endpoint (e.g. AvalAI) when ANTHROPIC_BASE_URL is configured."""
        return ["anthropic", "claude", "avalai", "anthropic_avalai"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """Execute Claude Code CLI with the given configuration."""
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
        
        # Environment: an Anthropic-compatible gateway (e.g. AvalAI) is
        # attached purely through env vars.
        env = dict(os.environ)
        extra_env = config.runtime_specific_options.get("env") or {}
        env.update({str(k): str(v) for k, v in extra_env.items()})
        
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
                        timeout=config.timeout_seconds,
                        env=env,
                    )
                finally:
                    _command_output_handler.reset(token)
            else:
                exit_code, output = await command(
                    args,
                    config.workdir,
                    timeout=config.timeout_seconds,
                    env=env,
                )
            
            duration = time.time() - start_time
            
            # Parse exit code
            success, error_msg = parse_exit_code(exit_code)
            
            # Extract session ID if present for continuation
            session_id = self._extract_session_id(output)
            
            return ExecutionResult(
                exit_code=exit_code,
                output=output,
                success=success,
                error_message=error_msg,
                duration_seconds=duration,
                metadata={
                    "session_id": session_id,
                    "model": config.model,
                    "provider": config.provider,
                }
            )
            
        except asyncio.TimeoutError:
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"Claude Code CLI execution timed out after {config.timeout_seconds}s",
                duration_seconds=time.time() - start_time
            )
        except Exception as exc:
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"Claude Code CLI execution failed: {exc}",
                duration_seconds=time.time() - start_time
            )
    
    def _build_command(self, config: ExecutionConfig) -> list[str]:
        """
        Build Claude Code CLI command (2.x syntax).
        
        Format:
            claude -p <prompt> --model <model> [--resume <session_id>] [--permission-mode acceptEdits]
        
        Notes:
        - `-p` (print mode) runs non-interactively, which is what the
          orchestrated SDLC workflow needs.
        - `--permission-mode acceptEdits` lets the agent edit files while
          shell commands still require approval (auto-denied in headless).
        - Local/custom models reach Claude Code only through an
          Anthropic-compatible gateway configured via ANTHROPIC_BASE_URL.
        """
        args = [self._executable, "-p"]
        
        # Model selection
        if config.model:
            args.extend(["--model", config.model])
        
        # Permission mode: SDLC stages edit files in the workdir
        permission_mode = config.runtime_specific_options.get(
            "claude_permission_mode", "acceptEdits"
        )
        args.extend(["--permission-mode", permission_mode])
        
        # Session continuation
        if config.session_id:
            args.extend(["--resume", config.session_id])
        
        # MCP servers
        mcp_servers = config.runtime_specific_options.get("mcp_servers", [])
        for server in mcp_servers:
            args.extend(["--mcp-config", server])
        
        # Prompt (positional)
        args.append(config.prompt)
        
        return args
    
    def _extract_session_id(self, output: str) -> Optional[str]:
        """
        Extract session ID from Claude CLI output for continuation.
        
        Note: This is a placeholder. The actual format of Claude CLI's
        session identifier needs to be determined from the CLI's output.
        """
        # Pattern may be something like:
        # "Session ID: abc123" or similar
        # TODO: Determine actual session ID format from Claude CLI
        match = re.search(r'[Ss]ession\s+(?:ID|id):\s*(\S+)', output)
        if match:
            return match.group(1)
        return None
    
    # ========== Optional Advanced Features ==========
    
    def supports_streaming(self) -> bool:
        """Claude Code CLI supports streaming output."""
        return True
    
    def supports_session_continuation(self) -> bool:
        """Claude Code CLI supports session continuation."""
        # TODO: Confirm this feature exists in Claude CLI
        return True
    
    def supports_tool_calling(self) -> bool:
        """Claude Code CLI supports tool calling."""
        return True
    
    # ========== Additional Methods ==========
    
    async def get_available_models(self) -> list[str]:
        """
        Get list of available Claude models.
        
        Returns:
            list[str]: Model identifiers
        """
        if self._cached_models:
            return self._cached_models
        return await self._get_models_internal()
