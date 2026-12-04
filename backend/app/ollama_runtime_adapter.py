"""
Ollama Runtime Adapter - Integrates Ollama API as a Runtime.

This adapter wraps the Ollama HTTP API to implement the RuntimeAdapter interface,
isolating all Ollama-specific logic from the SDLC orchestrator.

Unlike CLI runtimes (Codex, Claude), Ollama uses a local HTTP API server
for model execution, which provides better control and monitoring.
"""

import asyncio
import json
import time
import urllib.request
import urllib.error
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
from .config import OLLAMA_BASE_URL, OLLAMA_MODEL


class OllamaRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for Ollama API.
    
    Ollama is a local LLM server that runs models like Llama, Qwen, Mistral, etc.
    It provides an HTTP API for chat completions and model management.
    
    Features:
    - Local model execution (no API keys required)
    - Multiple model support (Llama, Qwen, Mistral, etc.)
    - HTTP API with streaming support
    - Model management (pull, delete, etc.)
    """
    
    def __init__(self, base_url: str = None, default_model: str = None):
        self._base_url = (base_url or OLLAMA_BASE_URL).rstrip("/")
        self._default_model = default_model or OLLAMA_MODEL
        self._cached_models: Optional[list[str]] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "ollama"
    
    def display_name(self) -> str:
        return "Ollama API"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete Ollama API information and status."""
        try:
            # Try to connect to Ollama API
            version = await self._get_version_internal()
            models = await self._list_models_internal()
            
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.available,
                version=version,
                executable_path=self._base_url,
                error_message="",
                supported_providers=["ollama"],
                capabilities={
                    "streaming": True,
                    "session_continuation": False,  # Ollama API is stateless
                    "tool_calling": True,  # Some models support it
                    "local_execution": True,
                    "model_management": True,
                }
            )
        except Exception as exc:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.error,
                version="",
                executable_path=self._base_url,
                error_message=f"Cannot connect to Ollama at {self._base_url}: {exc}",
                supported_providers=["ollama"],
                capabilities={
                    "streaming": True,
                    "session_continuation": False,
                    "tool_calling": True,
                    "local_execution": True,
                    "model_management": True,
                }
            )
    
    async def is_available(self) -> bool:
        """Quick check if Ollama is available."""
        try:
            req = urllib.request.Request(
                f"{self._base_url}/api/tags",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=5):
                return True
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get Ollama version."""
        return await self._get_version_internal()
    
    async def _get_version_internal(self) -> str:
        """Internal version detection."""
        try:
            req = urllib.request.Request(
                f"{self._base_url}/api/version",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read())
                return data.get("version", "unknown")
        except Exception:
            # Older Ollama versions may not have /api/version
            return "unknown"
    
    async def _list_models_internal(self) -> list[str]:
        """Internal model list discovery."""
        try:
            req = urllib.request.Request(
                f"{self._base_url}/api/tags",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
                models_data = data.get("models", [])
                models = [model["name"] for model in models_data]
                self._cached_models = models
                return models
        except Exception:
            return []
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for Ollama."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"Ollama does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Model validation is optional - Ollama will auto-pull if needed
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """Ollama only supports 'ollama' provider."""
        return ["ollama"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """
        Execute Ollama API chat completion with the given configuration.
        
        Note: Ollama execution is fundamentally different from CLI runtimes.
        Instead of spawning a process and monitoring files, we:
        1. Send prompt to Ollama API
        2. Receive text response
        3. No file changes are made directly by Ollama
        
        For SDLC integration, this requires a coding agent wrapper
        that interprets the response and makes file changes.
        """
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
        
        # Determine which model to use
        model = config.model or self._default_model
        
        # Execute chat completion
        try:
            response = await self._chat_completion(
                model=model,
                prompt=config.prompt,
                timeout=config.timeout_seconds,
                output_callback=output_callback
            )
            
            duration = time.time() - start_time
            
            return ExecutionResult(
                exit_code=0,
                output=response,
                success=True,
                error_message="",
                duration_seconds=duration,
                metadata={
                    "model": model,
                    "provider": "ollama",
                    "base_url": self._base_url,
                }
            )
            
        except asyncio.TimeoutError:
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"Ollama API request timed out after {config.timeout_seconds}s",
                duration_seconds=time.time() - start_time
            )
        except Exception as exc:
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"Ollama API request failed: {exc}",
                duration_seconds=time.time() - start_time
            )
    
    async def _chat_completion(
        self,
        model: str,
        prompt: str,
        timeout: int = 240,
        output_callback: Optional[callable] = None
    ) -> str:
        """
        Execute Ollama chat completion.
        
        Args:
            model: Model name (e.g., "qwen3.5:0.8b")
            prompt: User prompt
            timeout: Timeout in seconds
            output_callback: Optional callback for streaming output
        
        Returns:
            str: Model response
        """
        # Build payload
        payload = json.dumps({
            "model": model,
            "messages": [
                {"role": "user", "content": prompt},
            ],
            "stream": output_callback is not None,  # Enable streaming if callback provided
            "options": {
                "num_predict": 4096,  # Max tokens
                "temperature": 0.3,
            },
        }).encode()
        
        # Make request
        req = urllib.request.Request(
            f"{self._base_url}/api/chat",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        
        # Execute with timeout
        loop = asyncio.get_event_loop()
        
        def _execute_request():
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    if output_callback:
                        # Streaming mode
                        full_response = ""
                        for line in resp:
                            if line:
                                chunk_data = json.loads(line)
                                if "message" in chunk_data:
                                    content = chunk_data["message"].get("content", "")
                                    if content:
                                        output_callback(content)
                                        full_response += content
                        return full_response
                    else:
                        # Non-streaming mode
                        data = json.loads(resp.read())
                        # Native ollama /api/chat returns {"message": {"content": "..."}}
                        if "message" in data:
                            return data["message"].get("content", "") or ""
                        # OpenAI-compatible format
                        return data.get("choices", [{}])[0].get("message", {}).get("content", "")
            except urllib.error.HTTPError as exc:
                raise RuntimeError(f"Ollama HTTP error {exc.code}: {exc.reason}")
            except urllib.error.URLError as exc:
                raise RuntimeError(f"Cannot connect to Ollama at {self._base_url}: {exc.reason}")
        
        return await loop.run_in_executor(None, _execute_request)
    
    # ========== Optional Advanced Features ==========
    
    def supports_streaming(self) -> bool:
        """Ollama API supports streaming output."""
        return True
    
    def supports_session_continuation(self) -> bool:
        """Ollama API is stateless (no session continuation)."""
        return False
    
    def supports_tool_calling(self) -> bool:
        """Some Ollama models support tool calling."""
        return True
    
    # ========== Additional Methods ==========
    
    async def get_available_models(self) -> list[str]:
        """
        Get list of available Ollama models.
        
        Returns:
            list[str]: Model names
        """
        if self._cached_models:
            return self._cached_models
        return await self._list_models_internal()
    
    async def pull_model(self, model_name: str) -> bool:
        """
        Pull (download) a model from Ollama library.
        
        Args:
            model_name: Model name (e.g., "qwen3.5:0.8b")
        
        Returns:
            bool: True if successful
        """
        try:
            payload = json.dumps({"name": model_name}).encode()
            req = urllib.request.Request(
                f"{self._base_url}/api/pull",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=600):  # Long timeout for downloads
                return True
        except Exception:
            return False
    
    async def delete_model(self, model_name: str) -> bool:
        """
        Delete a model from local Ollama storage.
        
        Args:
            model_name: Model name (e.g., "qwen3.5:0.8b")
        
        Returns:
            bool: True if successful
        """
        try:
            payload = json.dumps({"name": model_name}).encode()
            req = urllib.request.Request(
                f"{self._base_url}/api/delete",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="DELETE",
            )
            with urllib.request.urlopen(req, timeout=30):
                return True
        except Exception:
            return False
    
    async def get_model_info(self, model_name: str) -> dict:
        """
        Get detailed information about a specific model.
        
        Args:
            model_name: Model name (e.g., "qwen3.5:0.8b")
        
        Returns:
            dict: Model information
        """
        try:
            payload = json.dumps({"name": model_name}).encode()
            req = urllib.request.Request(
                f"{self._base_url}/api/show",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return json.loads(resp.read())
        except Exception as exc:
            return {"error": str(exc)}
