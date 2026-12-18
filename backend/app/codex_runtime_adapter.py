"""
Codex Runtime Adapter - Integrates Codex CLI as a Runtime.

This adapter wraps the Codex CLI to implement the RuntimeAdapter interface,
isolating all Codex-specific logic from the SDLC orchestrator.
"""

import asyncio
import os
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


def _configured_codex_providers() -> set[str]:
    """Provider ids defined by the user's Codex configuration.

    Profiles (~/.codex/<name>.config.toml) select a model_provider, and
    custom providers are declared under [model_providers.*] in
    ~/.codex/config.toml. Codex runs those providers even though Taskloom
    does not ship them as built-in providers.
    """
    providers: set[str] = set()
    codex_home = Path.home() / ".codex"
    if not codex_home.is_dir():
        return providers
    try:
        import tomllib
    except ImportError:  # Python < 3.11
        return providers
    profile_files = list(sorted(codex_home.glob("*.config.toml")))
    base_config = codex_home / "config.toml"
    if base_config.is_file():
        profile_files.append(base_config)
    for config_file in profile_files:
        try:
            data = tomllib.loads(config_file.read_text(encoding="utf-8-sig"))
        except Exception:
            continue
        provider = str(data.get("model_provider", "")).strip().lower()
        if provider:
            providers.add(provider)
        for name in (data.get("model_providers") or {}):
            name = str(name).strip().lower()
            if name:
                providers.add(name)
    return providers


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
        
        # Codex accepts models from its App Server, Ollama (local) or
        # any configured model_provider (e.g. avalai); model names are
        # validated when a matching ~/.codex/<profile>.config.toml exists.
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """Codex runs OpenAI models by default and any OpenAI-compatible
        endpoint (Ollama, AvalAI, ...) through ~/.codex profiles."""
        builtin = ["openai", "ollama", "avalai", "codex"]
        return builtin + sorted(_configured_codex_providers() - set(builtin))
    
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
        
        # Environment: make sure requests to localhost/Ollama bypass any
        # system HTTP proxy (a local proxy on this machine intercepts
        # even 127.0.0.1 traffic otherwise).
        env = dict(os.environ)
        env.setdefault("NO_PROXY", "localhost,127.0.0.1")
        env.setdefault("no_proxy", "localhost,127.0.0.1")
        extra_env = config.runtime_specific_options.get("env") or {}
        env.update({str(k): str(v) for k, v in extra_env.items()})
        
        # Execute
        stdin_text = config.prompt or None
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
                        stdin_text=stdin_text,
                    )
                finally:
                    _command_output_handler.reset(token)
            else:
                exit_code, output = await command(
                    args,
                    config.workdir,
                    timeout=config.timeout_seconds,
                    env=env,
                    stdin_text=stdin_text,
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
        Build the Codex CLI command (v0.172+ syntax).
        
        Format:
            codex exec --skip-git-repo-check -s workspace-write [-p profile] [-m model] [prompt]
            codex exec resume <session_id> [prompt]  (for session continuation)
        
        Profiles are loaded from ~/.codex/<name>.config.toml and select a
        model_provider (ollama, avalai, ...) together with a model, which is
        how local/custom models are attached to Codex.
        """
        args = [self._executable, "exec"]
        
        # Session continuation
        session_id = sanitize_session_id(config.session_id) if config.session_id else ""
        if session_id:
            args.extend(["resume", session_id])
        
        args.append("--skip-git-repo-check")
        
        # Sandbox: the SDLC agent needs to write files in the workdir
        sandbox = config.runtime_specific_options.get("codex_sandbox", "workspace-write")
        args.extend(["-s", sandbox])
        
        # Profile: explicit option wins, otherwise auto-detect from the model
        profile = config.runtime_specific_options.get("codex_profile")
        if profile is None:
            profile = self._find_profile_for_model(config.model)
        if profile:
            args.extend(["-p", profile])
        elif config.model:
            args.extend(["-m", config.model])
        
        # Readable directories (extra sandbox permissions)
        readable_dirs = config.runtime_specific_options.get("readable_dirs", [])
        for directory in readable_dirs:
            args.extend(["-c", f'sandbox_workspace_read=[{{"read": "{directory}"}}]'])
        
        # JSONL event stream: lets callers read only the final agent message
        # instead of the full human-readable CLI transcript.
        if config.runtime_specific_options.get("codex_json"):
            args.append("--json")
        
        # Prompt placeholder: the prompt itself travels over stdin so long or
        # multi-line prompts never pass through the Windows command line
        # (cmd.exe's 8191-character limit and the npm codex.cmd shim cut the
        # argument at the first newline).
        if config.prompt:
            args.extend(["--", "-"])
        
        return args
    
    def _find_profile_for_model(self, model: str) -> Optional[str]:
        """
        Find a ~/.codex/<name>.config.toml profile whose model matches.
        
        Returns the profile name, or None when no profile matches (in which
        case the model is used with Codex's default provider).
        """
        if not model:
            return None
        codex_home = Path.home() / ".codex"
        if not codex_home.is_dir():
            return None
        try:
            import tomllib
        except ImportError:  # Python < 3.11
            return None
        for config_file in sorted(codex_home.glob("*.config.toml")):
            try:
                with open(config_file, "rb") as handle:
                    data = tomllib.load(handle)
                if str(data.get("model", "")) == model:
                    return config_file.name[: -len(".config.toml")]
            except Exception:
                continue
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
