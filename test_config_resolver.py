"""
Test Configuration Resolver.

Tests the configuration resolution logic and hierarchy.
"""

import asyncio
from pathlib import Path
from backend.app.config_resolver import ConfigurationResolver
from backend.app.models import (
    SDLCProjectConfig, AgentConfig, ProjectAISettings,
    StageProviderConfig, RepositoryConfig, StageRunner
)


async def test_basic_resolution():
    """Test basic configuration resolution with project defaults."""
    print("=" * 60)
    print("Test: Basic Resolution")
    print("=" * 60)
    
    # Create minimal project
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b"
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolver = ConfigurationResolver()
    resolved, error = await resolver.resolve("analysis", project)
    
    if error:
        print(f"[FAIL] Error: {error.message}")
        return False
    
    print(f"\n[PASS] Resolved configuration:")
    print(f"  Provider: {resolved.provider} (from {resolved.provider_source})")
    print(f"  Model: {resolved.model} (from {resolved.model_source})")
    print(f"  Runtime: {resolved.runtime_id} (from {resolved.runtime_source})")
    print(f"  Overridden: {resolved.is_overridden}")
    
    return True


async def test_task_override():
    """Test task-level overrides (highest priority)."""
    print("\n" + "=" * 60)
    print("Test: Task Override")
    print("=" * 60)
    
    # Create project with defaults
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b"
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolver = ConfigurationResolver()
    
    # Resolve with task override
    resolved, error = await resolver.resolve(
        "analysis",
        project,
        task_provider="ollama",
        task_model="llama3:8b"
    )
    
    if error:
        print(f"[FAIL] Error: {error.message}")
        return False
    
    print(f"\n[OK] Resolved configuration:")
    print(f"  Provider: {resolved.provider} (from {resolved.provider_source})")
    print(f"  Model: {resolved.model} (from {resolved.model_source})")
    print(f"  Expected: ollama/llama3:8b from task")
    print(f"  Overridden: {resolved.is_overridden}")
    
    success = (
        resolved.provider == "ollama" and
        resolved.model == "llama3:8b" and
        resolved.provider_source == "task" and
        resolved.is_overridden
    )
    
    if success:
        print("\n[OK] Task override working correctly")
    else:
        print("\n[FAIL] Task override failed")
    
    return success


async def test_agent_override():
    """Test agent-level overrides."""
    print("\n" + "=" * 60)
    print("Test: Agent Override")
    print("=" * 60)
    
    # Create project with agent override
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b"
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd()),
                provider_override="ollama",
                model_override="mistral:7b"
            )
        }
    )
    
    resolver = ConfigurationResolver()
    resolved, error = await resolver.resolve("analysis", project)
    
    if error:
        print(f"[FAIL] Error: {error.message}")
        return False
    
    print(f"\n[OK] Resolved configuration:")
    print(f"  Provider: {resolved.provider} (from {resolved.provider_source})")
    print(f"  Model: {resolved.model} (from {resolved.model_source})")
    print(f"  Expected: ollama/mistral:7b from agent")
    print(f"  Overridden: {resolved.is_overridden}")
    
    success = (
        resolved.provider == "ollama" and
        resolved.model == "mistral:7b" and
        resolved.provider_source == "agent" and
        resolved.is_overridden
    )
    
    if success:
        print("\n[OK] Agent override working correctly")
    else:
        print("\n[FAIL] Agent override failed")
    
    return success


async def test_stage_override():
    """Test stage-level overrides."""
    print("\n" + "=" * 60)
    print("Test: Stage Override")
    print("=" * 60)
    
    # Create project with stage override
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b",
            stage_providers={
                "analysis": StageProviderConfig(
                    provider="ollama",
                    model="gemma:7b",
                    inherit_from_project=False
                )
            }
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolver = ConfigurationResolver()
    resolved, error = await resolver.resolve("analysis", project)
    
    if error:
        print(f"[FAIL] Error: {error.message}")
        return False
    
    print(f"\n[OK] Resolved configuration:")
    print(f"  Provider: {resolved.provider} (from {resolved.provider_source})")
    print(f"  Model: {resolved.model} (from {resolved.model_source})")
    print(f"  Expected: ollama/gemma:7b from stage")
    print(f"  Overridden: {resolved.is_overridden}")
    
    success = (
        resolved.provider == "ollama" and
        resolved.model == "gemma:7b" and
        resolved.provider_source == "stage" and
        resolved.is_overridden
    )
    
    if success:
        print("\n[OK] Stage override working correctly")
    else:
        print("\n[FAIL] Stage override failed")
    
    return success


async def test_hierarchy():
    """Test full configuration hierarchy."""
    print("\n" + "=" * 60)
    print("Test: Configuration Hierarchy")
    print("=" * 60)
    
    # Create project with all levels
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b",  # Project default
            stage_providers={
                "backend": StageProviderConfig(
                    provider="ollama",
                    model="stage_model",  # Stage override
                    inherit_from_project=False
                )
            }
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd()),
                provider_override="ollama",
                model_override="agent_model"  # Agent override
            ),
            "backend": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolver = ConfigurationResolver()
    
    # Test 1: Analysis should use agent override
    print("\n1. Analysis (agent override):")
    resolved, error = await resolver.resolve("analysis", project)
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    print(f"   Provider: {resolved.provider}, Model: {resolved.model}")
    print(f"   Source: {resolved.provider_source}")
    success1 = resolved.model == "agent_model" and resolved.provider_source == "agent"
    
    # Test 2: Analysis with task override should use task
    print("\n2. Analysis (task override > agent override):")
    resolved, error = await resolver.resolve("analysis", project, task_model="task_model")
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    print(f"   Provider: {resolved.provider}, Model: {resolved.model}")
    print(f"   Source: {resolved.model_source}")
    success2 = resolved.model == "task_model" and resolved.model_source == "task"
    
    # Test 3: Backend should use stage override
    print("\n3. Backend (stage override):")
    resolved, error = await resolver.resolve("backend", project)
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    print(f"   Provider: {resolved.provider}, Model: {resolved.model}")
    print(f"   Source: {resolved.provider_source}")
    success3 = resolved.model == "stage_model" and resolved.provider_source == "stage"
    
    success = success1 and success2 and success3
    
    if success:
        print("\n[OK] Hierarchy working correctly")
    else:
        print("\n[FAIL] Hierarchy failed")
    
    return success


async def test_error_handling():
    """Test error handling for invalid configuration."""
    print("\n" + "=" * 60)
    print("Test: Error Handling")
    print("=" * 60)
    
    # Test 1: Stage not found
    print("\n1. Stage not found:")
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        agents={}
    )
    
    resolver = ConfigurationResolver()
    resolved, error = await resolver.resolve("nonexistent", project)
    
    if error:
        print(f"   [OK] Error caught: {error.message}")
        success1 = error.error_type == "config_invalid"
    else:
        print(f"   [FAIL] Should have failed")
        success1 = False
    
    # Test 2: Disabled stage
    print("\n2. Disabled stage:")
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        agents={
            "analysis": AgentConfig(
                enabled=False,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolved, error = await resolver.resolve("analysis", project)
    
    if error:
        print(f"   [OK] Error caught: {error.message}")
        success2 = error.error_type == "config_invalid"
    else:
        print(f"   [FAIL] Should have failed")
        success2 = False
    
    # Test 3: No working directory
    print("\n3. No working directory:")
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=""  # Empty path
            )
        }
    )
    
    resolved, error = await resolver.resolve("analysis", project)
    
    if error:
        print(f"   [OK] Error caught: {error.message}")
        success3 = error.error_type == "config_invalid"
    else:
        print(f"   [FAIL] Should have failed")
        success3 = False
    
    success = success1 and success2 and success3
    
    if success:
        print("\n[OK] Error handling working correctly")
    else:
        print("\n[FAIL] Error handling failed")
    
    return success


async def test_resolution_summary():
    """Test resolution summary generation."""
    print("\n" + "=" * 60)
    print("Test: Resolution Summary")
    print("=" * 60)
    
    project = SDLCProjectConfig(
        id="test-project",
        name="Test Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3.5:0.8b"
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolver = ConfigurationResolver()
    summary = await resolver.get_resolution_summary("analysis", project)
    
    print(f"\n[OK] Summary generated:")
    print(f"  Success: {summary['success']}")
    print(f"  Configuration: {summary.get('configuration', {})}")
    print(f"  Sources: {summary.get('sources', {})}")
    
    return summary['success']


async def main():
    """Run all tests."""
    print("\n" + "=" * 60)
    print("CONFIGURATION RESOLVER TEST SUITE")
    print("=" * 60)
    
    tests = [
        ("Basic Resolution", test_basic_resolution),
        ("Task Override", test_task_override),
        ("Agent Override", test_agent_override),
        ("Stage Override", test_stage_override),
        ("Configuration Hierarchy", test_hierarchy),
        ("Error Handling", test_error_handling),
        ("Resolution Summary", test_resolution_summary),
    ]
    
    results = []
    for name, test_func in tests:
        try:
            result = await test_func()
            results.append((name, result))
        except Exception as exc:
            print(f"\n[FAIL] Test '{name}' crashed: {exc}")
            import traceback
            traceback.print_exc()
            results.append((name, False))
    
    print("\n" + "=" * 60)
    print("TEST RESULTS")
    print("=" * 60)
    
    for name, result in results:
        status = "[OK] PASS" if result else "[FAIL] FAIL"
        print(f"{status}: {name}")
    
    all_passed = all(result for _, result in results)
    
    if all_passed:
        print("\n" + "=" * 60)
        print("ALL TESTS PASSED [OK]")
        print("=" * 60)
    else:
        print("\n" + "=" * 60)
        print("SOME TESTS FAILED [FAIL]")
        print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())

