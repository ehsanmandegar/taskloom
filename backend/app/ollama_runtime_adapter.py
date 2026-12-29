"""
Ollama Runtime Adapter - Integrates Ollama API as a Runtime.

This adapter delegates to TaskLoom's NativeAgentRuntime, which provides
a complete coding agent loop with tool calling support.

Ollama provides model inference only. The actual agent behavior (tool calling,
file operations, iterative execution) comes from NativeAgentRuntime.

Architecture:
    OllamaRuntimeAdapter → NativeAgentRuntime → Ollama API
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
    
    _STATUS_TIMEOUT_SECONDS = 2.0

    async def get_info(self) -> RuntimeInfo:
        """Get complete Ollama API information and status.

        Ollama is only available when its HTTP API actually answers; an
        unreachable server is reported as an error with a clear message instead
        of an available runtime with an unknown version.
        """
        try:
            version = await self._get_version_internal()
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                return self._unreachable_info(exc)
            # Older Ollama versions may not have /api/version but still answer
            version = "unknown"
        except Exception as exc:
            return self._unreachable_info(exc)

        await self._list_models_internal()
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=RuntimeStatus.available,
            version=version,
            executable_path=self._base_url,
            error_message="",
            supported_providers=["ollama"],
            capabilities=self._capabilities()
        )

    def _unreachable_info(self, exc: Exception) -> RuntimeInfo:
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=RuntimeStatus.error,
            version="",
            executable_path=self._base_url,
            error_message=f"Cannot connect to Ollama at {self._base_url}: {exc}",
            supported_providers=["ollama"],
            capabilities=self._capabilities()
        )

    def _capabilities(self) -> dict:
        return {
            "streaming": True,
            "session_continuation": False,  # Ollama API is stateless
            "tool_calling": True,  # Some models support it
            "local_execution": True,
            "model_management": True,
        }

    async def is_available(self) -> bool:
        """Quick check if Ollama is available."""
        try:
            await self._get_json("/api/tags")
            return True
        except Exception:
            return False

    async def get_version(self) -> str:
        """Get Ollama version. Raises when the Ollama API is unreachable."""
        return await self._get_version_internal()

    async def _get_version_internal(self) -> str:
        """Internal version detection. Raises when the Ollama API is unreachable."""
        data = await self._get_json("/api/version")
        return data.get("version", "unknown")

    async def _list_models_internal(self) -> list[str]:
        """Internal model list discovery."""
        try:
            data = await self._get_json("/api/tags")
            models = [model["name"] for model in data.get("models", [])]
            self._cached_models = models
            return models
        except Exception:
            return []

    async def _get_json(self, path: str) -> dict:
        """GET a JSON document from Ollama without blocking the event loop."""
        return await asyncio.to_thread(self._get_json_sync, path, self._STATUS_TIMEOUT_SECONDS)

    def _get_json_sync(self, path: str, timeout: float) -> dict:
        request = urllib.request.Request(f"{self._base_url}{path}", method="GET")
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read())
    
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
        Execute using Ollama via NativeAgentRuntime.
        
        This delegates to TaskLoom's native agent runtime, which provides:
        - Full coding agent loop with tool calling
        - File operations (read, write, delete, search)
        - Change tracking
        - Iterative execution
        
        Ollama only provides model inference; NativeAgentRuntime provides the agent behavior.
        """
        # Import here to avoid circular dependency
        from .native_agent_runtime import NativeAgentRuntime, ProviderConfig
        
        # Create provider configuration for Ollama
        provider_config = ProviderConfig(
            provider_id="ollama_local",
            base_url=self._base_url,
            model=config.model or self._default_model,
            timeout=config.timeout_seconds,
        )
        
        # Create native agent runtime
        native_runtime = NativeAgentRuntime(
            provider=provider_config,
            max_iterations=10,
            temperature=0.3,
        )
        
        # Execute through native runtime
        return await native_runtime.execute(config, output_callback)
    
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
