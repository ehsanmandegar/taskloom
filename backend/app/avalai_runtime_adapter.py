"""
AVALAI Runtime Adapter - Integrates AVALAI API as a Runtime.

This adapter wraps the AVALAI HTTP API (OpenAI-compatible) to implement 
the RuntimeAdapter interface, isolating all AVALAI-specific logic from 
the SDLC orchestrator.

AVALAI provides access to various AI models through an OpenAI-compatible API,
making it easy to integrate with existing tools and workflows.
"""

import asyncio
import json
import os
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


class AvalaRuntimeAdapter(RuntimeAdapter):
    """
    Runtime adapter for AVALAI API.
    
    AVALAI provides an OpenAI-compatible API for accessing various AI models
    including GPT, Claude, and other models through a unified interface.
    
    Features:
    - OpenAI-compatible API
    - Multiple model support (GPT, Claude, etc.)
    - HTTP API with streaming support
    - Requires API key for authentication
    """
    
    def __init__(self, api_key: str = None, base_url: str = None, default_model: str = None):
        self._api_key = api_key or os.getenv("AVALAI_API_KEY", "")
        self._base_url = (base_url or os.getenv("AVALAI_BASE_URL", "https://api.avalai.ir/v1")).rstrip("/")
        self._default_model = default_model or os.getenv("AVALAI_MODEL", "gpt-6.1-terra")
        self._cached_models: Optional[list[dict]] = None
    
    # ========== Identity ==========
    
    def runtime_id(self) -> str:
        return "avalai"
    
    def display_name(self) -> str:
        return "AVALAI API"
    
    # ========== Availability ==========
    
    async def get_info(self) -> RuntimeInfo:
        """Get complete AVALAI API information and status."""
        # Check if API key is configured
        if not self._api_key:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.not_configured,
                version="",
                executable_path=self._base_url,
                error_message="AVALAI_API_KEY not configured. Set it in .env file.",
                supported_providers=["avalai", "openai"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "local_execution": False,
                    "model_management": False,
                }
            )
        
        try:
            # Try to connect to AVALAI API and get models
            models = await self._list_models_internal()
            
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.available,
                version="v1",  # AVALAI uses versioned API
                executable_path=self._base_url,
                error_message="",
                supported_providers=["avalai", "openai"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "local_execution": False,
                    "model_management": False,
                    "models_count": len(models),
                }
            )
        except Exception as exc:
            return RuntimeInfo(
                runtime_id=self.runtime_id(),
                display_name=self.display_name(),
                status=RuntimeStatus.error,
                version="",
                executable_path=self._base_url,
                error_message=f"Cannot connect to AVALAI at {self._base_url}: {exc}",
                supported_providers=["avalai", "openai"],
                capabilities={
                    "streaming": True,
                    "session_continuation": True,
                    "tool_calling": True,
                    "local_execution": False,
                    "model_management": False,
                }
            )
    
    async def is_available(self) -> bool:
        """Quick check if AVALAI is available."""
        if not self._api_key:
            return False
        
        try:
            req = urllib.request.Request(
                f"{self._base_url}/models",
                headers={"Authorization": f"Bearer {self._api_key}"},
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10):
                return True
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get AVALAI API version."""
        return "v1"
    
    async def _list_models_internal(self) -> list[dict]:
        """Internal model list discovery."""
        try:
            req = urllib.request.Request(
                f"{self._base_url}/models",
                headers={"Authorization": f"Bearer {self._api_key}"},
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
                models_data = data.get("data", [])
                self._cached_models = models_data
                return models_data
        except Exception:
            return []
    
    # ========== Configuration ==========
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration for AVALAI."""
        # Check API key
        if not self._api_key:
            return False, "AVALAI_API_KEY not configured"
        
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"AVALAI does not support provider '{config.provider}'. Supported: {self.supported_providers()}"
        
        # Model is optional - will use default if not specified
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """AVALAI supports 'avalai' and 'openai' (OpenAI-compatible)."""
        return ["avalai", "openai"]
    
    # ========== Execution ==========
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """
        Execute AVALAI API chat completion with the given configuration.
        
        Similar to Ollama, AVALAI execution involves:
        1. Send prompt to AVALAI API
        2. Receive text response (with optional streaming)
        3. Return result
        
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
                    "provider": "avalai",
                    "base_url": self._base_url,
                }
            )
            
        except asyncio.TimeoutError:
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"AVALAI API request timed out after {config.timeout_seconds}s",
                duration_seconds=time.time() - start_time
            )
        except Exception as exc:
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"AVALAI API request failed: {exc}",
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
        Execute AVALAI chat completion using OpenAI-compatible API.
        
        Args:
            model: Model name (e.g., "gpt-6.1-terra")
            prompt: User prompt
            timeout: Timeout in seconds
            output_callback: Optional callback for streaming output
        
        Returns:
            str: Model response
        """
        # Build payload (OpenAI-compatible format)
        payload = json.dumps({
            "model": model,
            "messages": [
                {"role": "user", "content": prompt},
            ],
            "stream": output_callback is not None,  # Enable streaming if callback provided
            "temperature": 0.3,
            "max_tokens": 4096,
        }).encode()
        
        # Make request
        req = urllib.request.Request(
            f"{self._base_url}/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self._api_key}",
            },
            method="POST",
        )
        
        # Execute with timeout
        loop = asyncio.get_event_loop()
        
        def _execute_request():
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    if output_callback:
                        # Streaming mode (SSE format)
                        full_response = ""
                        for line in resp:
                            if line:
                                line_str = line.decode('utf-8').strip()
                                if line_str.startswith("data: "):
                                    data_str = line_str[6:]  # Remove "data: " prefix
                                    if data_str == "[DONE]":
                                        break
                                    try:
                                        chunk_data = json.loads(data_str)
                                        delta = chunk_data.get("choices", [{}])[0].get("delta", {})
                                        content = delta.get("content", "")
                                        if content:
                                            output_callback(content)
                                            full_response += content
                                    except json.JSONDecodeError:
                                        continue
                        return full_response
                    else:
                        # Non-streaming mode
                        data = json.loads(resp.read())
                        return data.get("choices", [{}])[0].get("message", {}).get("content", "")
            except urllib.error.HTTPError as exc:
                error_body = exc.read().decode('utf-8', errors='ignore')
                raise RuntimeError(f"AVALAI HTTP error {exc.code}: {exc.reason} - {error_body}")
            except urllib.error.URLError as exc:
                raise RuntimeError(f"Cannot connect to AVALAI at {self._base_url}: {exc.reason}")
        
        return await loop.run_in_executor(None, _execute_request)
    
    # ========== Optional Advanced Features ==========
    
    def supports_streaming(self) -> bool:
        """AVALAI API supports streaming output."""
        return True
    
    def supports_session_continuation(self) -> bool:
        """AVALAI API supports multi-turn conversations."""
        return True
    
    def supports_tool_calling(self) -> bool:
        """AVALAI API supports tool/function calling."""
        return True
    
    # ========== Additional Methods ==========
    
    async def get_available_models(self) -> list[dict]:
        """
        Get list of available AVALAI models.
        
        Returns:
            list[dict]: Model information with id, object, owned_by fields
        """
        if self._cached_models:
            return self._cached_models
        return await self._list_models_internal()
    
    async def get_model_names(self) -> list[str]:
        """
        Get list of available model names.
        
        Returns:
            list[str]: Model names (IDs)
        """
        models = await self.get_available_models()
        return [model.get("id", "") for model in models if model.get("id")]
