"""
Tests for Native Agent Runtime.

Tests the core agent loop functionality with tool calling support.
All external API calls are mocked - no live Ollama or API access required.
"""

import pytest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch
import json

from backend.app.native_agent_runtime import NativeAgentRuntime, ProviderConfig
from backend.app.runtime_adapter import ExecutionConfig, RuntimeStatus


@pytest.fixture
def provider_config():
    """Create a test provider configuration."""
    return ProviderConfig(
        provider_id="test_provider",
        base_url="http://localhost:11434",
        api_key="",
        model="test-model",
        timeout=60,
    )


@pytest.fixture
def native_runtime(provider_config):
    """Create a native agent runtime instance."""
    return NativeAgentRuntime(
        provider=provider_config,
        max_iterations=5,
        temperature=0.3,
    )


@pytest.fixture
def execution_config(tmp_path):
    """Create a test execution configuration."""
    return ExecutionConfig(
        workdir=tmp_path,
        prompt="Test prompt",
        provider="test_provider",
        model="test-model",
        tools=[],
        timeout_seconds=60,
    )


class TestNativeAgentRuntimeIdentity:
    """Test runtime identity methods."""
    
    def test_runtime_id(self, native_runtime):
        assert native_runtime.runtime_id() == "native"
    
    def test_display_name(self, native_runtime):
        assert "Native" in native_runtime.display_name()
        assert "TaskLoom" in native_runtime.display_name()
    
    def test_supported_providers(self, native_runtime):
        providers = native_runtime.supported_providers()
        assert "ollama" in providers
        assert "avalai" in providers
        assert "openai" in providers
        assert "openai_compatible" in providers


class TestNativeAgentRuntimeValidation:
    """Test configuration validation."""
    
    def test_validate_valid_config(self, native_runtime, execution_config):
        valid, error = native_runtime.validate_config(execution_config)
        assert valid is True
        assert error == ""
    
    def test_validate_invalid_workdir(self, native_runtime):
        config = ExecutionConfig(
            workdir=Path("/nonexistent/directory"),
            prompt="Test",
            provider="test_provider",
            model="test-model",
            tools=[],
        )
        valid, error = native_runtime.validate_config(config)
        assert valid is False
        assert "does not exist" in error.lower()
    
    def test_validate_unsupported_provider(self, native_runtime, execution_config):
        execution_config.provider = "unsupported_provider"
        valid, error = native_runtime.validate_config(execution_config)
        assert valid is False
        assert "does not support" in error.lower()


class TestNativeAgentRuntimeTools:
    """Test tool definitions and execution."""
    
    def test_tools_are_defined(self, native_runtime):
        tools = native_runtime.tools
        assert len(tools) > 0
        assert all(tool["type"] == "function" for tool in tools)
    
    def test_tool_names(self, native_runtime):
        tool_names = [tool["function"]["name"] for tool in native_runtime.tools]
        assert "read_file" in tool_names
        assert "write_file" in tool_names
        assert "list_files" in tool_names
        assert "delete_file" in tool_names
        assert "search_files" in tool_names
        assert "run_command" in tool_names
    
    @pytest.mark.asyncio
    async def test_execute_read_file_tool(self, native_runtime, tmp_path):
        # Create a test file
        test_file = tmp_path / "test.txt"
        test_file.write_text("Hello, world!")
        
        # Execute read_file tool
        result = await native_runtime._execute_tool(
            "read_file",
            {"path": "test.txt"},
            tmp_path,
            []
        )
        
        assert result.get("content") == "Hello, world!"
    
    @pytest.mark.asyncio
    async def test_execute_write_file_tool(self, native_runtime, tmp_path):
        # Execute write_file tool
        result = await native_runtime._execute_tool(
            "write_file",
            {"path": "new_file.txt", "content": "New content"},
            tmp_path,
            []
        )
        
        assert result.get("success") is True
        assert (tmp_path / "new_file.txt").read_text() == "New content"
    
    @pytest.mark.asyncio
    async def test_execute_list_files_tool(self, native_runtime, tmp_path):
        # Create some test files
        (tmp_path / "file1.txt").write_text("content1")
        (tmp_path / "file2.txt").write_text("content2")
        
        # Execute list_files tool
        result = await native_runtime._execute_tool(
            "list_files",
            {"path": "."},
            tmp_path,
            []
        )
        
        files = result.get("files", [])
        assert len(files) >= 2
        assert any("file1.txt" in f for f in files)
        assert any("file2.txt" in f for f in files)
    
    @pytest.mark.asyncio
    async def test_execute_delete_file_tool(self, native_runtime, tmp_path):
        # Create a test file
        test_file = tmp_path / "to_delete.txt"
        test_file.write_text("content")
        
        # Execute delete_file tool
        result = await native_runtime._execute_tool(
            "delete_file",
            {"path": "to_delete.txt"},
            tmp_path,
            []
        )
        
        assert result.get("success") is True
        assert not test_file.exists()
    
    @pytest.mark.asyncio
    async def test_execute_search_files_tool(self, native_runtime, tmp_path):
        # Create test files with content
        (tmp_path / "file1.txt").write_text("hello world")
        (tmp_path / "file2.txt").write_text("hello universe")
        (tmp_path / "file3.txt").write_text("goodbye world")
        
        # Execute search_files tool
        result = await native_runtime._execute_tool(
            "search_files",
            {"pattern": "hello", "path": "."},
            tmp_path,
            []
        )
        
        results = result.get("results", [])
        assert len(results) == 2
    
    def test_safe_command_filtering(self, native_runtime):
        # Safe commands
        assert native_runtime._is_safe_command("npm install")
        assert native_runtime._is_safe_command("python test.py")
        assert native_runtime._is_safe_command("git status")
        
        # Unsafe commands
        assert not native_runtime._is_safe_command("rm -rf /")
        assert not native_runtime._is_safe_command("sudo delete")
        assert not native_runtime._is_safe_command("format c:")
    
    @pytest.mark.asyncio
    async def test_path_traversal_protection_write(self, native_runtime, tmp_path):
        # Try to write outside workdir
        result = await native_runtime._execute_tool(
            "write_file",
            {"path": "../outside.txt", "content": "bad"},
            tmp_path,
            []
        )
        
        assert "error" in result
        assert "traversal" in result["error"].lower()
    
    @pytest.mark.asyncio
    async def test_path_traversal_protection_delete(self, native_runtime, tmp_path):
        # Try to delete outside workdir
        result = await native_runtime._execute_tool(
            "delete_file",
            {"path": "../outside.txt"},
            tmp_path,
            []
        )
        
        assert "error" in result
        assert "traversal" in result["error"].lower()
    
    @pytest.mark.asyncio
    async def test_extra_read_dirs(self, native_runtime, tmp_path):
        # Create extra directory with file
        extra_dir = tmp_path.parent / "extra"
        extra_dir.mkdir(exist_ok=True)
        (extra_dir / "extra_file.txt").write_text("extra content")
        
        # Read from extra directory
        result = await native_runtime._execute_tool(
            "read_file",
            {"path": str(extra_dir / "extra_file.txt")},
            tmp_path,
            [extra_dir]
        )
        
        assert result.get("content") == "extra content"


class TestNativeAgentRuntimeExecution:
    """Test execution flow."""
    
    @pytest.mark.asyncio
    async def test_execute_with_mocked_api(self, native_runtime, execution_config):
        # Mock the model API call
        mock_response = {
            "message": {
                "role": "assistant",
                "content": '```json\n{"status": "completed", "summary": "Test complete"}\n```',
                "tool_calls": []
            }
        }
        
        with patch.object(native_runtime, '_call_model', new=AsyncMock(return_value=mock_response)):
            result = await native_runtime.execute(execution_config)
        
        assert result.success is True
        assert result.exit_code == 0
        assert "Test complete" in result.output or "completed" in result.output
    
    @pytest.mark.asyncio
    async def test_execute_with_tool_calling(self, native_runtime, execution_config, tmp_path):
        # Mock responses: first with tool call, then with final answer
        responses = [
            {
                "message": {
                    "role": "assistant",
                    "content": "I will create a file",
                    "tool_calls": [
                        {
                            "id": "call_1",
                            "function": {
                                "name": "write_file",
                                "arguments": {"path": "test.txt", "content": "Hello!"}
                            }
                        }
                    ]
                }
            },
            {
                "message": {
                    "role": "assistant",
                    "content": '```json\n{"status": "completed", "summary": "File created"}\n```',
                    "tool_calls": []
                }
            }
        ]
        
        call_count = 0
        async def mock_call_model(*args, **kwargs):
            nonlocal call_count
            response = responses[min(call_count, len(responses) - 1)]
            call_count += 1
            return response
        
        with patch.object(native_runtime, '_call_model', new=mock_call_model):
            result = await native_runtime.execute(execution_config)
        
        assert result.success is True
        assert (tmp_path / "test.txt").exists()
        assert (tmp_path / "test.txt").read_text() == "Hello!"
    
    @pytest.mark.asyncio
    async def test_execute_max_iterations_limit(self, native_runtime, execution_config):
        # Mock response that keeps calling tools
        mock_response = {
            "message": {
                "role": "assistant",
                "content": "Calling tool",
                "tool_calls": [
                    {
                        "id": "call_1",
                        "function": {
                            "name": "read_file",
                            "arguments": {"path": "nonexistent.txt"}
                        }
                    }
                ]
            }
        }
        
        with patch.object(native_runtime, '_call_model', new=AsyncMock(return_value=mock_response)):
            result = await native_runtime.execute(execution_config)
        
        # Should fail after max iterations
        assert result.success is False
        assert "maximum iterations" in result.error_message.lower() or "iterations" in result.error_message.lower()
    
    @pytest.mark.asyncio
    async def test_execute_timeout(self, native_runtime, execution_config):
        # Set very short timeout
        execution_config.timeout_seconds = 0.001
        
        # Mock slow API call
        async def slow_call(*args, **kwargs):
            import asyncio
            await asyncio.sleep(1)
            return {"message": {"content": "done", "tool_calls": []}}
        
        with patch.object(native_runtime, '_call_model', new=slow_call):
            result = await native_runtime.execute(execution_config)
        
        assert result.success is False
        assert result.exit_code == 124  # Timeout exit code


class TestNativeAgentRuntimeAvailability:
    """Test availability checking."""
    
    @pytest.mark.asyncio
    async def test_get_info_available(self, native_runtime):
        # Mock successful connection test
        with patch.object(native_runtime, '_test_connection', new=AsyncMock()):
            info = await native_runtime.get_info()
        
        assert info.runtime_id == "native"
        assert info.status == RuntimeStatus.available
        assert info.error_message == ""
    
    @pytest.mark.asyncio
    async def test_get_info_unavailable(self, native_runtime):
        # Mock failed connection test
        with patch.object(native_runtime, '_test_connection', new=AsyncMock(side_effect=RuntimeError("Connection failed"))):
            info = await native_runtime.get_info()
        
        assert info.runtime_id == "native"
        assert info.status == RuntimeStatus.error
        assert "Connection failed" in info.error_message
    
    @pytest.mark.asyncio
    async def test_is_available_success(self, native_runtime):
        with patch.object(native_runtime, '_test_connection', new=AsyncMock()):
            available = await native_runtime.is_available()
        
        assert available is True
    
    @pytest.mark.asyncio
    async def test_is_available_failure(self, native_runtime):
        with patch.object(native_runtime, '_test_connection', new=AsyncMock(side_effect=Exception())):
            available = await native_runtime.is_available()
        
        assert available is False


class TestNativeAgentRuntimeCapabilities:
    """Test capability reporting."""
    
    def test_supports_streaming(self, native_runtime):
        assert native_runtime.supports_streaming() is True
    
    def test_supports_session_continuation(self, native_runtime):
        assert native_runtime.supports_session_continuation() is True
    
    def test_supports_tool_calling(self, native_runtime):
        assert native_runtime.supports_tool_calling() is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
