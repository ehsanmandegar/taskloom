"""
Provider abstraction layer for multi-provider AI support.

This module provides a unified interface for interacting with different AI providers:
- Ollama (local LLM)
- Codex CLI
- Claude CLI

Each provider implements the same interface for:
- Checking availability and connection status
- Discovering available models
- Validating selected models
- Executing agent requests
- Returning normalized output
"""

from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Any
import asyncio
from datetime import datetime
from enum import Enum

from .models import ModelInfo, AgentResult, StageRunner, AgentType
from .config import OLLAMA_BASE_URL, OLLAMA_MODEL


class AgentType(str, Enum):
    """Agent implementation type"""
    codex = "codex"
    claude = "claude"
    ollama = "ollama"
    avalai = "avalai"


class ProviderError(Exception):
    """Base exception for provider-related errors"""
    pass


class ProviderUnavailableError(ProviderError):
    """Raised when a provider is unavailable"""
    pass


class ModelUnavailableError(ProviderError):
    """Raised when a specific model is unavailable"""
    pass


class ProviderInterface(ABC):
    """Abstract base class for AI providers"""
    
    @abstractmethod
    async def check_availability(self) -> bool:
        """Check if the provider is available and reachable"""
        pass
    
    @abstractmethod
    async def get_available_models(self) -> List[ModelInfo]:
        """Get list of available models for this provider"""
        pass
    
    @abstractmethod
    async def validate_model(self, model_name: str) -> bool:
        """Validate that a specific model is available"""
        pass
    
    @abstractmethod
    async def execute_agent(
        self,
        stage: str,
        prompt: str,
        model_name: str,
        system_prompt: str = "",
        timeout_seconds: int = 300,
        **kwargs
    ) -> AgentResult:
        """Execute an agent request with the given model"""
        pass
    
    @abstractmethod
    def get_provider_id(self) -> str:
        """Get the provider identifier (e.g., 'ollama', 'codex', 'claude')"""
        pass
    
    @abstractmethod
    def get_display_name(self) -> str:
        """Get human-readable display name"""
        pass
    
    @abstractmethod
    def get_agent_type(self) -> AgentType:
        """Get the AgentType enum value for this provider"""
        pass
    
    @abstractmethod
    def get_runner_type(self) -> StageRunner:
        """Get the StageRunner enum value for this provider"""
        pass


class OllamaProvider(ProviderInterface):
    """Ollama provider implementation - using existing OllamaAgentRunner from services.py"""
    
    def __init__(self, base_url: str = OLLAMA_BASE_URL):
        self.base_url = base_url.rstrip("/")
        self.runner = None
        # Lazy import
        self._services_module = None
    
    @property
    def services(self):
        if self._services_module is None:
            from . import services as svc
            self._services_module = svc
        return self._services_module
    
    def get_runner(self, model_name: str):
        """Get or create an OllamaAgentRunner instance"""
        if self.runner is None or self.runner.model != model_name or self.runner.base_url != self.base_url:
            self.runner = self.services.OllamaAgentRunner(base_url=self.base_url, model=model_name)
        return self.runner
    
    async def check_availability(self) -> bool:
        """Check if Ollama is reachable by trying a simple call"""
        try:
            # Try a minimal call to verify connection
            runner = self.get_runner(OLLAMA_MODEL)
            # We can't do a truly minimal call without context, so just verify base_url is reachable
            import urllib.request
            import json
            req = urllib.request.Request(
                f"{self.base_url}/api/tags",
                method="GET",
            )
            try:
                with urllib.request.urlopen(req, timeout=10) as resp:
                    data = json.loads(resp.read())
                    # Ollama returns {"models": [...]} if successful
                    return "models" in data
            except Exception:
                return False
        except Exception:
            return False
    
    async def get_available_models(self) -> List[ModelInfo]:
        """Get list of available Ollama models using /api/tags endpoint"""
        try:
            import urllib.request
            import json
            req = urllib.request.Request(
                f"{self.base_url}/api/tags",
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read())
                
            models = []
            for m in data.get("models", []):
                # Ollama /api/tags returns list of model info
                model_info = ModelInfo(
                    name=m.get("name", ""),
                    family=m.get("details", {}).get("family", ""),
                    parameters=m.get("details", {}).get("parameter_size", ""),
                    quantization=m.get("details", {}).get("quantization_level", ""),
                    description=m.get("details", {}).get("format", ""),
                )
                models.append(model_info)
            
            return models
        except Exception as exc:
            raise ProviderError(f"Failed to fetch Ollama models: {exc}")
    
    async def validate_model(self, model_name: str) -> bool:
        """Validate that an Ollama model is available"""
        try:
            models = await self.get_available_models()
            return any(model.name == model_name for model in models)
        except Exception:
            return False
    
    async def execute_agent(
        self,
        stage: str,
        prompt: str,
        model_name: str,
        system_prompt: str = "",
        timeout_seconds: int = 300,
        **kwargs
    ) -> AgentResult:
        """Execute an agent request with Ollama using the existing runner"""
        try:
            runner = self.get_runner(model_name)
            
            # Map stage to agent key
            agent_map = {
                "analysis": "analysis",
                "backend": "backend",
                "n8n": "n8n",
                "frontend": "frontend",
                "qa": "qa",
            }
            agent_key = agent_map.get(stage, "backend")
            
            # We need a minimal task and project for the runner
            # Create minimal objects
            from .models import SDLCTask, SDLCProjectConfig, AgentConfig, TaskState, RunStatus
            
            task = SDLCTask(
                base_task=TaskState(
                    id="temp",
                    task_id="temp",
                    project_path="",
                    branch="",
                    status=RunStatus.queued,
                    step=stage,
                ),
                title="Temp task",
                description=prompt,
            )
            
            project = SDLCProjectConfig(
                id="temp",
                name="Temp Project",
                agents={
                    agent_key: AgentConfig(
                        system_prompt=system_prompt,
                        timeout_seconds=timeout_seconds,
                    )
                },
            )
            
            # Run the agent
            if agent_key == "analysis":
                result = runner.run_analysis(task, project)
            else:
                result = runner.run_agent(agent_key, task, project, previous_results={})
            
            return result
            
        except Exception as exc:
            raise ProviderError(f"Ollama execution failed: {exc}")
    
    def get_provider_id(self) -> str:
        return "ollama"
    
    def get_display_name(self) -> str:
        return "Ollama (Local LLM)"
    
    def get_agent_type(self) -> AgentType:
        return AgentType.ollama
    
    def get_runner_type(self) -> StageRunner:
        return StageRunner.ollama


class CLIModelInfo(ModelInfo):
    reasoning_efforts: tuple[str, ...] = ()


class CodexModelInfo(CLIModelInfo):
    codex_profile: str = ""
    source: str = "codex_app_server"
    available: bool = True


def _cached_codex_models() -> list[dict]:
    """Use only the CLI's visible catalog if its App Server cannot answer."""
    import json
    from .cli_accounts import config_dir

    home = config_dir("codex")
    try:
        data = json.loads((home / "models_cache.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    rows = data.get("models") if isinstance(data, dict) else None
    return [
        {"model": row["slug"], "displayName": row.get("display_name"),
         "supportedReasoningEfforts": row.get("supported_reasoning_levels")}
        for row in (rows if isinstance(rows, list) else [])
        if isinstance(row, dict) and row.get("visibility") == "list"
        and isinstance(row.get("slug"), str) and row["slug"].strip()
    ]


class CodexProvider(ProviderInterface):
    """Codex CLI provider implementation"""
    
    def __init__(self):
        self.executable = "codex"
    
    async def check_availability(self) -> bool:
        """Check if Codex CLI is installed"""
        import shutil
        return shutil.which(self.executable) is not None
    
    async def get_available_models(self) -> List[ModelInfo]:
        """Get Codex models from the App Server catalog and the local Codex profiles."""
        from .execution_combos import codex_profile_entries, _avalai_key
        from .services import codex_account_status

        try:
            rows = (await codex_account_status(timeout=15)).get("models") or []
        except Exception:
            rows = []
        source = "codex_app_server" if rows else "codex_cache"
        models = {}
        for row in rows or _cached_codex_models():
            name = row.get("model") or row.get("id")
            if name:
                models[name] = CodexModelInfo(
                    name=name, family="OpenAI", description=row.get("displayName") or name,
                    source=source, supports_tool_calls=True,
                    reasoning_efforts=tuple(level["effort"] for level in row.get("supportedReasoningEfforts") or []
                                            if isinstance(level, dict) and level.get("effort")),
                )
        result = list(models.values())
        for entry in codex_profile_entries():
            provider = entry["model_provider"]
            result.append(CodexModelInfo(
                name=entry["model"], family=provider, codex_profile=entry["profile"],
                source="codex_profile", supports_tool_calls=True,
                reasoning_efforts=("low", "medium", "high"),
                available=provider != "avalai" or bool(_avalai_key()),
                description=f"Codex profile {entry['profile']}",
            ))
        return result

    async def validate_model(self, model_name: str) -> bool:
        """Validate a Codex model against the available model catalog"""
        try:
            models = await self.get_available_models()
            return any(m.name == model_name for m in models)
        except Exception:
            return False
    
    async def execute_agent(
        self,
        stage: str,
        prompt: str,
        model_name: str,
        system_prompt: str = "",
        timeout_seconds: int = 3600,
        **kwargs
    ) -> AgentResult:
        """Codex execution is handled by the existing CLI runner in sdlc_runner.py"""
        raise NotImplementedError("Codex agent execution is handled by run_cli_stage in sdlc_runner.py")
    
    def get_provider_id(self) -> str:
        return "codex"
    
    def get_display_name(self) -> str:
        return "Codex CLI"
    
    def get_agent_type(self) -> AgentType:
        return AgentType.codex
    
    def get_runner_type(self) -> StageRunner:
        return StageRunner.codex


class ClaudeProvider(ProviderInterface):
    """Claude CLI provider implementation"""
    
    def __init__(self):
        self.executable = "claude"

    async def check_availability(self) -> bool:
        import shutil
        return shutil.which(self.executable) is not None

    async def get_available_models(self) -> List[ModelInfo]:
        """Ask the signed-in CLI for its menu without starting a conversation."""
        import json
        from pathlib import Path
        from .services import agent_account_status, command
        from .cli_accounts import command_options

        try:
            await agent_account_status(AgentType.claude, timeout=10)
        except RuntimeError:
            return []
        request = {"type": "control_request", "request_id": "models", "request": {"subtype": "initialize"}}
        code, output = await command(
            [self.executable, "--print", "--input-format", "stream-json", "--output-format",
             "stream-json", "--verbose", "--no-session-persistence", "--strict-mcp-config", "--tools", ""],
            Path.cwd(), timeout=15, stdin_text=json.dumps(request) + "\n", **command_options("claude"),
        )
        if code:
            raise ProviderError("Could not read the Claude Code model catalog")
        for line in output.splitlines():
            try:
                message = json.loads(line)
            except ValueError:
                continue
            if not isinstance(message, dict) or message.get("type") != "control_response":
                continue
            response = message.get("response") or {}
            if response.get("request_id") != "models" or response.get("subtype") != "success":
                continue
            return [
                CLIModelInfo(name=row["value"], family="Anthropic",
                             reasoning_efforts=tuple(row.get("supportedEffortLevels") or []))
                for row in response["response"].get("models", [])
                if row.get("value") and row["value"] != "default"
            ]
        raise ProviderError("Claude Code returned no model catalog")

    async def validate_model(self, model_name: str) -> bool:
        """Accept any non-empty string — the CLI will reject unknown models at runtime."""
        return bool(model_name and model_name.strip())
    
    async def execute_agent(
        self,
        stage: str,
        prompt: str,
        model_name: str,
        system_prompt: str = "",
        timeout_seconds: int = 3600,
        **kwargs
    ) -> AgentResult:
        """Claude execution is handled by the existing CLI runner in sdlc_runner.py"""
        raise NotImplementedError("Claude agent execution is handled by run_cli_stage in sdlc_runner.py")
    
    def get_provider_id(self) -> str:
        return "claude"
    
    def get_display_name(self) -> str:
        return "Claude CLI"
    
    def get_agent_type(self) -> AgentType:
        return AgentType.claude
    
    def get_runner_type(self) -> StageRunner:
        return StageRunner.claude


class AvalaProvider(ProviderInterface):
    """AVALAI API provider implementation - OpenAI-compatible API"""
    
    def __init__(self):
        self._api_key = None
        self._base_url = None
        self._adapter = None
    
    def _get_adapter(self):
        """Do not cache a user's API key or model list on the global provider."""
        from .personal_credentials import ai_key
        if key := ai_key("avalai"):
            from .avalai_runtime_adapter import AvalaRuntimeAdapter
            return AvalaRuntimeAdapter(api_key=key)
        if self._adapter is None:
            from .avalai_runtime_adapter import AvalaRuntimeAdapter
            self._adapter = AvalaRuntimeAdapter()
        return self._adapter
    
    async def check_availability(self) -> bool:
        """Check if AVALAI API is configured and accessible"""
        adapter = self._get_adapter()
        return await adapter.is_available()
    
    async def get_available_models(self) -> List[ModelInfo]:
        """Get available models from AVALAI API"""
        try:
            adapter = self._get_adapter()
            models_data = await adapter.get_available_models()
            
            models = []
            for m in models_data:
                model_id = m.get("id", "")
                if not model_id:
                    continue
                models.append(ModelInfo(
                    name=model_id,
                    family=m.get("owned_by", "AVALAI"),
                    parameters="",
                    description=model_id,
                    supports_tool_calls=True,
                ))
            
            # If no models returned, provide defaults
            if not models:
                models = [
                    ModelInfo(name="gpt-6.1-terra", family="AVALAI", description="GPT 6.1 Terra"),
                    ModelInfo(name="gpt-4", family="OpenAI", description="GPT-4"),
                    ModelInfo(name="gpt-3.5-turbo", family="OpenAI", description="GPT-3.5 Turbo"),
                ]
            
            return models
        except Exception:
            # Return default models on error
            return [
                ModelInfo(name="gpt-6.1-terra", family="AVALAI", description="GPT 6.1 Terra (default)"),
                ModelInfo(name="gpt-4", family="OpenAI", description="GPT-4"),
                ModelInfo(name="gpt-3.5-turbo", family="OpenAI", description="GPT-3.5 Turbo"),
            ]
    
    async def validate_model(self, model_name: str) -> bool:
        """Accept any non-empty string — the API will reject unknown models at runtime"""
        return bool(model_name and model_name.strip())
    
    async def execute_agent(
        self,
        stage: str,
        prompt: str,
        model_name: str,
        system_prompt: str = "",
        timeout_seconds: int = 3600,
        **kwargs
    ) -> AgentResult:
        """AVALAI execution is handled by the AVALAI runtime adapter"""
        raise NotImplementedError("AVALAI agent execution is handled by AVALAI runtime adapter")
    
    def get_provider_id(self) -> str:
        return "avalai"
    
    def get_display_name(self) -> str:
        return "AVALAI API"
    
    def get_agent_type(self) -> AgentType:
        return AgentType.avalai
    
    def get_runner_type(self) -> StageRunner:
        return StageRunner.ollama  # Uses similar pattern to Ollama (API-based)


class ProviderRegistry:
    """Registry for managing available providers"""
    
    def __init__(self):
        self._providers: Dict[str, ProviderInterface] = {}
        self._initialize_providers()
    
    def _initialize_providers(self):
        """Initialize all available providers"""
        self._providers["ollama"] = OllamaProvider()
        self._providers["codex"] = CodexProvider()
        self._providers["claude"] = ClaudeProvider()
        self._providers["avalai"] = AvalaProvider()
    
    def get_provider(self, provider_id: str) -> Optional[ProviderInterface]:
        """Get a provider by ID"""
        return self._providers.get(provider_id)
    
    def get_all_providers(self) -> List[ProviderInterface]:
        """Get all registered providers"""
        return list(self._providers.values())
    
    async def get_available_providers(self) -> List[Dict[str, Any]]:
        """Get list of all providers with their availability status"""
        providers_info = []
        
        for provider in self.get_all_providers():
            try:
                available = await provider.check_availability()
                providers_info.append({
                    "id": provider.get_provider_id(),
                    "name": provider.get_display_name(),
                    "available": available,
                    "agent_type": provider.get_agent_type().value,
                    "runner_type": provider.get_runner_type().value,
                })
            except Exception:
                providers_info.append({
                    "id": provider.get_provider_id(),
                    "name": provider.get_display_name(),
                    "available": False,
                    "agent_type": provider.get_agent_type().value,
                    "runner_type": provider.get_runner_type().value,
                    "error": "Failed to check availability",
                })
        
        return providers_info
    
    async def get_provider_models(self, provider_id: str) -> List[ModelInfo]:
        """Get available models for a specific provider"""
        provider = self.get_provider(provider_id)
        if not provider:
            raise ProviderError(f"Provider '{provider_id}' not found")
        
        if not await provider.check_availability():
            raise ProviderUnavailableError(f"Provider '{provider_id}' is unavailable")
        
        try:
            return await provider.get_available_models()
        except Exception as exc:
            raise ProviderError(f"Failed to get models for provider '{provider_id}': {exc}")


# Global provider registry instance
provider_registry = ProviderRegistry()
