"""
Native Agent Runtime - TaskLoom's built-in coding agent loop.

This runtime provides a complete agent execution loop with tool calling support
for any OpenAI-compatible chat API. It's TaskLoom's answer to CLI-based agents
like Codex and Claude, but working with API providers instead.

Architecture:
- Generic: Works with any OpenAI-compatible API (Ollama, AVALAI, OpenAI, etc.)
- Configurable: Tools, iteration limits, temperature all configurable
- Monitored: Full change tracking, iteration counting, timeout handling
- Safe: Sandboxed file access, command filtering, path validation

Usage:
    runtime = NativeAgentRuntime(provider_config)
    result = await runtime.execute(config)
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import time
import urllib.request
import urllib.error
from pathlib import Path
from typing import Optional, Callable

from .models import Change, AgentResult, TestResults, SDLCTask, SDLCProjectConfig, AgentConfig
from .runtime_adapter import (
    RuntimeAdapter,
    RuntimeInfo,
    RuntimeStatus,
    ExecutionConfig,
    ExecutionResult,
    validate_workdir,
)


class ProviderConfig:
    """Configuration for an API provider (Ollama, AVALAI, OpenAI-compatible)."""
    
    def __init__(
        self,
        provider_id: str,
        base_url: str,
        api_key: str = "",
        model: str = "",
        timeout: int = 600,
    ):
        self.provider_id = provider_id
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout = timeout


class NativeAgentRuntime(RuntimeAdapter):
    """
    TaskLoom's native agent runtime with full coding agent loop.
    
    This runtime implements a complete agent execution loop with:
    - Tool calling (read_file, write_file, list_files, delete_file, search_files, run_command)
    - Iterative execution (up to configurable max iterations)
    - Change tracking
    - Safe command filtering
    - Multi-directory read access
    - OpenAI-compatible API support (works with Ollama, AVALAI, OpenAI, etc.)
    
    Unlike CLI-based runtimes (Codex, Claude), this runtime:
    - Has full visibility into agent actions (every tool call is recorded)
    - Provides granular control over tool execution
    - Works with any OpenAI-compatible API provider
    - Is fully integrated with TaskLoom's monitoring and control systems
    """
    
    def __init__(self, provider: ProviderConfig, max_iterations: int = 10, temperature: float = 0.3):
        """
        Initialize native agent runtime.
        
        Args:
            provider: Provider configuration (endpoint, API key, model)
            max_iterations: Maximum number of agent loop iterations
            temperature: Model temperature (0-1, lower is more deterministic)
        """
        self.provider = provider
        self.max_iterations = max_iterations
        self.temperature = temperature
        self.tools = self._create_tools()
        self._last_tool_calls = 0
        self._last_iterations = 0
    
    # ========== RuntimeAdapter Interface ==========
    
    def runtime_id(self) -> str:
        return "native"
    
    def display_name(self) -> str:
        return "TaskLoom Native Agent Runtime"
    
    async def get_info(self) -> RuntimeInfo:
        """Get runtime information and status."""
        # Test provider connection
        try:
            await self._test_connection()
            status = RuntimeStatus.available
            error_msg = ""
        except Exception as exc:
            status = RuntimeStatus.error
            error_msg = str(exc)
        
        return RuntimeInfo(
            runtime_id=self.runtime_id(),
            display_name=self.display_name(),
            status=status,
            version="1.0.0",
            executable_path=self.provider.base_url,
            error_message=error_msg,
            supported_providers=["ollama", "avalai", "openai", "openai_compatible"],
            capabilities={
                "streaming": True,
                "session_continuation": True,
                "tool_calling": True,
                "local_execution": True,
                "full_visibility": True,
                "sandboxed": True,
                "max_iterations": self.max_iterations,
            }
        )
    
    async def is_available(self) -> bool:
        """Quick check if runtime is available."""
        try:
            await self._test_connection()
            return True
        except Exception:
            return False
    
    async def get_version(self) -> str:
        """Get runtime version."""
        return "1.0.0"
    
    def validate_config(self, config: ExecutionConfig) -> tuple[bool, str]:
        """Validate execution configuration."""
        # Check workdir
        valid, error = validate_workdir(config.workdir)
        if not valid:
            return False, error
        
        # Check provider
        if config.provider not in self.supported_providers():
            return False, f"Native runtime does not support provider '{config.provider}'"
        
        # Model is required
        if not config.model and not self.provider.model:
            return False, "Model name is required"
        
        return True, ""
    
    def supported_providers(self) -> list[str]:
        """List of supported provider types."""
        return ["ollama", "avalai", "openai", "openai_compatible"]
    
    async def execute(
        self,
        config: ExecutionConfig,
        output_callback: Optional[Callable] = None
    ) -> ExecutionResult:
        """
        Execute agent with native runtime.
        
        This is the main entry point. It:
        1. Validates configuration
        2. Builds initial messages
        3. Runs agent loop with tool calling
        4. Tracks changes and iterations
        5. Returns execution result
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
        
        # Determine model
        model = config.model or self.provider.model
        if not model:
            return ExecutionResult(
                exit_code=2,
                output="",
                success=False,
                error_message="Model name is required",
                duration_seconds=time.time() - start_time
            )
        
        # Build messages
        messages = [
            {"role": "system", "content": self._build_system_prompt()},
            {"role": "user", "content": config.prompt}
        ]
        
        # Get extra readable directories
        extra_read_dirs = config.runtime_specific_options.get("extra_read_dirs", [])
        extra_read_dirs = [Path(d) for d in extra_read_dirs if d]
        
        try:
            # Run agent loop
            response, changes = await self._agent_loop(
                messages=messages,
                model=model,
                workdir=config.workdir,
                extra_read_dirs=extra_read_dirs,
                output_callback=output_callback,
            )
            
            duration = time.time() - start_time
            
            return ExecutionResult(
                exit_code=0,
                output=response,
                success=True,
                error_message="",
                duration_seconds=duration,
                metadata={
                    "runtime": self.runtime_id(),
                    "provider": self.provider.provider_id,
                    "model": model,
                    "iterations": self._last_iterations,
                    "tool_calls": self._last_tool_calls,
                    "changes": len(changes),
                }
            )
            
        except asyncio.TimeoutError:
            return ExecutionResult(
                exit_code=124,
                output="",
                success=False,
                error_message=f"Execution timed out after {config.timeout_seconds}s",
                duration_seconds=time.time() - start_time
            )
        except Exception as exc:
            return ExecutionResult(
                exit_code=1,
                output="",
                success=False,
                error_message=f"Execution failed: {exc}",
                duration_seconds=time.time() - start_time
            )
    
    def supports_streaming(self) -> bool:
        return True
    
    def supports_session_continuation(self) -> bool:
        return True
    
    def supports_tool_calling(self) -> bool:
        return True
    
    # ========== Agent Loop Implementation ==========
    
    async def _agent_loop(
        self,
        messages: list[dict],
        model: str,
        workdir: Path,
        extra_read_dirs: list[Path],
        output_callback: Optional[Callable] = None,
    ) -> tuple[str, list[Change]]:
        """
        Main agent execution loop with tool calling.
        
        This implements the agentic behavior:
        1. Send messages to model
        2. If model calls tools, execute them
        3. Add tool results to messages
        4. Repeat until model provides final answer or max iterations reached
        
        Returns:
            tuple: (final_response, list_of_changes)
        """
        changes = []
        iteration = 0
        nudged = False
        self._last_tool_calls = 0
        
        while iteration < self.max_iterations:
            iteration += 1
            
            # Call model with current messages
            response = await self._call_model(messages, model, output_callback)
            
            # Extract message
            message = response.get("message", {})
            tool_calls = message.get("tool_calls", [])
            
            if tool_calls:
                # Model wants to use tools
                # Echo the assistant's tool-call message into history
                messages.append({
                    "role": "assistant",
                    "content": message.get("content") or "",
                    "tool_calls": tool_calls,
                })
                
                # Execute each tool call
                for tool_call in tool_calls:
                    self._last_tool_calls += 1
                    tool_name = tool_call.get("function", {}).get("name")
                    
                    # Parse arguments (may be string or dict depending on API)
                    raw_args = tool_call.get("function", {}).get("arguments", {})
                    tool_args = self._parse_tool_args(raw_args)
                    
                    # Execute tool
                    result = await self._execute_tool(
                        tool_name, tool_args, workdir, extra_read_dirs
                    )
                    
                    # Track file changes
                    if tool_name == "write_file":
                        file_path = tool_args.get("path")
                        if file_path:
                            kind = "created" if not (workdir / file_path).exists() else "modified"
                            changes.append(Change(
                                file=file_path,
                                description=f"Modified by native agent (tool call #{self._last_tool_calls})",
                                kind=kind
                            ))
                    elif tool_name == "delete_file":
                        file_path = tool_args.get("path")
                        if file_path:
                            changes.append(Change(
                                file=file_path,
                                description=f"Deleted by native agent (tool call #{self._last_tool_calls})",
                                kind="deleted"
                            ))
                    
                    # Add tool result to messages
                    tool_msg = {
                        "role": "tool",
                        "content": json.dumps(result),
                        "tool_name": tool_name,
                    }
                    if tool_call.get("id"):
                        tool_msg["tool_call_id"] = tool_call["id"]
                    messages.append(tool_msg)
                
            else:
                # No more tool calls, model provided final answer
                final_response = message.get("content", "") or ""
                
                if final_response.strip():
                    self._last_iterations = iteration
                    return final_response, changes
                
                # Empty content after tool use: nudge once for final report
                if not nudged:
                    nudged = True
                    messages.append({
                        "role": "user",
                        "content": "Output your final answer now as exactly one ```json block. Do not call any more tools.",
                    })
                    continue
                
                # Still empty after nudge
                self._last_iterations = iteration
                return final_response, changes
        
        # Max iterations reached
        self._last_iterations = iteration
        raise RuntimeError(f"Maximum iterations ({self.max_iterations}) reached without completion")
    
    async def _call_model(
        self,
        messages: list[dict],
        model: str,
        output_callback: Optional[Callable] = None
    ) -> dict:
        """
        Call the model API with messages and tool definitions.
        
        Args:
            messages: Conversation history
            model: Model name
            output_callback: Optional callback for streaming
        
        Returns:
            dict: Response with message and tool_calls
        """
        payload = {
            "model": model,
            "messages": messages,
            "tools": self.tools,
            "stream": False,  # TODO: Implement streaming
            "temperature": self.temperature,
        }
        
        # Add API key if present
        headers = {"Content-Type": "application/json"}
        if self.provider.api_key:
            headers["Authorization"] = f"Bearer {self.provider.api_key}"
        
        # Determine endpoint
        endpoint = f"{self.provider.base_url}/api/chat"  # Ollama format
        if "v1" in self.provider.base_url or self.provider.api_key:
            endpoint = f"{self.provider.base_url}/chat/completions"  # OpenAI format
        
        try:
            req = urllib.request.Request(
                endpoint,
                data=json.dumps(payload).encode(),
                headers=headers,
                method="POST",
            )
            
            loop = asyncio.get_event_loop()
            
            def _execute_request():
                with urllib.request.urlopen(req, timeout=self.provider.timeout) as resp:
                    return json.loads(resp.read())
            
            response = await loop.run_in_executor(None, _execute_request)
            return response
            
        except urllib.error.HTTPError as exc:
            error_body = exc.read().decode('utf-8', errors='ignore')
            raise RuntimeError(f"API error {exc.code}: {exc.reason} - {error_body}")
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Cannot connect to {self.provider.base_url}: {exc.reason}")
    
    async def _test_connection(self):
        """Test connection to provider API."""
        # Simple version check or model list request
        headers = {}
        if self.provider.api_key:
            headers["Authorization"] = f"Bearer {self.provider.api_key}"
        
        # Try version endpoint (Ollama)
        try:
            req = urllib.request.Request(
                f"{self.provider.base_url}/api/version",
                headers=headers,
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=10):
                return
        except Exception:
            pass
        
        # Try tags/models endpoint
        try:
            endpoint = f"{self.provider.base_url}/api/tags"
            if "v1" in self.provider.base_url or self.provider.api_key:
                endpoint = f"{self.provider.base_url}/models"
            
            req = urllib.request.Request(endpoint, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=10):
                return
        except Exception as exc:
            raise RuntimeError(f"Cannot connect to provider: {exc}")
    
    def _parse_tool_args(self, raw_args) -> dict:
        """Parse tool arguments (may be string or dict)."""
        if isinstance(raw_args, str):
            try:
                return json.loads(raw_args) if raw_args.strip() else {}
            except json.JSONDecodeError:
                return {}
        elif isinstance(raw_args, dict):
            return raw_args
        else:
            return {}
    
    # ========== Tool Definitions ==========
    
    def _create_tools(self) -> list[dict]:
        """Create tool definitions for the model."""
        return [
            {
                "type": "function",
                "function": {
                    "name": "read_file",
                    "description": "Read the contents of a file",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "path": {
                                "type": "string",
                                "description": "Path to the file relative to project root"
                            }
                        },
                        "required": ["path"]
                    }
                }
            },
            {
                "type": "function",
                "function": {
                    "name": "list_files",
                    "description": "List files in a directory",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "path": {
                                "type": "string",
                                "description": "Directory path relative to project root (optional)",
                                "default": "."
                            },
                            "recursive": {
                                "type": "boolean",
                                "description": "Whether to list recursively",
                                "default": False
                            }
                        }
                    }
                }
            },
            {
                "type": "function",
                "function": {
                    "name": "write_file",
                    "description": "Create or modify a file",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "path": {
                                "type": "string",
                                "description": "Path to the file relative to project root"
                            },
                            "content": {
                                "type": "string",
                                "description": "File content to write"
                            },
                            "append": {
                                "type": "boolean",
                                "description": "Whether to append to existing file",
                                "default": False
                            }
                        },
                        "required": ["path", "content"]
                    }
                }
            },
            {
                "type": "function",
                "function": {
                    "name": "delete_file",
                    "description": "Delete a file",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "path": {
                                "type": "string",
                                "description": "Path to the file relative to project root"
                            }
                        },
                        "required": ["path"]
                    }
                }
            },
            {
                "type": "function",
                "function": {
                    "name": "search_files",
                    "description": "Search for text in files",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "pattern": {
                                "type": "string",
                                "description": "Text pattern to search for"
                            },
                            "path": {
                                "type": "string",
                                "description": "Directory path to search in (optional)",
                                "default": "."
                            }
                        },
                        "required": ["pattern"]
                    }
                }
            },
            {
                "type": "function",
                "function": {
                    "name": "run_command",
                    "description": "Run a safe shell command (npm, python, git read-only, etc.)",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "command": {
                                "type": "string",
                                "description": "Command to run"
                            },
                            "working_dir": {
                                "type": "string",
                                "description": "Working directory (optional)",
                                "default": "."
                            }
                        },
                        "required": ["command"]
                    }
                }
            }
        ]
    
    def _build_system_prompt(self) -> str:
        """Build system prompt for the agent."""
        return (
            "You are a software development assistant with access to file system tools.\n\n"
            "## HOW TO WORK — MANDATORY\n"
            "You have real tools available: read_file, list_files, write_file, delete_file, "
            "search_files, run_command.\n\n"
            "You MUST actually CALL these tools to inspect and modify files. Never write "
            "narrations like 'I need to check...' or 'we should look at...' — instead, "
            "call the tool immediately. Do not produce a plan as your answer; execute it.\n\n"
            "Your working directory is the project root. Paths given to tools are relative to it.\n\n"
            "Only after the required file changes exist on disk may you write your final report.\n"
        )
    
    # ========== Tool Execution ==========
    
    def _is_safe_command(self, command: str) -> bool:
        """Check if a command is safe to run."""
        safe_prefixes = [
            "npm ", "yarn ", "pnpm ",
            "python ", "python3 ", "pip ", "pip3 ",
            "node ", "npx ",
            "git status", "git diff", "git log", "git show",
            "go ", "cargo ", "dotnet ",
            "make ", "cmake ",
            "pytest ", "jest ", "vitest ",
        ]
        command_lower = command.lower()
        return any(command_lower.startswith(prefix) for prefix in safe_prefixes)
    
    def _resolve_read_path(self, raw: str, workdir: Path, extra_read_dirs: list[Path]) -> Path | None:
        """Resolve a path for reading: try workdir first, then each extra_read_dir."""
        candidate = (workdir / raw).resolve()
        if candidate.is_relative_to(workdir):
            return candidate
        
        for extra in extra_read_dirs:
            candidate = (extra / raw).resolve()
            if candidate.is_relative_to(extra):
                return candidate
        
        # Absolute path allowed for reading if it falls under any allowed root
        abs_candidate = Path(raw).resolve()
        if abs_candidate.is_relative_to(workdir):
            return abs_candidate
        for extra in extra_read_dirs:
            if abs_candidate.is_relative_to(extra):
                return abs_candidate
        
        return None
    
    async def _execute_tool(
        self,
        tool_name: str,
        args: dict,
        workdir: Path,
        extra_read_dirs: list[Path]
    ) -> dict:
        """Execute a tool call with proper sandboxing."""
        try:
            if tool_name == "read_file":
                file_path = self._resolve_read_path(args["path"], workdir, extra_read_dirs)
                if file_path is None:
                    return {"error": f"Path not accessible for reading: {args['path']}"}
                if not file_path.exists():
                    return {"error": f"File not found: {args['path']}"}
                content = file_path.read_text(encoding="utf-8", errors="ignore")
                return {"content": content}
            
            elif tool_name == "list_files":
                raw = args.get("path", ".")
                dir_path = self._resolve_read_path(raw, workdir, extra_read_dirs)
                if dir_path is None:
                    dir_path = workdir / raw
                if not dir_path.exists():
                    return {"error": f"Directory not found: {raw}"}
                if not dir_path.is_dir():
                    return {"error": f"Not a directory: {raw}"}
                
                files = []
                recursive = args.get("recursive", False)
                
                if recursive:
                    for root, dirs, filenames in os.walk(dir_path):
                        dirs[:] = [d for d in dirs if not d.startswith(".")]
                        for filename in filenames:
                            if not filename.startswith("."):
                                try:
                                    rel_path = (Path(root) / filename).relative_to(workdir)
                                except ValueError:
                                    rel_path = Path(root) / filename
                                files.append(str(rel_path))
                else:
                    for item in dir_path.iterdir():
                        if not item.name.startswith("."):
                            try:
                                rel_path = item.relative_to(workdir)
                            except ValueError:
                                rel_path = item
                            files.append(str(rel_path))
                
                return {"files": files}
            
            elif tool_name == "write_file":
                file_path = workdir / args["path"]
                if not file_path.is_relative_to(workdir):
                    return {"error": "Path traversal attempt blocked"}
                
                # Create parent directories
                file_path.parent.mkdir(parents=True, exist_ok=True)
                
                content = args["content"]
                if args.get("append", False) and file_path.exists():
                    with file_path.open("a", encoding="utf-8") as f:
                        f.write(content)
                else:
                    file_path.write_text(content, encoding="utf-8")
                
                return {"success": True, "path": str(file_path.relative_to(workdir))}
            
            elif tool_name == "delete_file":
                file_path = workdir / args["path"]
                if not file_path.is_relative_to(workdir):
                    return {"error": "Path traversal attempt blocked"}
                if not file_path.exists():
                    return {"error": f"File not found: {args['path']}"}
                
                file_path.unlink()
                return {"success": True, "path": str(file_path.relative_to(workdir))}
            
            elif tool_name == "search_files":
                raw_search = args.get("path", ".")
                search_path = self._resolve_read_path(raw_search, workdir, extra_read_dirs)
                if search_path is None:
                    search_path = workdir / raw_search
                if not search_path.exists():
                    return {"error": f"Path not found: {raw_search}"}
                
                pattern = args["pattern"]
                results = []
                
                for root, dirs, filenames in os.walk(search_path):
                    dirs[:] = [d for d in dirs if not d.startswith(".")]
                    for filename in filenames:
                        if filename.startswith("."):
                            continue
                        file_path = Path(root) / filename
                        try:
                            content = file_path.read_text(encoding="utf-8", errors="ignore")
                            if pattern in content:
                                try:
                                    rel_path = file_path.relative_to(workdir)
                                except ValueError:
                                    rel_path = file_path
                                results.append({
                                    "file": str(rel_path),
                                    "matches": content.count(pattern)
                                })
                        except Exception:
                            continue
                
                return {"results": results}
            
            elif tool_name == "run_command":
                if not self._is_safe_command(args["command"]):
                    return {"error": "Command not allowed for security reasons"}
                
                working_dir = workdir / args.get("working_dir", ".")
                if not working_dir.is_relative_to(workdir):
                    return {"error": "Path traversal attempt blocked"}
                
                import subprocess
                try:
                    result = subprocess.run(
                        args["command"],
                        shell=True,
                        cwd=str(working_dir),
                        capture_output=True,
                        text=True,
                        timeout=60
                    )
                    return {
                        "exit_code": result.returncode,
                        "stdout": result.stdout,
                        "stderr": result.stderr
                    }
                except subprocess.TimeoutExpired:
                    return {"error": "Command timeout"}
                except Exception as e:
                    return {"error": str(e)}
            
            else:
                return {"error": f"Unknown tool: {tool_name}"}
                
        except Exception as exc:
            return {"error": str(exc)}
