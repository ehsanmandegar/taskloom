"""
Model Registry - Unified catalog of available AI models across all providers.

This registry provides a single source of truth for all available models,
regardless of where they come from (Ollama, OpenAI, AVALAI, Codex, etc.).

Features:
- Unified model catalog across all providers
- Model capability tracking (tool calling, vision, reasoning, etc.)
- Model availability checking
- Manual model registration (for non-discoverable models)
- Model metadata (family, parameters, quantization, etc.)
- Provider association

Usage:
    registry = ModelRegistry()
    await registry.refresh()
    models = registry.list_models()
    model = registry.get_model("qwen3.5:0.8b")
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Optional

from .models import ModelInfo
from .provider_registry import provider_registry, ProviderRegistry
from .runtime_registry import runtime_registry, RuntimeRegistry


@dataclass
class ModelCapabilities:
    """Detailed capabilities of a model."""
    tool_calling: bool = False
    vision: bool = False
    reasoning: bool = False
    streaming: bool = True
    max_context: int = 4096
    max_output: int = 4096
    
    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class ModelEntry:
    """
    Complete model entry in the registry.
    
    This includes model info, provider association, capabilities,
    and availability status.
    """
    model_id: str
    display_name: str
    provider_id: str
    provider_name: str
    model_family: str
    source_type: str  # "provider" or "runtime"
    capabilities: ModelCapabilities
    available: bool = True
    description: str = ""
    parameters: str = ""
    quantization: str = ""
    last_checked: datetime = None
    metadata: dict = None
    
    def __post_init__(self):
        if self.last_checked is None:
            self.last_checked = datetime.now(timezone.utc)
        if self.metadata is None:
            self.metadata = {}
    
    def to_dict(self) -> dict:
        d = asdict(self)
        d["capabilities"] = self.capabilities.to_dict()
        d["last_checked"] = self.last_checked.isoformat()
        return d


class ModelRegistry:
    """
    Unified registry of all available AI models.
    
    This registry:
    - Aggregates models from all providers
    - Tracks model capabilities
    - Provides unified search and filtering
    - Supports manual model registration
    - Caches model information
    """
    
    def __init__(
        self,
        provider_registry: Optional[ProviderRegistry] = None,
        runtime_registry: Optional[RuntimeRegistry] = None
    ):
        """
        Initialize model registry.
        
        Args:
            provider_registry: Provider registry instance
            runtime_registry: Runtime registry instance
        """
        self.provider_registry = provider_registry or globals()["provider_registry"]
        self.runtime_registry = runtime_registry or globals()["runtime_registry"]
        self._models: dict[str, ModelEntry] = {}
        self._last_refresh: Optional[datetime] = None
    
    # ========== Model Discovery ==========
    
    async def refresh(self, provider_id: Optional[str] = None) -> int:
        """
        Refresh model catalog from providers and runtimes.
        
        Args:
            provider_id: Optional provider ID to refresh only that provider
        
        Returns:
            int: Number of models discovered
        """
        discovered = 0
        
        if provider_id:
            # Refresh specific provider
            discovered += await self._refresh_provider(provider_id)
        else:
            # Refresh all providers
            for provider in self.provider_registry.list_providers():
                if provider.enabled and provider.supports_model_discovery:
                    discovered += await self._refresh_provider(provider.provider_id)
            
            # Refresh runtime-managed models (Codex, Claude)
            discovered += await self._refresh_runtimes()
        
        self._last_refresh = datetime.now(timezone.utc)
        return discovered
    
    async def _refresh_provider(self, provider_id: str) -> int:
        """Refresh models from a specific provider."""
        try:
            provider = self.provider_registry.get_provider(provider_id)
            if not provider:
                return 0
            
            # Discover models
            models = await self.provider_registry.discover_models(provider_id)
            
            # Add to registry
            for model_info in models:
                model_entry = ModelEntry(
                    model_id=f"{provider_id}:{model_info.name}",
                    display_name=model_info.name,
                    provider_id=provider_id,
                    provider_name=provider.display_name,
                    model_family=model_info.family,
                    source_type="provider",
                    capabilities=ModelCapabilities(
                        tool_calling=model_info.supports_tool_calls,
                        streaming=True,
                    ),
                    description=model_info.description,
                    parameters=model_info.parameters,
                    quantization=model_info.quantization,
                )
                self._models[model_entry.model_id] = model_entry
            
            return len(models)
        except Exception:
            return 0
    
    async def _refresh_runtimes(self) -> int:
        """Refresh models from runtime-managed sources (Codex, Claude)."""
        discovered = 0
        
        # Get runtime adapters that manage their own models
        for adapter in self.runtime_registry.list_all():
            runtime_id = adapter.runtime_id()
            
            # Only check CLI runtimes (not native)
            if runtime_id == "native":
                continue
            
            try:
                # Check if runtime has model discovery capability
                if runtime_id == "codex":
                    models = await self._discover_codex_models(adapter)
                    discovered += len(models)
                elif runtime_id == "claude":
                    models = await self._discover_claude_models(adapter)
                    discovered += len(models)
                # OpenCode and Hermes will be added here when implemented
            except Exception:
                continue
        
        return discovered
    
    async def _discover_codex_models(self, adapter) -> list[ModelEntry]:
        """Discover models from Codex CLI."""
        try:
            # Use the adapter's get_available_models if it exists
            if hasattr(adapter, "get_available_models"):
                model_names = await adapter.get_available_models()
                models = []
                for model_name in model_names:
                    model_entry = ModelEntry(
                        model_id=f"codex:{model_name}",
                        display_name=model_name,
                        provider_id="runtime_managed",
                        provider_name="Codex CLI",
                        model_family="OpenAI",
                        source_type="runtime",
                        capabilities=ModelCapabilities(
                            tool_calling=True,
                            streaming=True,
                        ),
                        description=f"Codex model: {model_name}",
                    )
                    self._models[model_entry.model_id] = model_entry
                    models.append(model_entry)
                return models
        except Exception:
            pass
        return []
    
    async def _discover_claude_models(self, adapter) -> list[ModelEntry]:
        """Discover models from Claude CLI."""
        try:
            # Use the adapter's get_available_models if it exists
            if hasattr(adapter, "get_available_models"):
                model_names = await adapter.get_available_models()
                models = []
                for model_name in model_names:
                    model_entry = ModelEntry(
                        model_id=f"claude:{model_name}",
                        display_name=model_name,
                        provider_id="runtime_managed",
                        provider_name="Claude CLI",
                        model_family="Anthropic",
                        source_type="runtime",
                        capabilities=ModelCapabilities(
                            tool_calling=True,
                            streaming=True,
                        ),
                        description=f"Claude model: {model_name}",
                    )
                    self._models[model_entry.model_id] = model_entry
                    models.append(model_entry)
                return models
        except Exception:
            pass
        return []
    
    # ========== Model Query ==========
    
    def get_model(self, model_id: str) -> Optional[ModelEntry]:
        """
        Get a model by ID.
        
        Args:
            model_id: Model ID (format: "provider:model_name" or just "model_name")
        
        Returns:
            ModelEntry or None
        """
        # Try exact match first
        if model_id in self._models:
            return self._models[model_id]
        
        # Try partial match (search by model name across providers)
        for entry in self._models.values():
            if entry.display_name == model_id:
                return entry
        
        return None
    
    def list_models(
        self,
        provider_id: Optional[str] = None,
        source_type: Optional[str] = None,
        family: Optional[str] = None,
        capability: Optional[str] = None
    ) -> list[ModelEntry]:
        """
        List models with optional filtering.
        
        Args:
            provider_id: Filter by provider ID
            source_type: Filter by source type ("provider" or "runtime")
            family: Filter by model family
            capability: Filter by capability ("tool_calling", "vision", etc.)
        
        Returns:
            list[ModelEntry]: Filtered list of models
        """
        models = list(self._models.values())
        
        if provider_id:
            models = [m for m in models if m.provider_id == provider_id]
        
        if source_type:
            models = [m for m in models if m.source_type == source_type]
        
        if family:
            models = [m for m in models if family.lower() in m.model_family.lower()]
        
        if capability:
            models = [m for m in models if getattr(m.capabilities, capability, False)]
        
        return models
    
    def search_models(self, query: str) -> list[ModelEntry]:
        """
        Search models by name, family, or description.
        
        Args:
            query: Search query
        
        Returns:
            list[ModelEntry]: Matching models
        """
        query_lower = query.lower()
        results = []
        
        for model in self._models.values():
            if (query_lower in model.display_name.lower() or
                query_lower in model.model_family.lower() or
                query_lower in model.description.lower()):
                results.append(model)
        
        return results
    
    def get_models_by_provider(self, provider_id: str) -> list[ModelEntry]:
        """Get all models from a specific provider."""
        return [m for m in self._models.values() if m.provider_id == provider_id]
    
    def get_models_with_capability(self, capability: str) -> list[ModelEntry]:
        """Get all models that have a specific capability."""
        return [
            m for m in self._models.values()
            if getattr(m.capabilities, capability, False)
        ]
    
    # ========== Manual Registration ==========
    
    def register_model(
        self,
        model_id: str,
        display_name: str,
        provider_id: str,
        provider_name: str,
        model_family: str = "",
        capabilities: Optional[ModelCapabilities] = None,
        description: str = "",
        **kwargs
    ) -> bool:
        """
        Manually register a model that cannot be auto-discovered.
        
        Args:
            model_id: Unique model ID
            display_name: Display name
            provider_id: Provider ID
            provider_name: Provider display name
            model_family: Model family (e.g., "GPT", "Claude")
            capabilities: Model capabilities
            description: Model description
            **kwargs: Additional metadata
        
        Returns:
            bool: True if registered successfully
        """
        if capabilities is None:
            capabilities = ModelCapabilities()
        
        model_entry = ModelEntry(
            model_id=model_id,
            display_name=display_name,
            provider_id=provider_id,
            provider_name=provider_name,
            model_family=model_family,
            source_type="provider",
            capabilities=capabilities,
            description=description,
            metadata=kwargs,
        )
        
        self._models[model_id] = model_entry
        return True
    
    def unregister_model(self, model_id: str) -> bool:
        """
        Remove a manually registered model.
        
        Args:
            model_id: Model ID to remove
        
        Returns:
            bool: True if removed, False if not found
        """
        if model_id in self._models:
            del self._models[model_id]
            return True
        return False
    
    # ========== Availability ==========
    
    async def check_model_availability(self, model_id: str) -> bool:
        """
        Check if a model is currently available.
        
        Args:
            model_id: Model ID
        
        Returns:
            bool: True if available
        """
        model = self.get_model(model_id)
        if not model:
            return False
        
        # Check provider status
        provider = self.provider_registry.get_provider(model.provider_id)
        if not provider or not provider.enabled:
            return False
        
        # Test provider connection
        status, _ = await self.provider_registry.test_connection(model.provider_id)
        from .provider_registry import ProviderStatus
        return status == ProviderStatus.connected
    
    # ========== Statistics ==========
    
    def get_statistics(self) -> dict:
        """Get registry statistics."""
        total_models = len(self._models)
        by_provider = {}
        by_family = {}
        by_capability = {
            "tool_calling": 0,
            "vision": 0,
            "reasoning": 0,
        }
        
        for model in self._models.values():
            # By provider
            by_provider[model.provider_id] = by_provider.get(model.provider_id, 0) + 1
            
            # By family
            family = model.model_family or "Unknown"
            by_family[family] = by_family.get(family, 0) + 1
            
            # By capability
            if model.capabilities.tool_calling:
                by_capability["tool_calling"] += 1
            if model.capabilities.vision:
                by_capability["vision"] += 1
            if model.capabilities.reasoning:
                by_capability["reasoning"] += 1
        
        return {
            "total_models": total_models,
            "by_provider": by_provider,
            "by_family": by_family,
            "by_capability": by_capability,
            "last_refresh": self._last_refresh.isoformat() if self._last_refresh else None,
        }


# Global singleton instance
model_registry = ModelRegistry()
