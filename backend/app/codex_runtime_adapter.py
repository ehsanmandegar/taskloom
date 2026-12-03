"""
Codex Runtime Adapter - Integrates Codex CLI as a Runtime.

This adapter wraps the Codex CLI to implement the RuntimeAdapter interface,
isolating all Codex-specific logic from the SDLC orchestrator.
"""

import asyncio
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
from .services import command, codex_account_status


class CodexRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for Codex CLI.
    
    Codex is an OpenAI-powered coding agent CLI that works with OpenAI models
    via the Codex App Server. It supports:
    - MCP server integration
    - Session continuation
    - Tool calling
    - Sandbox mode (limited file access)
    """
    
    def __init__(self):
        self._executable = "codex"
        self._cached_version: Optional[str] = None
        self._cached_account: Optional[dict] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "codex"
    
    def display_name(self) -> str:
        return "Codex CLI"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete Codex CLI information and status."""
        executable_path = shutil.which(self._executable)
        
        if not executable_path:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.not_installed,
                error_message="Codex CLI not found on PATH. Install it with: npm install -g @kiroai/codex",
                supported_providers=["openai"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "mcp_servers": True,
                }
            )
        
        # Get version
        version = await self._get_version_internal()
        
        # Check account status
        try:
            account = await codex_account_status(timeout=10)
            self._cached_account = account
            
            status = RuntimeStatus.available
            error_msg = ""
        except Exception as exc:
            status = RuntimeStatus.not_configured
            error_msg = str(exc)
        
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=status,
            version=version,
            executable_path=executable_path,
            error_message=error_msg,
            supported_providers=["openai"],
            capabilities={
                "streaming": True,
                "session_continuation": True,
                "tool_calling": True,
                "mcp_servers": True,
                "sandbox_mode": True,
            }
        )
    
    async def is_available(self) -> bool:
        """Quick check if Codex is available."""
        if not shutil.which(self._executable):
            return False
        
        # If we have cached account info, trust it
        if self._cached_account:
            return True
        
        # Otherwise do a quick check
        try:
            await codex_account_status(timeout=5)
            return True
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get Codex CLI version."""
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
                # Output format: "2.1.0" or "codex version 2.1.0"
                version = output.strip().split()[-1]
                self._cached_version = version
                return version
        except Exception:
            pass
        return "unknown"
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for Codex."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"Codex does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Codex gets models from App Server, so we don't validate model name here
        # (CompatibilityValidator will check it against the catalog)
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """Codex only supports OpenAI via the App Server."""
        return ["openai"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """Execute Codex CLI with the given configuration."""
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
                    "session_id": config.session_id,
                }
            )
            
        except asyncio.TimeoutError:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"Codex execution timed out after {config.timeout_seconds}s",
                duration_seconds=duration
            )
        except Exception as exc:
            duration = time.time() - start_time
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"Codex execution failed: {exc}",
                duration_seconds=duration
            )
    
    def _build_command(self, config: ExecutionConfig) -> list[str]:
        """
        Build the Codex CLI command.
        
        Format:
            codex run [--thread <session_id>] [--model <model>] [--mcp <name>] [--sandbox <dirs>] --prompt <text>
        """
        args = [self._executable, "run"]
        
        # Session continuation
        if config.session_id:
            session = sanitize_session_id(config.session_id)
            if session:
                args.extend(["--thread", session])
        
        # Model selection
        if config.model:
            args.extend(["--model", config.model])
        
        # MCP servers
        mcp_servers = [tool for tool in config.tools if tool.startswith("mcp:")]
        for mcp in mcp_servers:
            # Format: "mcp:server_name" → extract "server_name"
            server_name = mcp.split(":", 1)[1] if ":" in mcp else mcp
            args.extend(["--mcp", server_name])
        
        # Sandbox mode (readable directories)
        readable_dirs = config.runtime_specific_options.get("readable_dirs", [])
        if readable_dirs:
            for directory in readable_dirs:
                args.extend(["--sandbox", str(directory)])
        
        # Allowed tools
        allowed_tools = config.runtime_specific_options.get("allowed_tools", [])
        if allowed_tools:
            for tool in allowed_tools:
                args.extend(["--allow", tool])
        
        # Prompt (must be last)
        args.extend(["--prompt", config.prompt])
        
        return args
    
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
        Get available models from Codex App Server.
        
        Returns:
            list[str]: List of model IDs
        """
        try:
            account = await codex_account_status(timeout=15)
            models = account.get("models", [])
            return [m.get("model") or m.get("id") for m in models if m.get("model") or m.get("id")]
        except Exception:
            return []
    
    async def get_account_info(self) -> dict:
        """
        Get Codex account information.
        
        Returns:
            dict: Account info including plan type, rate limits, usage, models
        """
        if self._cached_account:
            return self._cached_account
        
        try:
            account = await codex_account_status(timeout=15)
            self._cached_account = account
            return account
        except Exception as exc:
            return {"error": str(exc)}
