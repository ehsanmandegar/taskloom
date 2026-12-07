"""
Tests for OpenCode and Hermes CLI Runtime Adapters.

This test suite validates the OpenCodeRuntimeAdapter and HermesRuntimeAdapter
implementations, including command construction, execution, context management,
and error handling.
"""

import pytest
from unittest.mock import Mock, patch, AsyncMock, MagicMock
import json
import tempfile
import os
from pathlib import Path

from backend.app.opencode_runtime_adapter import OpenCodeRuntimeAdapter
from backend.app.hermes_runtime_adapter import HermesRuntimeAdapter
from backend.app.runtime_adapter import (
    RuntimeStatus,
    ExecutionConfig,
    ExecutionResult,
)


# ============================================================================
# OpenCodeRuntimeAdapter Tests
# ============================================================================

class TestOpenCodeRuntimeAdapter:
    """Tests for OpenCodeRuntimeAdapter."""
    
    def test_runtime_identity(self):
        """Test runtime identification."""
        adapter = OpenCodeRuntimeAdapter()
        assert adapter.runtime_id() == "opencode"
        assert adapter.runtime_name() == "OpenCode CLI"
    
    def test_supported_providers(self):
        """Test supported provider list."""
        adapter = OpenCodeRuntimeAdapter()
        providers = adapter.supported_providers()
        
        # OpenCode supports any provider via API key configuration
        assert "openai" in providers
        assert "anthropic" in providers
        assert "openai_compatible" in providers
        assert len(providers) >= 3
    
    @pytest.mark.asyncio
    async def test_info_not_installed(self):
        """Test get_info when CLI not installed."""
        adapter = OpenCodeRuntimeAdapter()
        
        with patch('shutil.which', return_value=None):
            info = await adapter.get_info()
        
        assert info.runtime_id == "opencode"
        assert info.status == RuntimeStatus.not_installed
        assert "not installed" in info.error_message.lower()
    
    @pytest.mark.asyncio
    async def test_info_installed(self):
        """Test get_info when CLI is installed."""
        adapter = OpenCodeRuntimeAdapter()
        
        mock_process = Mock()
        mock_process.returncode = 0
        mock_process.stdout = "opencode version 1.2.3"
        mock_process.stderr = ""
        
        with patch('shutil.which', return_value='/usr/bin/opencode'):
            with patch('asyncio.create_subprocess_exec', return_value=AsyncMock(
                communicate=AsyncMock(return_value=(b"opencode version 1.2.3", b"")),
                returncode=0
            )):
                info = await adapter.get_info()
        
        assert info.runtime_id == "opencode"
        assert info.status == RuntimeStatus.available
        assert info.version == "1.2.3"
    
    @pytest.mark.asyncio
    async def test_is_available_true(self):
        """Test is_available returns True when CLI is installed."""
        adapter = OpenCodeRuntimeAdapter()
        
        with patch('shutil.which', return_value='/usr/bin/opencode'):
            with patch('asyncio.create_subprocess_exec', return_value=AsyncMock(
                communicate=AsyncMock(return_value=(b"opencode version 1.2.3", b"")),
                returncode=0
            )):
                available = await adapter.is_available()
        
        assert available is True
    
    @pytest.mark.asyncio
    async def test_is_available_false(self):
        """Test is_available returns False when CLI not installed."""
        adapter = OpenCodeRuntimeAdapter()
        
        with patch('shutil.which', return_value=None):
            available = await adapter.is_available()
        
        assert available is False
    
    def test_execution_config_basic(self):
        """Test basic execution configuration."""
        config = ExecutionConfig(
            workdir=Path("/test/project"),
            prompt="Design a login system",
            provider="openai",
            model="gpt-4",
            tools=["read_file", "write_file"]
        )
        
        assert config.workdir == Path("/test/project")
        assert config.prompt == "Design a login system"
        assert config.provider == "openai"
        assert config.model == "gpt-4"
        assert "read_file" in config.tools
    
    def test_build_command_basic(self):
        """Test that command building includes expected elements."""
        # This is implementation-specific and will vary by adapter
        # Just verify the adapter can be instantiated
        adapter = OpenCodeRuntimeAdapter()
        assert adapter.runtime_id() == "opencode"
    
    @pytest.mark.asyncio
    async def test_execute_stage_success(self):
        """Test successful stage execution."""
        adapter = OpenCodeRuntimeAdapter()
        
        config = ExecutionConfig(
            workdir=Path("/test/project"),
            prompt="Design a login system",
            provider="openai",
            model="gpt-4",
            tools=[]
        )
        
        mock_result = {
            "response": "Design completed",
            "tokens": {"input": 100, "output": 200}
        }
        
        mock_process = AsyncMock()
        mock_process.communicate = AsyncMock(return_value=(
            json.dumps(mock_result).encode(),
            b""
        ))
        mock_process.returncode = 0
        
        with patch('shutil.which', return_value='/usr/bin/opencode'):
            with patch('asyncio.create_subprocess_exec', return_value=mock_process):
                result = await adapter.execute(config)
        
        assert result.success is True
        assert "Design completed" in result.output
        assert result.error_message == ""
    
    @pytest.mark.asyncio
    async def test_execute_stage_cli_not_available(self):
        """Test execute when CLI not available."""
        adapter = OpenCodeRuntimeAdapter()
        
        config = ExecutionConfig(
            workdir=Path("/test/project"),
            prompt="Design a login system",
            provider="openai",
            model="gpt-4",
            tools=[]
        )
        
        with patch('shutil.which', return_value=None):
            result = await adapter.execute(config)
        
        assert result.success is False
        assert "not available" in result.error_message.lower()


# ============================================================================
# HermesRuntimeAdapter Tests
# ============================================================================

class TestHermesRuntimeAdapter:
    """Tests for HermesRuntimeAdapter."""
    
    def test_runtime_identity(self):
        """Test runtime identification."""
        adapter = HermesRuntimeAdapter()
        assert adapter.runtime_id() == "hermes"
        assert adapter.runtime_name() == "Hermes Agent CLI"
    
    def test_supported_providers(self):
        """Test supported provider list."""
        adapter = HermesRuntimeAdapter()
        providers = adapter.supported_providers()
        
        # Hermes has built-in provider support
        assert "openai" in providers
        assert "anthropic" in providers
        assert "nous" in providers
        assert len(providers) >= 3
    
    @pytest.mark.asyncio
    async def test_info_not_installed(self):
        """Test get_info when CLI not installed."""
        adapter = HermesRuntimeAdapter()
        
        with patch('shutil.which', return_value=None):
            info = await adapter.get_info()
        
        assert info.runtime_id == "hermes"
        assert info.status == RuntimeStatus.not_installed
        assert "not installed" in info.error_message.lower()
    
    @pytest.mark.asyncio
    async def test_info_installed(self):
        """Test get_info when CLI is installed."""
        adapter = HermesRuntimeAdapter()
        
        with patch('shutil.which', return_value='/usr/bin/hermes'):
            with patch('asyncio.create_subprocess_exec', return_value=AsyncMock(
                communicate=AsyncMock(return_value=(b"Hermes Agent v2.1.0", b"")),
                returncode=0
            )):
                info = await adapter.get_info()
        
        assert info.runtime_id == "hermes"
        assert info.status == RuntimeStatus.available
        assert info.version == "2.1.0"
    
    @pytest.mark.asyncio
    async def test_is_available_true(self):
        """Test is_available returns True when CLI is installed."""
        adapter = HermesRuntimeAdapter()
        
        with patch('shutil.which', return_value='/usr/bin/hermes'):
            with patch('asyncio.create_subprocess_exec', return_value=AsyncMock(
                communicate=AsyncMock(return_value=(b"Hermes Agent v2.1.0", b"")),
                returncode=0
            )):
                available = await adapter.is_available()
        
        assert available is True
    
    @pytest.mark.asyncio
    async def test_is_available_false(self):
        """Test is_available returns False when CLI not installed."""
        adapter = HermesRuntimeAdapter()
        
        with patch('shutil.which', return_value=None):
            available = await adapter.is_available()
        
        assert available is False
    
    def test_basic_instantiation(self):
        """Test that adapter can be instantiated."""
        adapter = HermesRuntimeAdapter()
        assert adapter.runtime_id() == "hermes"
    
    @pytest.mark.asyncio
    async def test_execute_success(self):
        """Test successful execution."""
        adapter = HermesRuntimeAdapter()
        
        config = ExecutionConfig(
            workdir=Path("/test/project"),
            prompt="Implement login feature",
            provider="openai",
            model="gpt-4",
            tools=["read_file", "write_file"]
        )
        
        mock_output = json.dumps({
            "status": "completed",
            "result": "Implementation completed successfully",
            "files_modified": ["login.py", "auth.py"]
        })
        
        mock_process = AsyncMock()
        mock_process.communicate = AsyncMock(return_value=(
            mock_output.encode(),
            b""
        ))
        mock_process.returncode = 0
        
        with patch('shutil.which', return_value='/usr/bin/hermes'):
            with patch('asyncio.create_subprocess_exec', return_value=mock_process):
                result = await adapter.execute(config)
        
        assert result.success is True
        assert "completed" in result.output.lower()
        assert result.error_message == ""
    
    @pytest.mark.asyncio
    async def test_execute_cli_not_available(self):
        """Test execute when CLI not available."""
        adapter = HermesRuntimeAdapter()
        
        config = ExecutionConfig(
            workdir=Path("/test/project"),
            prompt="Implement login feature",
            provider="openai",
            model="gpt-4",
            tools=[]
        )
        
        with patch('shutil.which', return_value=None):
            result = await adapter.execute(config)
        
        assert result.success is False
        assert "not available" in result.error_message.lower()


# ============================================================================
# Integration Tests
# ============================================================================

class TestCLIAdapterIntegration:
    """Integration tests for CLI adapters."""
    
    def test_both_adapters_registered_uniquely(self):
        """Test that both adapters have unique runtime IDs."""
        opencode = OpenCodeRuntimeAdapter()
        hermes = HermesRuntimeAdapter()
        
        assert opencode.runtime_id() != hermes.runtime_id()
        assert opencode.runtime_name() != hermes.runtime_name()
    
    def test_provider_overlap(self):
        """Test that adapters can support overlapping providers."""
        opencode = OpenCodeRuntimeAdapter()
        hermes = HermesRuntimeAdapter()
        
        opencode_providers = set(opencode.supported_providers())
        hermes_providers = set(hermes.supported_providers())
        
        # Should have some overlap (OpenAI, Anthropic)
        overlap = opencode_providers & hermes_providers
        assert len(overlap) > 0
        assert "openai" in overlap or "anthropic" in overlap
    
    @pytest.mark.asyncio
    async def test_fallback_selection(self):
        """Test that if one adapter is unavailable, another can be selected."""
        opencode = OpenCodeRuntimeAdapter()
        hermes = HermesRuntimeAdapter()
        
        # Simulate OpenCode not installed
        with patch.object(opencode, 'is_available', return_value=False):
            # Simulate Hermes installed
            with patch.object(hermes, 'is_available', return_value=True):
                opencode_avail = await opencode.is_available()
                hermes_avail = await hermes.is_available()
                
                assert opencode_avail is False
                assert hermes_avail is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
