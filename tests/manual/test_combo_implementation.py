#!/usr/bin/env python3
"""
Test script for Execution Combo implementation.
Verifies backend functionality without needing a running server.
"""

import asyncio
import sys
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))


async def test_combo_discovery():
    """Test that combo discovery works."""
    print("=" * 60)
    print("Testing Execution Combo Discovery")
    print("=" * 60)
    
    from app.execution_combos import list_execution_combos
    
    try:
        result = await list_execution_combos()
        combos = result["combos"]
        
        print(f"\n✅ Successfully discovered {len(combos)} combos\n")
        
        # Count by availability
        available = [c for c in combos if c["available"]]
        unavailable = [c for c in combos if not c["available"]]
        
        print(f"📊 Statistics:")
        print(f"   Total:       {len(combos)}")
        print(f"   Available:   {len(available)}")
        print(f"   Unavailable: {len(unavailable)}")
        
        # Count by runtime
        runtimes = {}
        for combo in combos:
            runtime = combo["runtime"]
            runtimes[runtime] = runtimes.get(runtime, 0) + 1
        
        print(f"\n🔧 By Runtime:")
        for runtime, count in sorted(runtimes.items()):
            icon = {
                "codex": "🤖",
                "claude": "🎭",
                "opencode": "🔧",
                "hermes": "🏛️",
                "native": "⚙️"
            }.get(runtime, "•")
            print(f"   {icon} {runtime}: {count} combos")
        
        # Show sample combos
        print(f"\n📋 Sample Available Combos:")
        for combo in available[:5]:
            print(f"   ✅ {combo['label']}")
            print(f"      ID: {combo['id']}")
            print(f"      Source: {combo['source']}")
        
        if unavailable:
            print(f"\n❌ Sample Unavailable Combos:")
            for combo in unavailable[:3]:
                print(f"   ⚠️  {combo['label']}")
                print(f"      Requires: {combo.get('requires', 'Unknown')}")
        
        return True
        
    except Exception as exc:
        print(f"\n❌ Error discovering combos: {exc}")
        import traceback
        traceback.print_exc()
        return False


async def test_combo_structure():
    """Test that combo structure is correct."""
    print("\n" + "=" * 60)
    print("Testing Combo Data Structure")
    print("=" * 60)
    
    from app.execution_combos import list_execution_combos
    
    try:
        result = await list_execution_combos()
        combos = result["combos"]
        
        if not combos:
            print("❌ No combos found")
            return False
        
        # Check first combo structure
        combo = combos[0]
        required_fields = [
            "id", "label", "runtime", "runtime_name", 
            "provider", "model", "source", "available"
        ]
        
        print(f"\n🔍 Checking combo structure...")
        all_present = True
        for field in required_fields:
            if field in combo:
                print(f"   ✅ {field}: {repr(combo[field])[:50]}")
            else:
                print(f"   ❌ Missing field: {field}")
                all_present = False
        
        if all_present:
            print(f"\n✅ All required fields present")
        else:
            print(f"\n❌ Some fields missing")
        
        return all_present
        
    except Exception as exc:
        print(f"\n❌ Error checking structure: {exc}")
        return False


def test_frontend_files():
    """Test that frontend files exist."""
    print("\n" + "=" * 60)
    print("Testing Frontend Files")
    print("=" * 60)
    
    frontend_dir = Path(__file__).resolve().parents[2] / "frontend" / "src"
    
    files = [
        "combo_selector.jsx",
        "combo_management.jsx",
        "model_settings.jsx"
    ]
    
    all_exist = True
    for filename in files:
        filepath = frontend_dir / filename
        if filepath.exists():
            size = filepath.stat().st_size
            print(f"   ✅ {filename} ({size:,} bytes)")
        else:
            print(f"   ❌ {filename} not found")
            all_exist = False
    
    # Check if combo_selector is imported in model_settings
    model_settings = frontend_dir / "model_settings.jsx"
    if model_settings.exists():
        content = model_settings.read_text(encoding="utf-8")
        if "combo_selector" in content.lower():
            print(f"   ✅ combo_selector imported in model_settings.jsx")
        else:
            print(f"   ⚠️  combo_selector not imported in model_settings.jsx")
            all_exist = False
    
    return all_exist


def test_backend_routes():
    """Check if backend routes are defined."""
    print("\n" + "=" * 60)
    print("Testing Backend Routes")
    print("=" * 60)
    
    main_py = Path(__file__).resolve().parents[2] / "backend" / "app" / "main.py"
    
    if not main_py.exists():
        print("   ❌ backend/app/main.py not found")
        return False
    
    content = main_py.read_text(encoding="utf-8")
    
    routes = [
        ("/api/execution/combo-models", "GET"),
        ("/api/execution/combos/{combo_id}/apply", "POST"),
    ]
    
    all_found = True
    for route, method in routes:
        # Check for the route pattern (without braces might not match)
        search_pattern = route.replace("{", "").replace("}", "")
        if "combo_id" in route:
            # For dynamic routes, just check the base pattern
            if "/api/execution/combos/" in content and "/apply" in content:
                print(f"   ✅ {method} {route}")
            else:
                print(f"   ❌ {method} {route} not found")
                all_found = False
        elif route in content:
            print(f"   ✅ {method} {route}")
        else:
            print(f"   ❌ {method} {route} not found")
            all_found = False
    
    return all_found


async def main():
    """Run all tests."""
    print("\n" + "=" * 60)
    print("🧪 Execution Combo Implementation Test Suite")
    print("=" * 60)
    
    results = []
    
    # Backend tests
    results.append(("Combo Discovery", await test_combo_discovery()))
    results.append(("Combo Structure", await test_combo_structure()))
    
    # Frontend tests
    results.append(("Frontend Files", test_frontend_files()))
    
    # Route tests
    results.append(("Backend Routes", test_backend_routes()))
    
    # Summary
    print("\n" + "=" * 60)
    print("📊 Test Summary")
    print("=" * 60)
    
    for name, passed in results:
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"   {status}: {name}")
    
    all_passed = all(result[1] for result in results)
    
    print("\n" + "=" * 60)
    if all_passed:
        print("🎉 All tests passed!")
        print("=" * 60)
        print("\nNext steps:")
        print("1. Start backend: cd backend && python -m uvicorn app.main:app --reload")
        print("2. Start frontend: cd frontend && npm run dev")
        print("3. Open http://localhost:5173 in browser")
        print("4. Navigate to Model Settings to test ComboSelector")
        return 0
    else:
        print("⚠️  Some tests failed")
        print("=" * 60)
        return 1


if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)
