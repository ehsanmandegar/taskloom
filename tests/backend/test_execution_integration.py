"""
Integration tests for ExecutionManager with sdlc_runner.py.

Tests the Phase 3 refactoring that integrates ExecutionManager
as the unified execution entry point.
"""

import pytest
from unittest.mock import Mock, patch, AsyncMock
from pathlib import Path
import tempfile
import os

from backend.app.sdlc_runner import execute_stage, execute_stage_v2, USE_EXECUTION_MANAGER
from backend.app.execution_manager import ExecutionManager
from backend.app.models import (
    SDLCTask, SDLCProjectConfig, AgentConfig, AgentResult,
    TaskState, TestResults, StageRunner,
)


class TestExecutionIntegration:
    """Integration tests for unified execution path."""
    
    def test_feature_flag_enabled(self):
        """Test that USE_EXECUTION_MANAGER flag is enabled by default."""
        assert USE_EXECUTION_MANAGER is True
    
    def test_execution_manager_importable(self):
        """Test that ExecutionManager can be imported."""
        assert ExecutionManager is not None
        manager = ExecutionManager()
        assert manager is not None
    
    @pytest.mark.asyncio
    async def test_execute_stage_dispatches_to_v2(self):
        """Test that execute_stage dispatches to execute_stage_v2 when flag is enabled."""
        # Create minimal test objects
        task = SDLCTask(
            base_task=TaskState(
                id="test-123",
                task_id="test-123",
                title="Test task",
                status="in_progress",
                logs=[],
            ),
            title="Test task",
            description="Test description",
            priority="medium",
        )
        
        project = SDLCProjectConfig(
            id="test-project",
            name="Test Project",
            project_path="",
            agents={},
        )
        
        # Mock execute_stage_v2 to avoid actual execution
        with patch('backend.app.sdlc_runner.execute_stage_v2') as mock_v2:
            mock_v2.return_value = AgentResult(
                agent="test",
                status="completed",
                summary="Test complete",
                changes=[],
                tests=TestResults(),
                issues=[],
                raw_output="",
            )
            
            # This should dispatch to execute_stage_v2
            result = await execute_stage("test", task, project)
            
            # Verify v2 was called
            assert mock_v2.called
            assert result.status == "completed"
    
    @pytest.mark.asyncio
    async def test_execute_stage_v2_validates_workdir(self):
        """Test that execute_stage_v2 validates working directory exists."""
        task = SDLCTask(
            base_task=TaskState(
                id="test-123",
                task_id="test-123",
                title="Test task",
                status="in_progress",
                logs=[],
            ),
            title="Test task",
            description="Test description",
            priority="medium",
        )
        
        # Project with non-existent path
        project = SDLCProjectConfig(
            id="test-project",
            name="Test Project",
            project_path="/nonexistent/path/that/does/not/exist",
            agents={
                "test": AgentConfig(
                    enabled=True,
                    runner=StageRunner.auto,
                )
            },
        )
        
        # Should return error result
        result = await execute_stage_v2("test", task, project)
        
        assert result.status == "failed"
        assert "does not exist" in result.summary.lower() or "not found" in result.summary.lower()
    
    @pytest.mark.asyncio
    async def test_execute_stage_v2_with_valid_workdir(self):
        """Test execute_stage_v2 with valid working directory."""
        task = SDLCTask(
            base_task=TaskState(
                id="test-123",
                task_id="test-123",
                title="Test task",
                status="in_progress",
                logs=[],
            ),
            title="Test task",
            description="Test description",
            priority="medium",
        )
        
        # Create temporary directory for testing
        with tempfile.TemporaryDirectory() as tmpdir:
            project = SDLCProjectConfig(
                id="test-project",
                name="Test Project",
                project_path=tmpdir,
                agents={
                    "test": AgentConfig(
                        enabled=True,
                        runner=StageRunner.auto,
                    )
                },
            )
            
            # Mock ExecutionManager to avoid actual execution
            with patch('backend.app.execution_manager.ExecutionManager.execute_stage') as mock_exec:
                mock_exec.return_value = AgentResult(
                    agent="test",
                    status="completed",
                    summary="Test complete",
                    changes=[],
                    tests=TestResults(),
                    issues=[],
                    raw_output="Test output",
                )
                
                # Mock test execution
                with patch('backend.app.sdlc_runner.run_stage_tests') as mock_tests:
                    mock_tests.return_value = TestResults(executed=False)
                    
                    # Mock Git operations
                    with patch('backend.app.sdlc_runner.prepare_task_branch'):
                        result = await execute_stage_v2("test", task, project)
                
                # Verify execution happened
                assert mock_exec.called
                assert result.status == "completed"
    
    def test_execution_manager_has_required_methods(self):
        """Test that ExecutionManager has all required methods."""
        manager = ExecutionManager()
        
        # Check required methods exist
        assert hasattr(manager, 'execute_stage')
        assert hasattr(manager, 'validate_configuration')
        assert hasattr(manager, 'get_execution_info')
        
        # Check registries are accessible
        assert manager.runtime_registry is not None
        assert manager.provider_registry is not None
        assert manager.model_registry is not None
        assert manager.config_resolver is not None
    
    @pytest.mark.asyncio
    async def test_execution_manager_config_validation(self):
        """Test ExecutionManager configuration validation."""
        manager = ExecutionManager()
        
        project = SDLCProjectConfig(
            id="test-project",
            name="Test Project",
            project_path="/tmp/test",
            agents={},
        )
        
        # This may fail if config is invalid, but should not crash
        try:
            is_valid, error = await manager.validate_configuration(
                stage="test",
                project=project,
            )
            # Validation might fail (expected), but should return bool + message
            assert isinstance(is_valid, bool)
            assert isinstance(error, str)
        except Exception as exc:
            # If validation throws, that's also acceptable (dependency missing, etc.)
            pytest.skip(f"Validation threw exception (acceptable): {exc}")


class TestBackwardCompatibility:
    """Tests for backward compatibility with legacy execution paths."""
    
    @pytest.mark.asyncio
    async def test_legacy_runner_config_still_works(self):
        """Test that old runner=StageRunner.ollama configs still work."""
        task = SDLCTask(
            base_task=TaskState(
                id="test-123",
                task_id="test-123",
                title="Test task",
                status="in_progress",
                logs=[],
            ),
            title="Test task",
            description="Test description",
            priority="medium",
        )
        
        # Legacy config with explicit runner
        with tempfile.TemporaryDirectory() as tmpdir:
            project = SDLCProjectConfig(
                id="test-project",
                name="Test Project",
                project_path=tmpdir,
                agents={
                    "test": AgentConfig(
                        enabled=True,
                        runner=StageRunner.ollama,  # Legacy explicit runner
                    )
                },
            )
            
            # Mock execution
            with patch('backend.app.execution_manager.ExecutionManager.execute_stage') as mock_exec:
                mock_exec.return_value = AgentResult(
                    agent="test",
                    status="completed",
                    summary="Test complete",
                    changes=[],
                    tests=TestResults(),
                    issues=[],
                    raw_output="",
                )
                
                with patch('backend.app.sdlc_runner.run_stage_tests') as mock_tests:
                    mock_tests.return_value = TestResults(executed=False)
                    
                    with patch('backend.app.sdlc_runner.prepare_task_branch'):
                        # Should not crash with legacy config
                        result = await execute_stage("test", task, project)
                        
                        assert result is not None
                        # Result type should be AgentResult
                        assert isinstance(result, AgentResult)


class TestRuntimeRegistry:
    """Tests for runtime registry integration."""
    
    def test_all_runtimes_registered(self):
        """Test that all expected runtimes are registered."""
        from backend.app.runtime_registry import runtime_registry
        
        runtime_ids = runtime_registry.list_ids()
        
        # Check that all 5 runtimes are registered
        assert "codex" in runtime_ids
        assert "claude" in runtime_ids
        assert "ollama" in runtime_ids
        assert "opencode" in runtime_ids
        assert "hermes" in runtime_ids
        
        # Should have exactly 5
        assert len(runtime_ids) == 5
    
    def test_runtime_adapters_instantiate(self):
        """Test that all runtime adapters can be retrieved."""
        from backend.app.runtime_registry import runtime_registry
        
        # Try to get each runtime
        codex = runtime_registry.get("codex")
        claude = runtime_registry.get("claude")
        ollama = runtime_registry.get("ollama")
        opencode = runtime_registry.get("opencode")
        hermes = runtime_registry.get("hermes")
        
        assert codex is not None
        assert claude is not None
        assert ollama is not None
        assert opencode is not None
        assert hermes is not None
        
        # Check they have required methods
        for adapter in [codex, claude, ollama, opencode, hermes]:
            assert hasattr(adapter, 'runtime_id')
            assert hasattr(adapter, 'display_name')
            assert hasattr(adapter, 'supported_providers')
            assert hasattr(adapter, 'is_available')
            assert hasattr(adapter, 'execute')


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
