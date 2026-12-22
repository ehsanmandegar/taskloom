#!/usr/bin/env python3
"""
Quick test script for AVALAI connection

This script tests the AVALAI runtime adapter to verify:
- API key is configured
- Connection is working
- Models are available
- Basic chat completion works

Usage:
    python test_avalai_connection.py
"""

import asyncio
import os
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.avalai_runtime_adapter import AvalaRuntimeAdapter
from app.runtime_adapter import RuntimeStatus, ExecutionConfig


async def test_avalai_connection():
    """Test AVALAI connection and functionality"""
    
    print("=" * 60)
    print("AVALAI Connection Test")
    print("=" * 60)
    print()
    
    # Check environment variables
    print("1. Checking environment variables...")
    api_key = os.getenv("AVALAI_API_KEY")
    base_url = os.getenv("AVALAI_BASE_URL", "https://api.avalai.ir/v1")
    model = os.getenv("AVALAI_MODEL", "gpt-6.1-terra")
    
    if not api_key:
        print("   ❌ AVALAI_API_KEY not found in environment")
        print("   💡 Set it in .env file or export AVALAI_API_KEY=your-key")
        return False
    
    print(f"   ✅ API Key: {api_key[:10]}... (found)")
    print(f"   ✅ Base URL: {base_url}")
    print(f"   ✅ Default Model: {model}")
    print()
    
    # Create adapter
    print("2. Creating AVALAI adapter...")
    adapter = AvalaRuntimeAdapter(api_key=api_key, base_url=base_url, default_model=model)
    print(f"   ✅ Adapter created: {adapter.runtime_id()}")
    print()
    
    # Check availability
    print("3. Checking AVALAI availability...")
    try:
        available = await adapter.is_available()
        if available:
            print("   ✅ AVALAI API is available")
        else:
            print("   ❌ AVALAI API is not available")
            return False
    except Exception as e:
        print(f"   ❌ Error checking availability: {e}")
        return False
    print()
    
    # Get runtime info
    print("4. Getting runtime information...")
    try:
        info = await adapter.get_info()
        print(f"   Runtime ID: {info.runtime_id}")
        print(f"   Display Name: {info.display_name}")
        print(f"   Status: {info.status.value}")
        print(f"   Version: {info.version}")
        print(f"   Base URL: {info.executable_path}")
        print(f"   Supported Providers: {', '.join(info.supported_providers)}")
        
        if info.status != RuntimeStatus.available:
            print(f"   ⚠️  Warning: Status is {info.status.value}")
            if info.error_message:
                print(f"   Error: {info.error_message}")
        else:
            print("   ✅ Runtime is fully available")
    except Exception as e:
        print(f"   ❌ Error getting runtime info: {e}")
        return False
    print()
    
    # Get available models
    print("5. Fetching available models...")
    try:
        models = await adapter.get_available_models()
        print(f"   ✅ Found {len(models)} models:")
        for model_data in models[:5]:  # Show first 5
            model_id = model_data.get("id", "unknown")
            print(f"      - {model_id}")
        if len(models) > 5:
            print(f"      ... and {len(models) - 5} more")
    except Exception as e:
        print(f"   ⚠️  Could not fetch models: {e}")
        print("   (This might be normal if the API doesn't support model listing)")
    print()
    
    # Test simple chat completion
    print("6. Testing chat completion...")
    try:
        config = ExecutionConfig(
            workdir=Path.cwd(),
            prompt="Say 'Hello from AVALAI!' in one sentence",
            provider="avalai",
            model=model,
            tools=[],
            timeout_seconds=30
        )
        
        print(f"   Sending prompt: {config.prompt}")
        print(f"   Using model: {config.model}")
        print("   Waiting for response...")
        
        result = await adapter.execute(config)
        
        if result.success:
            print(f"   ✅ Success! Response received:")
            print(f"   📝 {result.output[:200]}")
            if len(result.output) > 200:
                print("      ...")
            print(f"   ⏱️  Duration: {result.duration_seconds:.2f}s")
        else:
            print(f"   ❌ Execution failed")
            print(f"   Error: {result.error_message}")
            return False
    except Exception as e:
        print(f"   ❌ Error during execution: {e}")
        return False
    print()
    
    # Summary
    print("=" * 60)
    print("✅ All tests passed! AVALAI is working correctly.")
    print("=" * 60)
    print()
    print("Next steps:")
    print("1. Use AVALAI in your project configuration")
    print("2. See example-multi-model-config.json for examples")
    print("3. Read AVALAI-GUIDE-FA.md for detailed guide")
    print()
    
    return True


async def main():
    """Main entry point"""
    try:
        success = await test_avalai_connection()
        sys.exit(0 if success else 1)
    except KeyboardInterrupt:
        print("\n\n⚠️  Test interrupted by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n❌ Unexpected error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
