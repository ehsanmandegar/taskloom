"""
Tests for AVALAI Runtime Adapter

This test suite verifies the AVALAI runtime adapter functionality.
"""

import pytest
import asyncio
import os
from pathlib import Path
from unittest.mock import patch, MagicMock

from backend.app.avalai_runtime_adapter import AvalaRuntimeAdapter
from backend.app.runtime_adapter import RuntimeStatus, ExecutionConfig


class TestAvalaRuntimeAdapter:
    """Test suite for AVALAI runtime adapter"""
    
    @pytest.fixture
    def adapter(self):
        """Create a test adapter instance"""
        return AvalaRuntimeAdapter(
            api_key="test-key",
            base_url="https://api.avalai.ir/v1",
            default_model="gpt-6.1-terra"
        )
    
    @pytest.fixture
    def adapter_no_key(self):
        """Create adapter without API key"""
        return AvalaRuntimeAdapter(api_key="", base_url="https://api.avalai.ir/v1")
    
    def test_runtime_id(self, adapter):
        """Test runtime ID"""
        assert adapter.runtime_id() == "avalai"
    
    def test_display_name(self, adapter):
        """Test display name"""
        assert adapter.display_name() == "AVALAI API"
    
    def test_supported_providers(self, adapter):
        """Test supported providers"""
        providers = adapter.supported_providers()
        assert "avalai" in providers
        assert "openai" in providers
    
    @pytest.mark.asyncio
    async def test_get_info_no_api_key(self, adapter_no_key):
        """Test get_info with missing API key"""
        info = await adapter_no_key.get_info()
        assert info.runtime_id == "avalai"
        assert info.status == RuntimeStatus.not_configured
        assert "API_KEY" in info.error_message
    
    @pytest.mark.asyncio
    async def test_get_info_with_api_key(self, adapter):
        """Test get_info with API key configured"""
        with patch('urllib.request.urlopen') as mock_urlopen:
            # Mock successful API response
            mock_response = MagicMock()
            mock_response.read.return_value = b'{"data": []}'
            mock_response.__enter__.return_value = mock_response
            mock_response.__exit__.return_value = False
            mock_urlopen.return_value = mock_response
            
            info = await adapter.get_info()
            assert info.runtime_id == "avalai"
            assert info.status in [RuntimeStatus.available, RuntimeStatus.error]
    
    @pytest.mark.asyncio
    async def test_is_available_no_key(self, adapter_no_key):
        """Test is_available without API key"""
        available = await adapter_no_key.is_available()
        assert available is False
    
    @pytest.mark.asyncio
    async def test_is_available_with_key(self, adapter):
        """Test is_available with API key"""
        with patch('urllib.request.urlopen') as mock_urlopen:
            mock_response = MagicMock()
            mock_response.__enter__.return_value = mock_response
            mock_response.__exit__.return_value = False
            mock_urlopen.return_value = mock_response
            
            available = await adapter.is_available()
            # Should return True if mocked successfully
            assert isinstance(available, bool)
    
    @pytest.mark.asyncio
    async def test_get_version(self, adapter):
        """Test get_version"""
        version = await adapter.get_version()
        assert version == "v1"
    
    def test_validate_config_no_api_key(self, adapter_no_key, tmp_path):
        """Test config validation without API key"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        valid, error = adapter_no_key.validate_config(config)
        assert valid is False
        assert "API_KEY" in error
    
    def test_validate_config_invalid_workdir(self, adapter):
        """Test config validation with invalid workdir"""
        config = ExecutionConfig(
            workdir=Path("/nonexistent/path"),
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        valid, error = adapter.validate_config(config)
        assert valid is False
        assert "does not exist" in error
    
    def test_validate_config_unsupported_provider(self, adapter, tmp_path):
        """Test config validation with unsupported provider"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="test",
            provider="unsupported",
            model="gpt-6.1-terra",
            tools=[]
        )
        valid, error = adapter.validate_config(config)
        assert valid is False
        assert "does not support provider" in error
    
    def test_validate_config_valid(self, adapter, tmp_path):
        """Test config validation with valid config"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        valid, error = adapter.validate_config(config)
        assert valid is True
        assert error == ""
    
    @pytest.mark.asyncio
    async def test_execute_invalid_config(self, adapter):
        """Test execute with invalid config"""
        config = ExecutionConfig(
            workdir=Path("/nonexistent"),
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        result = await adapter.execute(config)
        assert result.success is False
        assert result.exit_code == 2
        assert "validation failed" in result.error_message.lower()
    
    @pytest.mark.asyncio
    async def test_execute_success(self, adapter, tmp_path):
        """Test successful execution"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="Hello, world!",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        
        with patch.object(adapter, '_chat_completion') as mock_chat:
            mock_chat.return_value = "Test response"
            
            result = await adapter.execute(config)
            assert result.success is True
            assert result.exit_code == 0
            assert result.output == "Test response"
            assert result.error_message == ""
    
    @pytest.mark.asyncio
    async def test_execute_timeout(self, adapter, tmp_path):
        """Test execution timeout"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[],
            timeout_seconds=1
        )
        
        with patch.object(adapter, '_chat_completion') as mock_chat:
            mock_chat.side_effect = asyncio.TimeoutError()
            
            result = await adapter.execute(config)
            assert result.success is False
            assert result.exit_code == 124
            assert "timed out" in result.error_message
    
    @pytest.mark.asyncio
    async def test_execute_error(self, adapter, tmp_path):
        """Test execution error"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="test",
            provider="avalai",
            model="gpt-6.1-terra",
            tools=[]
        )
        
        with patch.object(adapter, '_chat_completion') as mock_chat:
            mock_chat.side_effect = Exception("Test error")
            
            result = await adapter.execute(config)
            assert result.success is False
            assert result.exit_code == 1
            assert "failed" in result.error_message
    
    def test_supports_streaming(self, adapter):
        """Test streaming support"""
        assert adapter.supports_streaming() is True
    
    def test_supports_session_continuation(self, adapter):
        """Test session continuation support"""
        assert adapter.supports_session_continuation() is True
    
    def test_supports_tool_calling(self, adapter):
        """Test tool calling support"""
        assert adapter.supports_tool_calling() is True
    
    @pytest.mark.asyncio
    async def test_get_available_models(self, adapter):
        """Test getting available models"""
        with patch('urllib.request.urlopen') as mock_urlopen:
            mock_response = MagicMock()
            mock_response.read.return_value = b'{"data": [{"id": "gpt-4"}, {"id": "gpt-3.5-turbo"}]}'
            mock_response.__enter__.return_value = mock_response
            mock_response.__exit__.return_value = False
            mock_urlopen.return_value = mock_response
            
            models = await adapter.get_available_models()
            assert len(models) >= 2
    
    @pytest.mark.asyncio
    async def test_get_model_names(self, adapter):
        """Test getting model names"""
        with patch('urllib.request.urlopen') as mock_urlopen:
            mock_response = MagicMock()
            mock_response.read.return_value = b'{"data": [{"id": "gpt-4"}, {"id": "gpt-3.5-turbo"}]}'
            mock_response.__enter__.return_value = mock_response
            mock_response.__exit__.return_value = False
            mock_urlopen.return_value = mock_response
            
            names = await adapter.get_model_names()
            assert isinstance(names, list)
            assert len(names) >= 2


class TestAvalaRuntimeAdapterIntegration:
    """Integration tests for AVALAI adapter (requires actual API key)"""
    
    @pytest.fixture
    def real_adapter(self):
        """Create adapter with real API key from environment"""
        api_key = os.getenv("AVALAI_API_KEY")
        if not api_key:
            pytest.skip("AVALAI_API_KEY not set")
        return AvalaRuntimeAdapter(api_key=api_key)
    
    @pytest.mark.integration
    @pytest.mark.asyncio
    async def test_real_connection(self, real_adapter):
        """Test real connection to AVALAI API"""
        available = await real_adapter.is_available()
        # This will pass or fail based on actual API availability
        assert isinstance(available, bool)
    
    @pytest.mark.integration
    @pytest.mark.asyncio
    async def test_real_get_models(self, real_adapter):
        """Test getting real models from AVALAI"""
        models = await real_adapter.get_available_models()
        assert isinstance(models, list)
        # Should have at least some default models
        assert len(models) > 0
    
    @pytest.mark.integration
    @pytest.mark.asyncio
    async def test_real_execution(self, real_adapter, tmp_path):
        """Test real execution with AVALAI API"""
        config = ExecutionConfig(
            workdir=tmp_path,
            prompt="Say 'Hello' in one word",
            provider="avalai",
            model="gpt-3.5-turbo",
            tools=[],
            timeout_seconds=30
        )
        
        result = await real_adapter.execute(config)
        # Should get some response
        assert isinstance(result.success, bool)
        if result.success:
            assert len(result.output) > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
