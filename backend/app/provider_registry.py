"""
Provider Registry - Manages AI provider configurations.

A Provider is a source of AI models (WHERE the model comes from), separate from
the Runtime (HOW the agent executes). This registry manages provider configurations
including endpoints, credentials, and model discovery.

Provider Types:
- Ollama Local: Local Ollama server (http://localhost:11434)
- OpenAI Official: Official OpenAI API
- OpenAI Compatible: Generic OpenAI-compatible endpoints (AVALAI, etc.)
- Anthropic Official: Official Anthropic API
- Runtime-Managed: CLI tools that manage their own authentication (Codex, Claude)

Usage:
    registry = ProviderRegistry()
    registry.add_provider(config)
    models = await registry.discover_models(provider_id)
"""

from __future__ import annotations

import json
import urllib.request
import urllib.error
from dataclasses import dataclass, asdict
from enum import Enum
from pathlib import Path
from typing import Optional

from .models import ModelInfo
from .secret_store import SecretStore


class ProviderType(str, Enum):
    """Type of provider."""
    ollama_local = "ollama_local"
    openai = "openai"
    openai_compatible = "openai_compatible"
    anthropic = "anthropic"
    runtime_managed = "runtime_managed"


class ProviderStatus(str, Enum):
    """Provider connection status."""
    connected = "connected"
    not_configured = "not_configured"
    unreachable = "unreachable"
    authentication_failed = "authentication_failed"
    unknown = "unknown"


@dataclass
class ProviderConfiguration:
    """Configuration for an AI provider."""
    provider_id: str
    display_name: str
    provider_type: ProviderType
    base_url: str = ""
    api_key_name: str = ""  # Name in secret store
    enabled: bool = True
    supports_model_discovery: bool = True
    default_model: str = ""
    timeout: int = 600
    metadata: dict = None
    
    def __post_init__(self):
        if self.metadata is None:
            self.metadata = {}
    
    def to_dict(self) -> dict:
        """Convert to dictionary for serialization (excludes sensitive data)."""
        d = asdict(self)
        # Don't serialize the actual API key
        d["has_api_key"] = bool(self.api_key_name)
        return d


class ProviderRegistry:
    """
    Registry for managing AI provider configurations.
    
    This registry:
    - Stores provider configurations (endpoint, auth, settings)
    - Manages API keys securely via SecretStore
    - Discovers available models per provider
    - Tests provider connections
    - Provides unified provider management
    """
    
    def __init__(self, storage_path: Optional[Path] = None):
        """
        Initialize provider registry.
        
        Args:
            storage_path: Path to store provider configurations (defaults to ~/.taskloom/providers.json)
        """
        self.storage_path = storage_path or Path.home() / ".taskloom" / "providers.json"
        secret_store_path = Path.home() / ".taskloom" / "secrets.json"
        self.secret_store = SecretStore(secret_store_path)
        self._providers: dict[str, ProviderConfiguration] = {}
        self._initialize_defaults()
        self._load()
    
    def _initialize_defaults(self):
        """Initialize default provider configurations."""
        # Ollama Local (default)
        self._providers["ollama_local"] = ProviderConfiguration(
            provider_id="ollama_local",
            display_name="Ollama (Local)",
            provider_type=ProviderType.ollama_local,
            base_url="http://localhost:11434",
            supports_model_discovery=True,
        )
        
        # Runtime-managed providers (CLI tools)
        self._providers["runtime_managed"] = ProviderConfiguration(
            provider_id="runtime_managed",
            display_name="Runtime-Managed",
            provider_type=ProviderType.runtime_managed,
            supports_model_discovery=False,
            metadata={"description": "CLI tools manage their own authentication and models"}
        )
    
    def _load(self):
        """Load provider configurations from storage."""
        if not self.storage_path.exists():
            return
        
        try:
            with self.storage_path.open("r", encoding="utf-8") as f:
                data = json.load(f)
            
            for provider_data in data.get("providers", []):
                provider = ProviderConfiguration(**provider_data)
                self._providers[provider.provider_id] = provider
        except Exception:
            # If load fails, keep defaults
            pass
    
    def _save(self):
        """Save provider configurations to storage."""
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Only save non-default providers
        custom_providers = [
            p.to_dict() for p in self._providers.values()
            if p.provider_id not in ["ollama_local", "runtime_managed"]
        ]
        
        data = {"providers": custom_providers}
        
        with self.storage_path.open("w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    
    # ========== Provider Management ==========
    
    def add_provider(self, config: ProviderConfiguration, api_key: str = "") -> bool:
        """
        Add or update a provider configuration.
        
        Args:
            config: Provider configuration
            api_key: API key (will be stored securely if provided)
        
        Returns:
            bool: True if successful
        """
        # Store API key if provided
        if api_key:
            key_name = f"provider_{config.provider_id}_api_key"
            if self.secret_store.set_secret(key_name, api_key):
                config.api_key_name = key_name
        
        self._providers[config.provider_id] = config
        self._save()
        return True
    
    def get_provider(self, provider_id: str) -> Optional[ProviderConfiguration]:
        """Get a provider configuration by ID."""
        return self._providers.get(provider_id)
    
    def list_providers(self) -> list[ProviderConfiguration]:
        """List all registered providers."""
        return list(self._providers.values())
    
    def remove_provider(self, provider_id: str) -> bool:
        """
        Remove a provider configuration.
        
        Args:
            provider_id: Provider ID to remove
        
        Returns:
            bool: True if removed, False if not found or is default
        """
        # Cannot remove default providers
        if provider_id in ["ollama_local", "runtime_managed"]:
            return False
        
        if provider_id not in self._providers:
            return False
        
        # Remove API key from secret store
        config = self._providers[provider_id]
        if config.api_key_name:
            self.secret_store.delete_secret(config.api_key_name)
        
        del self._providers[provider_id]
        self._save()
        return True
    
    def get_api_key(self, provider_id: str) -> str:
        """
        Get API key for a provider.
        
        Args:
            provider_id: Provider ID
        
        Returns:
            str: API key or empty string if not found
        """
        from .personal_credentials import ai_key
        if provider_id in {"openai", "avalai", "anthropic"} and (key := ai_key(provider_id)):
            return key
        config = self.get_provider(provider_id)
        if not config or not config.api_key_name:
            return ""
        
        return self.secret_store.get(config.api_key_name) or ""
    
    # ========== Connection Testing ==========
    
    async def test_connection(self, provider_id: str) -> tuple[ProviderStatus, str]:
        """
        Test connection to a provider.
        
        Args:
            provider_id: Provider ID
        
        Returns:
            tuple: (status, message)
        """
        config = self.get_provider(provider_id)
        if not config:
            return ProviderStatus.unknown, f"Provider '{provider_id}' not found"
        
        if not config.enabled:
            return ProviderStatus.not_configured, "Provider is disabled"
        
        if config.provider_type == ProviderType.runtime_managed:
            return ProviderStatus.connected, "Runtime-managed providers are always available"
        
        if not config.base_url:
            return ProviderStatus.not_configured, "Base URL not configured"
        
        # Test connection based on provider type
        try:
            if config.provider_type == ProviderType.ollama_local:
                return await self._test_ollama(config)
            elif config.provider_type in (ProviderType.openai, ProviderType.openai_compatible):
                return await self._test_openai_compatible(config)
            elif config.provider_type == ProviderType.anthropic:
                return await self._test_anthropic(config)
            else:
                return ProviderStatus.unknown, "Unknown provider type"
        except Exception as exc:
            return ProviderStatus.unreachable, str(exc)
    
    async def _test_ollama(self, config: ProviderConfiguration) -> tuple[ProviderStatus, str]:
        """Test Ollama connection."""
        try:
            req = urllib.request.Request(
                f"{config.base_url.rstrip('/')}/api/tags",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
                model_count = len(data.get("models", []))
                return ProviderStatus.connected, f"Connected. {model_count} models available."
        except urllib.error.URLError as exc:
            return ProviderStatus.unreachable, f"Cannot connect: {exc.reason}"
        except Exception as exc:
            return ProviderStatus.unreachable, str(exc)
    
    async def _test_openai_compatible(self, config: ProviderConfiguration) -> tuple[ProviderStatus, str]:
        """Test OpenAI-compatible API connection."""
        api_key = self.get_api_key(config.provider_id)
        
        if not api_key and config.provider_type == ProviderType.openai:
            return ProviderStatus.not_configured, "API key not configured"
        
        try:
            headers = {"Content-Type": "application/json"}
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"
            
            # Try models endpoint
            endpoint = f"{config.base_url.rstrip('/')}/models"
            if not endpoint.endswith("/v1/models"):
                endpoint = f"{config.base_url.rstrip('/')}/v1/models"
            
            req = urllib.request.Request(endpoint, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
                model_count = len(data.get("data", []))
                return ProviderStatus.connected, f"Connected. {model_count} models available."
        except urllib.error.HTTPError as exc:
            if exc.code == 401:
                return ProviderStatus.authentication_failed, "Authentication failed. Check API key."
            error_body = exc.read().decode('utf-8', errors='ignore')
            return ProviderStatus.unreachable, f"HTTP {exc.code}: {error_body[:200]}"
        except urllib.error.URLError as exc:
            return ProviderStatus.unreachable, f"Cannot connect: {exc.reason}"
        except Exception as exc:
            return ProviderStatus.unreachable, str(exc)
    
    async def _test_anthropic(self, config: ProviderConfiguration) -> tuple[ProviderStatus, str]:
        """Test Anthropic API connection."""
        # TODO: Implement Anthropic-specific testing
        return ProviderStatus.unknown, "Anthropic testing not yet implemented"
    
    # ========== Model Discovery ==========
    
    async def discover_models(self, provider_id: str) -> list[ModelInfo]:
        """
        Discover available models for a provider.
        
        Args:
            provider_id: Provider ID
        
        Returns:
            list[ModelInfo]: List of available models
        """
        config = self.get_provider(provider_id)
        if not config:
            return []
        
        if not config.enabled or not config.supports_model_discovery:
            return []
        
        try:
            if config.provider_type == ProviderType.ollama_local:
                return await self._discover_ollama_models(config)
            elif config.provider_type in (ProviderType.openai, ProviderType.openai_compatible):
                return await self._discover_openai_models(config)
            elif config.provider_type == ProviderType.anthropic:
                return await self._discover_anthropic_models(config)
            else:
                return []
        except Exception:
            return []
    
    async def _discover_ollama_models(self, config: ProviderConfiguration) -> list[ModelInfo]:
        """Discover Ollama models."""
        try:
            req = urllib.request.Request(
                f"{config.base_url.rstrip('/')}/api/tags",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
            
            models = []
            for m in data.get("models", []):
                details = m.get("details", {})
                models.append(ModelInfo(
                    name=m.get("name", ""),
                    family=details.get("family", ""),
                    parameters=details.get("parameter_size", ""),
                    quantization=details.get("quantization_level", ""),
                    description=f"{details.get('family', '')} {details.get('parameter_size', '')}".strip(),
                    supports_tool_calls=True,  # Most modern models support this
                ))
            
            return models
        except Exception:
            return []
    
    async def _discover_openai_models(self, config: ProviderConfiguration) -> list[ModelInfo]:
        """Discover OpenAI-compatible models."""
        api_key = self.get_api_key(config.provider_id)
        
        try:
            headers = {"Content-Type": "application/json"}
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"
            
            endpoint = f"{config.base_url.rstrip('/')}/models"
            if not endpoint.endswith("/v1/models"):
                endpoint = f"{config.base_url.rstrip('/')}/v1/models"
            
            req = urllib.request.Request(endpoint, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
            
            models = []
            for m in data.get("data", []):
                model_id = m.get("id", "")
                if not model_id:
                    continue
                models.append(ModelInfo(
                    name=model_id,
                    family=m.get("owned_by", config.display_name),
                    parameters="",
                    description=model_id,
                    supports_tool_calls=True,
                ))
            
            return models
        except Exception:
            return []
    
    async def _discover_anthropic_models(self, config: ProviderConfiguration) -> list[ModelInfo]:
        """Discover Anthropic models."""
        # Anthropic doesn't have model discovery API, return known models
        return [
            ModelInfo(
                name="claude-3-5-sonnet-20241022",
                family="Anthropic",
                description="Claude 3.5 Sonnet (October 2024)",
                supports_tool_calls=True,
            ),
            ModelInfo(
                name="claude-3-5-haiku-20241022",
                family="Anthropic",
                description="Claude 3.5 Haiku (October 2024)",
                supports_tool_calls=True,
            ),
            ModelInfo(
                name="claude-3-opus-20240229",
                family="Anthropic",
                description="Claude 3 Opus (February 2024)",
                supports_tool_calls=True,
            ),
        ]
    
    # ========== Convenience Methods ==========
    
    def add_ollama_provider(
        self,
        provider_id: str = "ollama_local",
        base_url: str = "http://localhost:11434",
        display_name: str = "Ollama (Local)"
    ) -> bool:
        """Add an Ollama provider configuration."""
        config = ProviderConfiguration(
            provider_id=provider_id,
            display_name=display_name,
            provider_type=ProviderType.ollama_local,
            base_url=base_url,
            supports_model_discovery=True,
        )
        return self.add_provider(config)
    
    def add_openai_compatible_provider(
        self,
        provider_id: str,
        display_name: str,
        base_url: str,
        api_key: str = "",
        default_model: str = ""
    ) -> bool:
        """Add an OpenAI-compatible provider (like AVALAI)."""
        config = ProviderConfiguration(
            provider_id=provider_id,
            display_name=display_name,
            provider_type=ProviderType.openai_compatible,
            base_url=base_url,
            supports_model_discovery=True,
            default_model=default_model,
        )
        return self.add_provider(config, api_key)
    
    def add_openai_provider(
        self,
        provider_id: str = "openai",
        api_key: str = "",
        display_name: str = "OpenAI Official"
    ) -> bool:
        """Add OpenAI official API provider."""
        config = ProviderConfiguration(
            provider_id=provider_id,
            display_name=display_name,
            provider_type=ProviderType.openai,
            base_url="https://api.openai.com/v1",
            supports_model_discovery=True,
        )
        return self.add_provider(config, api_key)


# Global singleton instance
provider_registry = ProviderRegistry()
