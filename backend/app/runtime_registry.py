"""
Runtime Registry - Central registry for all Runtime adapters.

This module provides a centralized registry where Runtime adapters are registered
and retrieved. It enables dynamic Runtime discovery and selection.

Usage:
    from .runtime_registry import runtime_registry
    
    # Get a specific runtime
    adapter = runtime_registry.get("codex")
    
    # List all runtimes
    runtimes = runtime_registry.list_all()
    
    # Find first available runtime
    adapter = await runtime_registry.get_first_available()
"""

import asyncio
import time
from typing import Optional

from .runtime_adapter import RuntimeAdapter, RuntimeInfo, RuntimeStatus
from .codex_runtime_adapter import CodexRuntimeAdapter
from .claude_runtime_adapter import ClaudeRuntimeAdapter
from .ollama_runtime_adapter import OllamaRuntimeAdapter
from .opencode_runtime_adapter import OpenCodeRuntimeAdapter
from .hermes_runtime_adapter import HermesRuntimeAdapter
# AVALAI removed - it's a Provider, not a Runtime
# Use NativeAgentRuntime with AVALAI provider configuration instead


class RuntimeRegistry:
    """
    Central registry for Runtime adapters.
    
    This registry maintains a mapping of runtime IDs to their adapter instances
    and provides methods for discovery, validation, and selection.
    """
    
    _INFO_TIMEOUT_SECONDS = 5.0
    _INFO_CACHE_TTL_SECONDS = 5.0
    
    def __init__(self):
        self._adapters: dict[str, RuntimeAdapter] = {}
        self._info_cache: Optional[list[RuntimeInfo]] = None
        self._info_cache_at: float = 0.0
        self._initialize_default_runtimes()
    
    def _initialize_default_runtimes(self):
        """Register all built-in Runtime adapters."""
        self.register(CodexRuntimeAdapter())
        self.register(ClaudeRuntimeAdapter())
        self.register(OllamaRuntimeAdapter())
        self.register(OpenCodeRuntimeAdapter())
        self.register(HermesRuntimeAdapter())
        # AVALAI removed - use NativeAgentRuntime with AVALAI provider instead
        # Note: NativeAgentRuntime is instantiated per-execution, not registered globally
    
    def register(self, adapter: RuntimeAdapter):
        """
        Register a Runtime adapter.
        
        Args:
            adapter: RuntimeAdapter instance
        """
        runtime_id = adapter.runtime_id()
        if runtime_id in self._adapters:
            raise ValueError(f"Runtime '{runtime_id}' is already registered")
        self._adapters[runtime_id] = adapter
        self.clear_info_cache()
    
    def clear_info_cache(self):
        """Drop cached RuntimeInfo so the next get_all_info() probes again."""
        self._info_cache = None
        self._info_cache_at = 0.0
    
    def get(self, runtime_id: str) -> Optional[RuntimeAdapter]:
        """
        Get a Runtime adapter by ID.
        
        Args:
            runtime_id: Runtime identifier (e.g., "codex", "claude", "ollama")
        
        Returns:
            RuntimeAdapter instance or None if not found
        """
        return self._adapters.get(runtime_id)
    
    def list_all(self) -> list[RuntimeAdapter]:
        """
        Get all registered Runtime adapters.
        
        Returns:
            list[RuntimeAdapter]: All registered adapters
        """
        return list(self._adapters.values())
    
    def list_ids(self) -> list[str]:
        """
        Get all registered Runtime IDs.
        
        Returns:
            list[str]: Runtime IDs
        """
        return list(self._adapters.keys())
    
    async def get_all_info(self) -> list[RuntimeInfo]:
        """
        Get information about all registered Runtimes.
        
        Adapters are probed concurrently with a per-adapter timeout, and the
        result is cached briefly so status pages stay responsive.
        
        Returns:
            list[RuntimeInfo]: Information for all Runtimes
        """
        if (
            self._info_cache is not None
            and time.monotonic() - self._info_cache_at < self._INFO_CACHE_TTL_SECONDS
        ):
            return list(self._info_cache)
        
        infos = await asyncio.gather(
            *(self._get_adapter_info(adapter) for adapter in self._adapters.values())
        )
        self._info_cache = list(infos)
        self._info_cache_at = time.monotonic()
        return list(infos)
    
    async def _get_adapter_info(self, adapter: RuntimeAdapter) -> RuntimeInfo:
        """Probe one adapter without letting a failure or hang affect the others."""
        try:
            return await asyncio.wait_for(adapter.get_info(), timeout=self._INFO_TIMEOUT_SECONDS)
        except asyncio.TimeoutError:
            return self._error_info(
                adapter,
                f"Timed out after {self._INFO_TIMEOUT_SECONDS:g}s while checking runtime status",
            )
        except Exception as exc:
            return self._error_info(adapter, str(exc))
    
    @staticmethod
    def _error_info(adapter: RuntimeAdapter, message: str) -> RuntimeInfo:
        return RuntimeInfo(
            runtime_id=adapter.runtime_id(),
            display_name=adapter.display_name(),
            status=RuntimeStatus.error,
            error_message=message or f"Failed to check runtime {adapter.runtime_id()}",
        )
    
    async def get_available_runtimes(self) -> list[RuntimeAdapter]:
        """
        Get all Runtimes that are currently available.
        
        Returns:
            list[RuntimeAdapter]: Available Runtime adapters
        """
        available = []
        for adapter in self._adapters.values():
            if await adapter.is_available():
                available.append(adapter)
        return available
    
    async def get_first_available(self, prefer: list[str] = None) -> Optional[RuntimeAdapter]:
        """
        Get the first available Runtime, optionally preferring certain ones.
        
        Args:
            prefer: Optional list of Runtime IDs to prefer (checked in order)
        
        Returns:
            RuntimeAdapter or None if no Runtime is available
        """
        # Check preferred runtimes first
        if prefer:
            for runtime_id in prefer:
                adapter = self.get(runtime_id)
                if adapter and await adapter.is_available():
                    return adapter
        
        # Check all runtimes
        for adapter in self._adapters.values():
            if await adapter.is_available():
                return adapter
        
        return None
    
    async def validate_runtime(self, runtime_id: str) -> tuple[bool, str]:
        """
        Validate that a Runtime is available.
        
        Args:
            runtime_id: Runtime identifier
        
        Returns:
            tuple: (is_valid, error_message)
        """
        adapter = self.get(runtime_id)
        if not adapter:
            return False, f"Runtime '{runtime_id}' not found"
        
        info = await adapter.get_info()
        
        if info.status == RuntimeStatus.available:
            return True, ""
        elif info.status == RuntimeStatus.not_installed:
            return False, f"Runtime '{runtime_id}' is not installed"
        elif info.status == RuntimeStatus.not_configured:
            return False, f"Runtime '{runtime_id}' is not configured"
        elif info.status == RuntimeStatus.version_incompatible:
            return False, f"Runtime '{runtime_id}' version is incompatible"
        else:
            return False, info.error_message or f"Runtime '{runtime_id}' has an error"
    
    def supports_provider(self, runtime_id: str, provider: str) -> bool:
        """
        Check if a Runtime supports a specific provider.
        
        Args:
            runtime_id: Runtime identifier
            provider: Provider identifier (e.g., "openai", "anthropic", "ollama")
        
        Returns:
            bool: True if supported
        """
        adapter = self.get(runtime_id)
        if not adapter:
            return False
        return provider in adapter.supported_providers()
    
    def find_runtimes_for_provider(self, provider: str) -> list[str]:
        """
        Find all Runtimes that support a specific provider.
        
        Args:
            provider: Provider identifier
        
        Returns:
            list[str]: Runtime IDs that support the provider
        """
        return [
            runtime_id for runtime_id, adapter in self._adapters.items()
            if provider in adapter.supported_providers()
        ]
    
    async def auto_select_runtime(
        self,
        provider: str,
        prefer: list[str] = None
    ) -> Optional[RuntimeAdapter]:
        """
        Automatically select the best Runtime for a provider.
        
        Selection logic:
        1. Check preferred Runtimes that support the provider
        2. Find first available Runtime that supports the provider
        
        Args:
            provider: Provider identifier
            prefer: Optional list of Runtime IDs to prefer
        
        Returns:
            RuntimeAdapter or None if no suitable Runtime found
        """
        # Get runtimes that support this provider
        compatible = self.find_runtimes_for_provider(provider)
        
        if not compatible:
            return None
        
        # Check preferred runtimes first
        if prefer:
            for runtime_id in prefer:
                if runtime_id in compatible:
                    adapter = self.get(runtime_id)
                    if adapter and await adapter.is_available():
                        return adapter
        
        # Check all compatible runtimes
        for runtime_id in compatible:
            adapter = self.get(runtime_id)
            if adapter and await adapter.is_available():
                return adapter
        
        return None


# Global singleton instance
runtime_registry = RuntimeRegistry()
