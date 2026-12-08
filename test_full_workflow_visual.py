"""
Complete Workflow Visual Test with Browser
تست کامل visual با مشاهده‌ی همه مراحل
"""

import time
import requests
from selenium import webdriver
from selenium.webdriver.edge.service import Service as EdgeService
from selenium.webdriver.edge.options import Options as EdgeOptions
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from datetime import datetime
import json

BACKEND_URL = "http://localhost:8000"

class Colors:
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'

def print_step(emoji, text, color=Colors.CYAN):
    """Print colored step"""
    print(f"\n{color}{Colors.BOLD}{emoji} {text}{Colors.ENDC}")
    
def print_success(text):
    print(f"{Colors.GREEN}✅ {text}{Colors.ENDC}")
    
def print_info(text):
    print(f"{Colors.BLUE}ℹ️  {text}{Colors.ENDC}")

print(f"""
{Colors.HEADER}{Colors.BOLD}╔══════════════════════════════════════════════════════════════════╗
║                                                                  ║
║          TaskLoom Complete Workflow Visual Test                  ║
║          تست کامل workflow با مشاهده‌ی بروزر                    ║
║                                                                  ║
╚══════════════════════════════════════════════════════════════════╝{Colors.ENDC}

{Colors.CYAN}این تست به شما نشان می‌دهد:{Colors.ENDC}
  1️⃣  ساخت پروژه جدید
  2️⃣  ساخت task SDLC
  3️⃣  اجرای خودکار workflow
  4️⃣  مشاهده‌ی تغییرات در هر مرحله
  5️⃣  نتیجه نهایی

{Colors.YELLOW}Browser باز می‌ماند تا همه چیز را ببینید!{Colors.ENDC}
""")

# Setup browser
print_step("🌐", "Opening Edge Browser...")
edge_options = EdgeOptions()
edge_options.add_argument('--start-maximized')

driver_path = "C:\\edgedriver\\msedgedriver.exe"
service = EdgeService(executable_path=driver_path)
driver = webdriver.Edge(service=service, options=edge_options)

try:
    # Step 1: Show API Documentation
    print_step("📚", "Step 1: Opening API Documentation")
    driver.get(f"{BACKEND_URL}/docs")
    time.sleep(3)
    driver.save_screenshot("c:\\taskloom\\screenshots\\01_swagger_ui.png")
    print_success("Swagger UI loaded")
    print_info("Browser showing all available endpoints")
    
    # Step 2: Get Ollama models
    print_step("📋", "Step 2: Getting available Ollama models")
    response = requests.get(f"{BACKEND_URL}/api/ollama/models", timeout=10)
    
    if response.status_code == 200:
        models = response.json()
        print_success(f"Found {len(models)} models")
        for model in models[:3]:
            name = model.get('name', 'unknown')
            size = model.get('size', 0) / (1024**3)
            print(f"      • {name} ({size:.1f} GB)")
        
        model_name = models[0]['name'] if models else "qwen3:4b"
    else:
        model_name = "qwen3:4b"
        print_info("Using default model: qwen3:4b")
    
    # Show models in browser
    driver.get(f"{BACKEND_URL}/api/ollama/models")
    time.sleep(2)
    driver.save_screenshot("c:\\taskloom\\screenshots\\02_ollama_models.png")
    print_success("Models displayed in browser")
    
    # Step 3: Create Project
    print_step("📁", "Step 3: Creating new SDLC project")
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    project_id = f"visual-test-{timestamp}"
    
    project_data = {
        "id": project_id,
        "name": f"Visual Test Project {timestamp}",
        "description": "Complete workflow visual test with browser",
        "enabled": True,
        "sdlc_enabled": True,
        "ai_settings": {
            "default_provider": "ollama",
            "default_model": model_name,
            "stage_overrides": {}
        }
    }
    
    print_info(f"Project ID: {project_id}")
    print_info(f"Model: {model_name}")
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects",
        json=project_data,
        timeout=15
    )
    
    if response.status_code == 200:
        result = response.json()
        print_success(f"Project created: {project_id}")
        
        # Show project in browser
        driver.get(f"{BACKEND_URL}/api/sdlc/projects/{project_id}")
        time.sleep(2)
        driver.save_screenshot("c:\\taskloom\\screenshots\\03_project_created.png")
        print_success("Project data shown in browser")
    else:
        print(f"{Colors.RED}❌ Failed to create project: {response.status_code}{Colors.ENDC}")
        exit(1)
    
    # Step 4: Create SDLC Task
    print_step("✏️", "Step 4: Creating SDLC task")
    
    task_data = {
        "title": "Build User Authentication API",
        "description": "Create a REST API for user authentication with JWT, including register, login, and logout endpoints",
        "project_id": project_id,
    }
    
    print_info(f"Title: {task_data['title']}")
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/tasks",
        json=task_data,
        timeout=15
    )
    
    if response.status_code in [200, 201, 202]:
        result = response.json()
        task_id = result.get('base_task', {}).get('id')
        task_number = result.get('base_task', {}).get('task_id', 'unknown')
        print_success(f"Task created: {task_number} (ID: {task_id})")
        
        # Show task in browser
        driver.get(f"{BACKEND_URL}/api/sdlc/tasks")
        time.sleep(2)
        driver.save_screenshot("c:\\taskloom\\screenshots\\04_task_created.png")
        print_success("Task list shown in browser")
        
    else:
        print(f"{Colors.RED}❌ Failed to create task: {response.status_code}{Colors.ENDC}")
        exit(1)
    
    # Step 5: Monitor execution
    print_step("🔄", "Step 5: Monitoring task execution")
    print_info("Watching workflow stages in real-time...")
    print(f"{Colors.YELLOW}This may take 2-5 minutes depending on the model{Colors.ENDC}")
    
    max_checks = 60
    check_interval = 5
    stages_seen = set()
    
    for check in range(max_checks):
        time.sleep(check_interval)
        
        # Get all tasks
        response = requests.get(f"{BACKEND_URL}/api/sdlc/tasks", timeout=10)
        
        if response.status_code == 200:
            all_tasks = response.json()
            
            # Find our task
            our_task = None
            for task in all_tasks:
                if task.get('base_task', {}).get('id') == task_id:
                    our_task = task
                    break
            
            if our_task:
                status = our_task.get('sdlc_status', 'unknown')
                current_stage = our_task.get('current_stage', 'unknown')
                agent_results = our_task.get('agent_results', {})
                
                print(f"\n{Colors.CYAN}📊 Check #{check+1}:{Colors.ENDC}")
                print(f"   Status: {status}")
                print(f"   Current Stage: {current_stage}")
                
                # Show stages
                for stage_name in ['analysis', 'backend', 'n8n', 'frontend', 'qa']:
                    if stage_name in agent_results:
                        result = agent_results[stage_name]
                        stage_status = result.get('status', 'unknown') if isinstance(result, dict) else ('completed' if result else 'unknown')
                        
                        emoji = '✅' if stage_status == 'completed' else '🔄' if stage_status == 'running' else '⏸️'
                        print(f"   {emoji} {stage_name}: {stage_status}")
                        
                        # New stage completed
                        if stage_status == 'completed' and stage_name not in stages_seen:
                            stages_seen.add(stage_name)
                            print(f"{Colors.GREEN}   🎉 Stage {stage_name} completed!{Colors.ENDC}")
                            
                            # Take screenshot
                            driver.get(f"{BACKEND_URL}/api/sdlc/tasks")
                            time.sleep(1)
                            screenshot_name = f"05_{stage_name}_completed.png"
                            driver.save_screenshot(f"c:\\taskloom\\screenshots\\{screenshot_name}")
                            print_info(f"Screenshot saved: {screenshot_name}")
                
                # Check if done
                if status == 'done':
                    print_step("🎊", "Task completed successfully!")
                    
                    # Final screenshot
                    driver.get(f"{BACKEND_URL}/api/sdlc/tasks")
                    time.sleep(2)
                    driver.save_screenshot("c:\\taskloom\\screenshots\\06_final_result.png")
                    
                    # Show agent results
                    print(f"\n{Colors.GREEN}{Colors.BOLD}📋 Final Results:{Colors.ENDC}")
                    for stage_name, result in agent_results.items():
                        if isinstance(result, dict):
                            summary = result.get('summary', 'No summary')
                            if summary and len(summary) > 0:
                                preview = summary[:150] + "..." if len(summary) > 150 else summary
                                print(f"\n{Colors.CYAN}{stage_name}:{Colors.ENDC}")
                                print(f"   {preview}")
                    
                    break
                    
                elif status == 'failed':
                    print(f"{Colors.RED}❌ Task failed{Colors.ENDC}")
                    driver.save_screenshot("c:\\taskloom\\screenshots\\06_failed.png")
                    break
        
        else:
            print(f"{Colors.YELLOW}⚠️  Could not get task status{Colors.ENDC}")
    
    # Step 6: Show task files (if created)
    print_step("📂", "Step 6: Checking for created files")
    print_info(f"Task files would be in: backend/data/tasks/{task_number}/")
    
    # Show final API view
    driver.get(f"{BACKEND_URL}/api/sdlc/tasks")
    time.sleep(2)
    
    # Summary
    print(f"""
{Colors.GREEN}{Colors.BOLD}╔══════════════════════════════════════════════════════════════════╗
║                                                                  ║
║                    ✅ TEST COMPLETE! ✅                          ║
║                                                                  ║
╚══════════════════════════════════════════════════════════════════╝{Colors.ENDC}

{Colors.CYAN}📊 Summary:{Colors.ENDC}
   • Project: {project_id}
   • Task: {task_number}
   • Stages completed: {len(stages_seen)}
   • Screenshots: Check c:\\taskloom\\screenshots\\

{Colors.YELLOW}🌐 Browser will stay open for 60 seconds...{Colors.ENDC}
{Colors.YELLOW}   You can see the final results!{Colors.ENDC}
""")
    
    time.sleep(60)
    
except KeyboardInterrupt:
    print(f"\n{Colors.YELLOW}⚠️  Test interrupted by user{Colors.ENDC}")
    
except Exception as e:
    print(f"\n{Colors.RED}❌ Error: {e}{Colors.ENDC}")
    import traceback
    traceback.print_exc()
    
finally:
    print(f"\n{Colors.CYAN}🧹 Closing browser...{Colors.ENDC}")
    driver.quit()
    print_success("Done!")
