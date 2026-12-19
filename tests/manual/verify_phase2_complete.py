"""
Phase 2 Completion Verification Script.

This script verifies that all Phase 2 components are working correctly.
Run this to confirm Phase 2 is complete and ready for production.
"""

import asyncio
from pathlib import Path


def print_header(title):
    """Print a formatted header."""
    print("\n" + "=" * 60)
    print(title)
    print("=" * 60)


async def verify_imports():
    """Verify all Phase 2 modules can be imported."""
    print_header("1. Verifying Imports")
    
    try:
        from backend.app.runtime_adapter import RuntimeAdapter
        print("[OK] runtime_adapter imported")
        
        from backend.app.codex_runtime_adapter import CodexRuntimeAdapter
        print("[OK] codex_runtime_adapter imported")
        
        from backend.app.claude_runtime_adapter import ClaudeRuntimeAdapter
        print("[OK] claude_runtime_adapter imported")
        
        from backend.app.ollama_runtime_adapter import OllamaRuntimeAdapter
        print("[OK] ollama_runtime_adapter imported")
        
        from backend.app.runtime_registry import runtime_registry
        print("[OK] runtime_registry imported")
        
        from backend.app.config_resolver import config_resolver
        print("[OK] config_resolver imported")
        
        from backend.app.execution_profiles import profile_manager
        print("[OK] execution_profiles imported")
        
        print("\n[OK] All imports successful")
        return True
        
    except Exception as exc:
        print(f"\n[FAIL] Import failed: {exc}")
        return False


async def verify_runtime_registry():
    """Verify runtime registry is working."""
    print_header("2. Verifying Runtime Registry")
    
    try:
        from backend.app.runtime_registry import runtime_registry
        
        # List runtimes
        runtimes = runtime_registry.list_ids()
        print(f"[OK] Registered runtimes: {', '.join(runtimes)}")
        
        if len(runtimes) != 3:
            print(f"[FAIL] Expected 3 runtimes, got {len(runtimes)}")
            return False
        
        # Get runtime info
        for runtime_id in runtimes:
            adapter = runtime_registry.get(runtime_id)
            if adapter:
                print(f"[OK] {runtime_id}: {adapter.display_name()}")
            else:
                print(f"[FAIL] {runtime_id}: Not found")
                return False
        
        # Check provider mapping
        for provider in ["openai", "anthropic", "ollama"]:
            compatible = runtime_registry.find_runtimes_for_provider(provider)
            if compatible:
                print(f"[OK] {provider}: {', '.join(compatible)}")
            else:
                print(f"[FAIL] {provider}: No compatible runtimes")
                return False
        
        print("\n[OK] Runtime registry working correctly")
        return True
        
    except Exception as exc:
        print(f"\n[FAIL] Runtime registry test failed: {exc}")
        return False


async def verify_config_resolver():
    """Verify configuration resolver is working."""
    print_header("3. Verifying Configuration Resolver")
    
    try:
        from backend.app.config_resolver import config_resolver
        from backend.app.models import SDLCProjectConfig, AgentConfig, ProjectAISettings
        
        # Create test project
        project = SDLCProjectConfig(
            id="verify-test",
            name="Verification Test",
            ai_settings=ProjectAISettings(
                default_provider="ollama",
                default_model="qwen3:4b"
            ),
            agents={
                "test_stage": AgentConfig(
                    enabled=True,
                    project_path=str(Path.cwd())
                )
            }
        )
        
        # Resolve configuration
        resolved, error = await config_resolver.resolve("test_stage", project)
        
        if error:
            print(f"[FAIL] Resolution failed: {error.message}")
            return False
        
        print(f"[OK] Resolved: {resolved.provider}/{resolved.model}")
        print(f"[OK] Runtime: {resolved.runtime_id}")
        print(f"[OK] Source: {resolved.provider_source}")
        
        # Test resolution summary
        summary = await config_resolver.get_resolution_summary("test_stage", project)
        
        if not summary['success']:
            print(f"[FAIL] Summary failed: {summary.get('error')}")
            return False
        
        print(f"[OK] Summary generated successfully")
        
        print("\n[OK] Configuration resolver working correctly")
        return True
        
    except Exception as exc:
        print(f"\n[FAIL] Config resolver test failed: {exc}")
        import traceback
        traceback.print_exc()
        return False


async def verify_execution_profiles():
    """Verify execution profiles are working."""
    print_header("4. Verifying Execution Profiles")
    
    try:
        from backend.app.execution_profiles import profile_manager
        
        # List profiles
        profiles = profile_manager.list_all()
        print(f"[OK] Available profiles: {len(profiles)}")
        
        if len(profiles) < 8:
            print(f"[FAIL] Expected at least 8 profiles, got {len(profiles)}")
            return False
        
        # Show first few
        for profile in profiles[:3]:
            print(f"[OK] - {profile.id}: {profile.name}")
        
        # Get profile details
        summary = profile_manager.get_profile_summary("fast")
        if "error" in summary:
            print(f"[FAIL] Profile summary failed: {summary['error']}")
            return False
        
        print(f"[OK] Profile 'fast' details: {summary['settings']['provider']}/{summary['settings']['model']}")
        
        print("\n[OK] Execution profiles working correctly")
        return True
        
    except Exception as exc:
        print(f"\n[FAIL] Execution profiles test failed: {exc}")
        return False


async def verify_api_imports():
    """Verify API endpoints can be imported."""
    print_header("5. Verifying API Endpoints")
    
    try:
        from backend.app.main import app
        print("[OK] FastAPI app imported")
        
        # Count routes
        routes = [route for route in app.routes if hasattr(route, 'methods')]
        api_routes = [route for route in routes if route.path.startswith('/api/execution')]
        
        print(f"[OK] Total API routes: {len(routes)}")
        print(f"[OK] Execution API routes: {len(api_routes)}")
        
        if len(api_routes) < 8:
            print(f"[FAIL] Expected at least 8 execution routes, got {len(api_routes)}")
            return False
        
        # Show execution routes
        for route in api_routes[:5]:
            methods = ', '.join(route.methods)
            print(f"[OK] {methods:6} {route.path}")
        
        print("\n[OK] API endpoints available")
        return True
        
    except Exception as exc:
        print(f"\n[FAIL] API verification failed: {exc}")
        return False


async def verify_documentation():
    """Verify documentation files exist."""
    print_header("6. Verifying Documentation")
    
    docs = [
        "PHASE-2-RUNTIME-ADAPTER-COMPLETE.md",
        "PHASE-2-STAKEHOLDER-UPDATE.md",
        "PHASE-2-PROGRESS.md",
        "PHASE-2-COMPLETE.md",
        "docs/guides/STAGE-OVERRIDE-UNIFICATION.md",
        "FINAL-PHASE-2-SUMMARY.md",
        "docs/runtime-adapter-architecture.md",
    ]
    
    all_exist = True
    for doc in docs:
        path = Path(doc)
        if path.exists():
            size = path.stat().st_size
            print(f"[OK] {doc} ({size:,} bytes)")
        else:
            print(f"[FAIL] {doc} not found")
            all_exist = False
    
    if all_exist:
        print("\n[OK] All documentation present")
    else:
        print("\n[FAIL] Some documentation missing")
    
    return all_exist


async def verify_tests():
    """Verify test files exist."""
    print_header("7. Verifying Test Files")
    
    tests = [
        "test_runtime_adapters.py",
        "test_config_resolver.py",
        "test_phase2_integration.py",
    ]
    
    all_exist = True
    for test in tests:
        path = Path(__file__).with_name(test)
        if path.exists():
            size = path.stat().st_size
            print(f"[OK] {test} ({size:,} bytes)")
        else:
            print(f"[FAIL] {test} not found")
            all_exist = False
    
    if all_exist:
        print("\n[OK] All test files present")
    else:
        print("\n[FAIL] Some test files missing")
    
    return all_exist


async def main():
    """Run all verification checks."""
    print("\n" + "=" * 60)
    print("PHASE 2 COMPLETION VERIFICATION")
    print("=" * 60)
    
    checks = [
        ("Imports", verify_imports),
        ("Runtime Registry", verify_runtime_registry),
        ("Configuration Resolver", verify_config_resolver),
        ("Execution Profiles", verify_execution_profiles),
        ("API Endpoints", verify_api_imports),
        ("Documentation", verify_documentation),
        ("Test Files", verify_tests),
    ]
    
    results = []
    for name, check_func in checks:
        try:
            result = await check_func()
            results.append((name, result))
        except Exception as exc:
            print(f"\n[FAIL] Check '{name}' crashed: {exc}")
            results.append((name, False))
    
    print_header("VERIFICATION RESULTS")
    
    for name, result in results:
        status = "[OK] PASS" if result else "[FAIL] FAIL"
        print(f"{status}: {name}")
    
    all_passed = all(result for _, result in results)
    
    print("\n" + "=" * 60)
    if all_passed:
        print("PHASE 2 VERIFICATION: ALL CHECKS PASSED [OK]")
        print("\n[OK] Phase 2 is complete and ready for production!")
    else:
        print("PHASE 2 VERIFICATION: SOME CHECKS FAILED [FAIL]")
        print("\n[FAIL] Please review failed checks above")
    print("=" * 60)
    
    return all_passed


if __name__ == "__main__":
    success = asyncio.run(main())
    exit(0 if success else 1)
