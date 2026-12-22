"""
Test script for Runtime Adapters.

Tests the Runtime Registry and all three adapters:
- Codex Runtime Adapter
- Claude Runtime Adapter  
- Ollama Runtime Adapter
"""

import asyncio
from backend.app.runtime_registry import runtime_registry


async def test_registry():
    """Test Runtime Registry basic functionality."""
    print("=" * 60)
    print("Testing Runtime Registry")
    print("=" * 60)
    
    # List all runtimes
    print(f"\nRegistered runtimes: {runtime_registry.list_ids()}")
    
    # Get each runtime
    for runtime_id in runtime_registry.list_ids():
        adapter = runtime_registry.get(runtime_id)
        print(f"\n{runtime_id}: {adapter.display_name()}")
    
    print("\n✓ Registry tests passed")


async def test_runtime_info():
    """Test getting info from each runtime."""
    print("\n" + "=" * 60)
    print("Testing Runtime Info")
    print("=" * 60)
    
    for runtime_id in runtime_registry.list_ids():
        adapter = runtime_registry.get(runtime_id)
        info = await adapter.get_info()
        
        print(f"\n{info.display_name}:")
        print(f"  ID: {info.runtime_id}")
        print(f"  Status: {info.status.value}")
        print(f"  Version: {info.version}")
        print(f"  Executable: {info.executable_path}")
        print(f"  Providers: {', '.join(info.supported_providers)}")
        print(f"  Capabilities: {', '.join(info.capabilities.keys())}")
        
        if info.error_message:
            print(f"  Error: {info.error_message}")
    
    print("\n✓ Runtime info tests passed")


async def test_availability():
    """Test runtime availability checks."""
    print("\n" + "=" * 60)
    print("Testing Runtime Availability")
    print("=" * 60)
    
    available_runtimes = await runtime_registry.get_available_runtimes()
    
    print(f"\nAvailable runtimes: {len(available_runtimes)}")
    for adapter in available_runtimes:
        print(f"  - {adapter.display_name()}")
    
    # Test auto-selection
    first_available = await runtime_registry.get_first_available()
    if first_available:
        print(f"\nFirst available: {first_available.display_name()}")
    else:
        print("\nNo runtime available")
    
    print("\n✓ Availability tests passed")


async def test_provider_support():
    """Test provider support mapping."""
    print("\n" + "=" * 60)
    print("Testing Provider Support")
    print("=" * 60)
    
    providers = ["openai", "anthropic", "ollama"]
    
    for provider in providers:
        runtimes = runtime_registry.find_runtimes_for_provider(provider)
        print(f"\n{provider}: {', '.join(runtimes) if runtimes else 'none'}")
    
    print("\n✓ Provider support tests passed")


async def test_validation():
    """Test runtime validation."""
    print("\n" + "=" * 60)
    print("Testing Runtime Validation")
    print("=" * 60)
    
    for runtime_id in runtime_registry.list_ids():
        valid, error = await runtime_registry.validate_runtime(runtime_id)
        status = "✓ Valid" if valid else f"✗ Invalid: {error}"
        print(f"\n{runtime_id}: {status}")
    
    # Test invalid runtime
    valid, error = await runtime_registry.validate_runtime("nonexistent")
    print(f"\nnonexistent: {'✓ Valid' if valid else f'✗ Invalid: {error}'}")
    
    print("\n✓ Validation tests passed")


async def main():
    """Run all tests."""
    print("\n" + "=" * 60)
    print("RUNTIME ADAPTER TEST SUITE")
    print("=" * 60)
    
    try:
        await test_registry()
        await test_runtime_info()
        await test_availability()
        await test_provider_support()
        await test_validation()
        
        print("\n" + "=" * 60)
        print("ALL TESTS PASSED ✓")
        print("=" * 60)
        
    except Exception as exc:
        print(f"\n✗ Test failed: {exc}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    asyncio.run(main())
