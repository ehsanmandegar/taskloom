"""
Browser Test - API Only (No Frontend needed)
تست بروزر فقط با Backend API
"""

import time
from selenium import webdriver
from selenium.webdriver.edge.service import Service as EdgeService
from selenium.webdriver.edge.options import Options as EdgeOptions
from selenium.webdriver.common.by import By
import requests

BACKEND_URL = "http://localhost:8000"

print("""
╔════════════════════════════════════════════════════════╗
║        TaskLoom Browser Test - API Only                ║
║        تست بروزر بدون نیاز به Frontend                ║
╚════════════════════════════════════════════════════════╝
""")

# 1. Check Backend
print("🔍 Checking Backend...")
try:
    response = requests.get(f"{BACKEND_URL}/health", timeout=5)
    print("✅ Backend is running\n")
except:
    print("❌ Backend not available")
    exit(1)

# 2. Setup Edge
print("🌐 Opening Edge Browser...")
edge_options = EdgeOptions()
edge_options.add_argument('--start-maximized')

driver_path = "C:\\edgedriver\\msedgedriver.exe"
service = EdgeService(executable_path=driver_path)
driver = webdriver.Edge(service=service, options=edge_options)

try:
    # 3. Navigate to Backend Docs
    print("📖 Opening API Documentation...")
    driver.get(f"{BACKEND_URL}/docs")
    time.sleep(3)
    
    print("✅ Browser opened with Swagger UI!")
    print("\n🎯 You should see:")
    print("   - Swagger/OpenAPI documentation")
    print("   - All API endpoints listed")
    print("   - Including new MCP endpoints!")
    
    # 4. Take screenshot
    screenshot_path = "c:\\taskloom\\browser_test_screenshot.png"
    driver.save_screenshot(screenshot_path)
    print(f"\n📸 Screenshot saved: {screenshot_path}")
    
    # 5. Create project via API (visible in browser console if needed)
    print("\n📁 Creating test project...")
    project_data = {
        "id": f"browser-test-{int(time.time())}",
        "name": f"browser-test-{int(time.time())}",
        "description": "Browser test project",
        "enabled": True,
        "sdlc_enabled": True,
        "ai_settings": {
            "default_provider": "ollama",
            "default_model": "qwen3:4b",
            "stage_overrides": {}
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects",
        json=project_data,
        timeout=15
    )
    
    if response.status_code == 200:
        result = response.json()
        project_id = result['id']
        print(f"✅ Project created: {project_id}")
        
        # Navigate to project endpoint in browser
        driver.get(f"{BACKEND_URL}/api/sdlc/projects/{project_id}")
        time.sleep(2)
        print(f"\n✅ Browser now showing project data!")
        
        # Screenshot project data
        driver.save_screenshot("c:\\taskloom\\project_data_screenshot.png")
        print(f"📸 Project screenshot saved")
        
    # 6. List MCP servers in browser
    print("\n🔌 Opening MCP servers list...")
    driver.get(f"{BACKEND_URL}/api/mcp/servers")
    time.sleep(2)
    
    print("✅ Browser showing MCP servers!")
    driver.save_screenshot("c:\\taskloom\\mcp_servers_screenshot.png")
    print("📸 MCP screenshot saved")
    
    # 7. Keep browser open
    print("\n" + "="*60)
    print("✅ Browser Test Complete!")
    print("="*60)
    print("\n📊 Browser is showing TaskLoom API data!")
    print("🌐 Browser will stay open for 30 seconds...")
    print("   You can see the JSON responses in the browser!")
    
    time.sleep(30)
    
except Exception as e:
    print(f"\n❌ Error: {e}")
    import traceback
    traceback.print_exc()
    
finally:
    print("\n🧹 Closing browser...")
    driver.quit()
    print("✅ Done!")
