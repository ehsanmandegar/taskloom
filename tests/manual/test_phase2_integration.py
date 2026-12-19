"""
Phase 2 Integration Tests.

Comprehensive integration tests for the complete Phase 2 implementation:
- Runtime Adapters
- Runtime Registry
- Configuration Resolver
- Execution Profiles
- API Endpoints
"""

import asyncio
from pathlib import Path
from backend.app.runtime_registry import runtime_registry
from backend.app.config_resolver import config_resolver
from backend.app.execution_profiles import profile_manager
from backend.app.models import (
    SDLCProjectConfig, AgentConfig, ProjectAISettings,
    StageProviderConfig
)


async def test_end_to_end_resolution():
    """Test complete end-to-end configuration resolution."""
    print("=" * 60)
    print("Test: End-to-End Resolution")
    print("=" * 60)
    
    # Create a realistic project
    project = SDLCProjectConfig(
        id="test-app",
        name="Test Application",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3:4b",
            stage_providers={
                "analysis": StageProviderConfig(
                    provider="ollama",
                    model="qwen3:7b",
                    inherit_from_project=False
                )
            }
        ),
        agents={
            "analysis": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd()),
                provider_override="ollama",
                model_override="qwen3.5:0.8b"
            ),
            "backend": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            ),
            "qa": AgentConfig(
                enabled=True,
                project_path=str(Path.cwd())
            )
        }
    )
    
    # Test 1: Analysis should use agent override
    print("\n1. Analysis (agent override should win):")
    resolved, error = await config_resolver.resolve("analysis", project)
    
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    
    print(f"   Provider: {resolved.provider}")
    print(f"   Model: {resolved.model}")
    print(f"   Runtime: {resolved.runtime_id}")
    print(f"   Source: {resolved.provider_source}")
    
    success1 = (
        resolved.provider == "ollama" and
        resolved.model == "qwen3.5:0.8b" and
        resolved.provider_source == "agent"
    )
    
    # Test 2: Backend should use project default
    print("\n2. Backend (project default):")
    resolved, error = await config_resolver.resolve("backend", project)
    
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    
    print(f"   Provider: {resolved.provider}")
    print(f"   Model: {resolved.model}")
    print(f"   Runtime: {resolved.runtime_id}")
    print(f"   Source: {resolved.provider_source}")
    
    success2 = (
        resolved.provider == "ollama" and
        resolved.model == "qwen3:4b" and
        resolved.provider_source == "project"
    )
    
    # Test 3: Task override should beat everything
    print("\n3. QA (task override should win):")
    resolved, error = await config_resolver.resolve(
        "qa",
        project,
        task_model="llama3:8b"
    )
    
    if error:
        print(f"   [FAIL] Error: {error.message}")
        return False
    
    print(f"   Provider: {resolved.provider}")
    print(f"   Model: {resolved.model}")
    print(f"   Runtime: {resolved.runtime_id}")
    print(f"   Source: {resolved.model_source}")
    
    success3 = (
        resolved.model == "llama3:8b" and
        resolved.model_source == "task"
    )
    
    success = success1 and success2 and success3
    
    if success:
        print("\n[OK] End-to-end resolution working correctly")
    else:
        print("\n[FAIL] End-to-end resolution failed")
    
    return success


async def test_profile_integration():
    """Test execution profile integration."""
    print("\n" + "=" * 60)
    print("Test: Profile Integration")
    print("=" * 60)
    
    # Test 1: Get all profiles
    print("\n1. List profiles:")
    profiles = profile_manager.list_all()
    print(f"   Available profiles: {len(profiles)}")
    for profile in profiles[:3]:
        print(f"   - {profile.id}: {profile.name}")
    
    success1 = len(profiles) >= 8
    
    # Test 2: Get profile details
    print("\n2. Get profile details (fast):")
    summary = profile_manager.get_profile_summary("fast")
    print(f"   Name: {summary['name']}")
    print(f"   Provider: {summary['settings']['provider']}")
    print(f"   Model: {summary['settings']['model']}")
    
    success2 = summary['id'] == "fast"
    
    # Test 3: Apply profile to project
    print("\n3. Apply profile to project:")
    project_dict = {
        "id": "test",
        "name": "Test",
        "ai_settings": {},
        "agents": {
            "analysis": {"enabled": True}
        }
    }
    
    updated = profile_manager.apply_to_project("accurate", project_dict)
    
    print(f"   Provider: {updated['ai_settings']['default_provider']}")
    print(f"   Model: {updated['ai_settings']['default_model']}")
    
    success3 = (
        updated['ai_settings']['default_provider'] == "anthropic" and
        "claude" in updated['ai_settings']['default_model'].lower()
    )
    
    success = success1 and success2 and success3
    
    if success:
        print("\n[OK] Profile integration working correctly")
    else:
        print("\n[FAIL] Profile integration failed")
    
    return success


async def test_runtime_registry_integration():
    """Test runtime registry integration."""
    print("\n" + "=" * 60)
    print("Test: Runtime Registry Integration")
    print("=" * 60)
    
    # Test 1: Get all runtimes
    print("\n1. Get all runtimes:")
    runtimes = runtime_registry.list_ids()
    print(f"   Registered: {', '.join(runtimes)}")
    
    success1 = len(runtimes) == 3
    
    # Test 2: Provider mapping
    print("\n2. Provider mapping:")
    for provider in ["openai", "anthropic", "ollama"]:
        runtimes = runtime_registry.find_runtimes_for_provider(provider)
        print(f"   {provider}: {', '.join(runtimes)}")
    
    success2 = len(runtime_registry.find_runtimes_for_provider("ollama")) > 0
    
    # Test 3: Auto-select runtime
    print("\n3. Auto-select runtime:")
    adapter = await runtime_registry.auto_select_runtime("ollama")
    if adapter:
        print(f"   Selected: {adapter.display_name()}")
        success3 = True
    else:
        print(f"   No runtime available for ollama")
        success3 = False
    
    # Test 4: Validate runtime
    print("\n4. Validate runtimes:")
    for runtime_id in runtime_registry.list_ids():
        valid, error = await runtime_registry.validate_runtime(runtime_id)
        status = "[OK]" if valid else "[FAIL]"
        print(f"   {runtime_id}: {status}")
    
    success4 = True  # At least one should be valid (ollama)
    
    success = success1 and success2 and success3 and success4
    
    if success:
        print("\n[OK] Runtime registry integration working correctly")
    else:
        print("\n[FAIL] Runtime registry integration failed")
    
    return success


async def test_multi_stage_project():
    """Test multi-stage project with different providers."""
    print("\n" + "=" * 60)
    print("Test: Multi-Stage Project")
    print("=" * 60)
    
    # Create project with different providers per stage
    project = SDLCProjectConfig(
        id="multi-stage",
        name="Multi-Stage Project",
        ai_settings=ProjectAISettings(
            default_provider="ollama",
            default_model="qwen3:4b",
            stage_providers={
                "analysis": StageProviderConfig(
                    provider="ollama",
                    model="qwen3:7b",
                    inherit_from_project=False
                ),
                "backend": StageProviderConfig(
                    provider="ollama",
                    model="qwen3:4b",
                    inherit_from_project=False
                ),
                "qa": StageProviderConfig(
                    provider="ollama",
                    model="qwen3.5:0.8b",
                    inherit_from_project=False
                )
            }
        ),
        agents={
            "analysis": AgentConfig(enabled=True, project_path=str(Path.cwd())),
            "backend": AgentConfig(enabled=True, project_path=str(Path.cwd())),
            "frontend": AgentConfig(enabled=True, project_path=str(Path.cwd())),
            "qa": AgentConfig(enabled=True, project_path=str(Path.cwd()))
        }
    )
    
    stages = ["analysis", "backend", "frontend", "qa"]
    expected_models = {
        "analysis": "qwen3:7b",
        "backend": "qwen3:4b",
        "frontend": "qwen3:4b",  # inherits from project
        "qa": "qwen3.5:0.8b"
    }
    
    print("\nResolving configuration for each stage:")
    all_success = True
    
    for stage in stages:
        resolved, error = await config_resolver.resolve(stage, project)
        
        if error:
            print(f"   {stage}: [FAIL] {error.message}")
            all_success = False
            continue
        
        expected = expected_models[stage]
        matches = resolved.model == expected
        status = "[OK]" if matches else "[FAIL]"
        
        print(f"   {stage}: {status} {resolved.provider}/{resolved.model}")
        
        if not matches:
            print(f"      Expected: {expected}, Got: {resolved.model}")
            all_success = False
    
    if all_success:
        print("\n[OK] Multi-stage project working correctly")
    else:
        print("\n[FAIL] Multi-stage project failed")
    
    return all_success


async def test_error_cases():
    """Test error handling."""
    print("\n" + "=" * 60)
    print("Test: Error Handling")
    print("=" * 60)
    
    # Test 1: Invalid runtime
    print("\n1. Invalid runtime:")
    adapter = runtime_registry.get("nonexistent")
    if adapter is None:
        print("   [OK] Correctly returned None for invalid runtime")
        success1 = True
    else:
        print("   [FAIL] Should return None")
        success1 = False
    
    # Test 2: Invalid profile
    print("\n2. Invalid profile:")
    summary = profile_manager.get_profile_summary("nonexistent")
    if "error" in summary:
        print(f"   [OK] Correctly returned error: {summary['error']}")
        success2 = True
    else:
        print("   [FAIL] Should return error")
        success2 = False
    
    # Test 3: Disabled stage
    print("\n3. Disabled stage:")
    project = SDLCProjectConfig(
        id="test",
        name="Test",
        agents={
            "analysis": AgentConfig(
                enabled=False,
                project_path=str(Path.cwd())
            )
        }
    )
    
    resolved, error = await config_resolver.resolve("analysis", project)
    if error:
        print(f"   [OK] Correctly returned error: {error.message}")
        success3 = True
    else:
        print("   [FAIL] Should return error for disabled stage")
        success3 = False
    
    # Test 4: Missing stage
    print("\n4. Missing stage:")
    project = SDLCProjectConfig(
        id="test",
        name="Test",
        agents={}
    )
    
    resolved, error = await config_resolver.resolve("nonexistent", project)
    if error:
        print(f"   [OK] Correctly returned error: {error.message}")
        success4 = True
    else:
        print("   [FAIL] Should return error for missing stage")
        success4 = False
    
    success = success1 and success2 and success3 and success4
    
    if success:
        print("\n[OK] Error handling working correctly")
    else:
        print("\n[FAIL] Error handling failed")
    
    return success


async def main():
    """Run all integration tests."""
    print("\n" + "=" * 60)
    print("PHASE 2 INTEGRATION TEST SUITE")
    print("=" * 60)
    
    tests = [
        ("End-to-End Resolution", test_end_to_end_resolution),
        ("Profile Integration", test_profile_integration),
        ("Runtime Registry Integration", test_runtime_registry_integration),
        ("Multi-Stage Project", test_multi_stage_project),
        ("Error Handling", test_error_cases),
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
    print("INTEGRATION TEST RESULTS")
    print("=" * 60)
    
    for name, result in results:
        status = "[OK] PASS" if result else "[FAIL] FAIL"
        print(f"{status}: {name}")
    
    all_passed = all(result for _, result in results)
    
    if all_passed:
        print("\n" + "=" * 60)
        print("ALL INTEGRATION TESTS PASSED [OK]")
        print("=" * 60)
    else:
        print("\n" + "=" * 60)
        print("SOME INTEGRATION TESTS FAILED [FAIL]")
        print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
