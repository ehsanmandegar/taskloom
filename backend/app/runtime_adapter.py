"""
Runtime Adapter Interface - Core abstraction for AI execution environments.

This module defines the RuntimeAdapter interface that isolates Runtime-specific
execution logic (CLI command construction, process management, output streaming)
from the core SDLC orchestration logic.

A Runtime is the execution environment that runs an AI agent (e.g., Codex CLI,
Claude CLI, Ollama API). Each Runtime has its own adapter implementation.

Key Principles:
- Runtime, Provider, Model, and Tools are independently configurable
- All Runtime-specific logic is isolated in adapter implementations
- The SDLC orchestrator knows nothing about specific Runtimes
- New Runtimes can be added without modifying orchestration code
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from typing import AsyncIterator, Optional


class RuntimeStatus(str, Enum):
    """Runtime availability status"""
    available = "available"           # Runtime is installed and ready
    not_installed = "not_installed"   # Runtime executable not found
    not_configured = "not_configured" # Runtime installed but not configured
    version_incompatible = "version_incompatible"  # Unsupported version
    error = "error"                   # Error checking status


@dataclass
class RuntimeInfo:
    """Runtime identification and status information"""
    runtime_id: str
    display_name: str
    status: RuntimeStatus
    version: str = ""
    executable_path: str = ""
    error_message: str = ""
    supported_providers: list[str] = None
    capabilities: dict = None
    
    def __post_init__(self):
        if self.supported_providers is None:
            self.supported_providers = []
        if self.capabilities is None:
            self.capabilities = {}


@dataclass
class ExecutionConfig:
    """Configuration for a single execution"""
    workdir: Path
    prompt: str
    provider: str
    model: str
    tools: list[str]
    session_id: Optional[str] = None
    timeout_seconds: int = 3600
    max_retries: int = 2
    runtime_specific_options: dict = None
    
    def __post_init__(self):
        if self.runtime_specific_options is None:
            self.runtime_specific_options = {}


@dataclass
class ExecutionResult:
    """Result of an execution"""
    exit_code: int
    output: str
    success: bool
    error_message: str = ""
    duration_seconds: float = 0.0
    metadata: dict = None
    
    def __post_init__(self):
        if self.metadata is None:
            self.metadata = {}


class RuntimeAdapter(ABC):
    """
    Abstract base class for Runtime adapters.
    
    Each Runtime (Codex, Claude, Ollama API, etc.) implements this interface
    to provide its specific execution logic while maintaining a uniform interface
    for the SDLC orchestrator.
    """
    
    # ========== Identity ==========
    
    @abstractmethod
    def runtime_id(self) -> str:
        """
        Unique identifier for this Runtime.
        
        Examples: "codex", "claude", "ollama-api", "opencode", "hermes"
        
        Returns:
            str: Lowercase identifier used in configuration
        """
        pass
    
    @abstractmethod
    def display_name(self) -> str:
        """
        Human-readable name for this Runtime.
        
        Examples: "Codex CLI", "Claude Code CLI", "Ollama API"
        
        Returns:
            str: Display name for UI
        """
        pass
    
    # ========== Availability ==========
    
    @abstractmethod
    async def get_info(self) -> RuntimeInfo:
        """
        Get complete Runtime information and status.
        
        This method checks:
        - Is the Runtime installed/accessible?
        - What version is installed?
        - What is the executable path?
        - What providers does it support?
        - What capabilities does it have?
        
        Returns:
            RuntimeInfo: Complete Runtime information
        """
        pass
    
    @abstractmethod
    async def is_available(self) -> bool:
        """
        Quick check if Runtime is available for execution.
        
        This is a lightweight check used for quick validation.
        For detailed status, use get_info().
        
        Returns:
            bool: True if Runtime can be used, False otherwise
        """
        pass
    
    @abstractmethod
    async def get_version(self) -> str:
        """
        Get the Runtime version string.
        
        Examples: "2.1.0", "1.5.2", "unknown"
        
        Returns:
            str: Version string or "unknown" if unavailable
        """
        pass
    
    # ========== Configuration ==========
    
    @abstractmethod
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """
        Validate that an execution configuration is valid for this Runtime.
        
        Checks:
        - Is the provider supported by this Runtime?
        - Are the required options present?
        - Are the values valid?
        
        Does NOT check:
        - Whether provider is reachable (that's CompatibilityValidator's job)
        - Whether model exists (that's CompatibilityValidator's job)
        
        Args:
            config: Execution configuration to validate
            
        Returns:
            tuple[bool, str]: (is_valid, error_message)
                - (True, "") if valid
                - (False, "reason") if invalid
        """
        pass
    
    @abstractmethod
    def supported_providers(self) -> list[str]:
        """
        List of Provider IDs this Runtime can work with.
        
        Examples:
        - Codex: ["openai"]
        - Claude: ["anthropic"]
        - Ollama API: ["ollama-local", "ollama-cloud"]
        - OpenCode: ["openai", "anthropic", "ollama-local", "custom"]
        
        Returns:
            list[str]: List of supported provider IDs
        """
        pass
    
    # ========== Execution ==========
    
    @abstractmethod
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[callable] = None
    ) -> ExecutionResult:
        """
        Execute an agent with the given configuration.
        
        This is the main execution method. It should:
        1. Construct the command (if CLI) or prepare the request (if API)
        2. Launch the process or make the API call
        3. Stream output to output_callback if provided
        4. Wait for completion
        5. Parse the result
        6. Return ExecutionResult
        
        The output_callback is called with each chunk of output as it arrives:
            output_callback(chunk: str) -> None
        
        Args:
            config: Execution configuration
            output_callback: Optional callback for streaming output
            
        Returns:
            ExecutionResult: Result of execution
            
        Raises:
            RuntimeError: If execution fails to start
            TimeoutError: If execution exceeds timeout
        """
        pass
    
    # ========== Optional: Advanced Features ==========
    
    async def cancel_execution(self, session_id: str) -> bool:
        """
        Cancel a running execution by session ID.
        
        Optional: Implement if the Runtime supports cancellation.
        Default implementation returns False (not supported).
        
        Args:
            session_id: Session ID to cancel
            
        Returns:
            bool: True if cancelled, False if not supported or failed
        """
        return False
    
    async def resume_execution(self, session_id: str) -> bool:
        """
        Resume a previously interrupted execution.
        
        Optional: Implement if the Runtime supports resumption.
        Default implementation returns False (not supported).
        
        Args:
            session_id: Session ID to resume
            
        Returns:
            bool: True if resumed, False if not supported or failed
        """
        return False
    
    def supports_streaming(self) -> bool:
        """
        Whether this Runtime supports streaming output.
        
        Returns:
            bool: True if streaming is supported, False otherwise
        """
        return True  # Most runtimes support streaming
    
    def supports_session_continuation(self) -> bool:
        """
        Whether this Runtime supports continuing a session with follow-up messages.
        
        Returns:
            bool: True if session continuation is supported
        """
        return True  # Most runtimes support this
    
    def supports_tool_calling(self) -> bool:
        """
        Whether this Runtime supports tool/function calling.
        
        Returns:
            bool: True if tool calling is supported
        """
        return True  # Most modern runtimes support this
    
    # ========== Helpers ==========
    
    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(runtime_id={self.runtime_id()!r})"


# ========== Helper Functions ==========

def parse_exit_code(exit_code: int, runtime_id: str) -> tuple[bool, str]:
    """
    Parse a Runtime exit code into success/failure and message.
    
    Common conventions:
    - 0: Success
    - 1: General error
    - 2: Usage/configuration error
    - 124: Timeout
    - 130: Interrupted (Ctrl+C)
    - 137: Killed (SIGKILL)
    
    Args:
        exit_code: Process exit code
        runtime_id: Runtime identifier for context
        
    Returns:
        tuple[bool, str]: (success, error_message)
    """
    if exit_code == 0:
        return True, ""
    elif exit_code == 124:
        return False, f"{runtime_id} execution timed out"
    elif exit_code == 130:
        return False, f"{runtime_id} execution was interrupted"
    elif exit_code == 137:
        return False, f"{runtime_id} execution was killed"
    elif exit_code == 2:
        return False, f"{runtime_id} configuration or usage error"
    else:
        return False, f"{runtime_id} execution failed with exit code {exit_code}"


def validate_workdir(workdir: Path) -> tuple[bool, str]:
    """
    Validate that a working directory is valid for execution.
    
    Args:
        workdir: Path to working directory
        
    Returns:
        tuple[bool, str]: (is_valid, error_message)
    """
    if not workdir.exists():
        return False, f"Working directory does not exist: {workdir}"
    if not workdir.is_dir():
        return False, f"Working directory is not a directory: {workdir}"
    if not workdir.is_absolute():
        return False, f"Working directory must be absolute: {workdir}"
    return True, ""


def sanitize_session_id(session_id: Optional[str]) -> str:
    """
    Sanitize a session ID for safe use in filenames and commands.
    
    Args:
        session_id: Session ID to sanitize
        
    Returns:
        str: Sanitized session ID or empty string if None
    """
    if not session_id:
        return ""
    # Allow only alphanumeric, dash, underscore
    import re
    sanitized = re.sub(r'[^a-zA-Z0-9_-]', '', session_id)
    return sanitized[:100]  # Limit length
