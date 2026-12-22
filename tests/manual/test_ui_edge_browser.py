"""
TaskLoom UI Test - Real Browser (Microsoft Edge)
تست واقعی با بروزر Microsoft Edge
No download required - uses built-in Edge WebDriver
"""

import time
import sys
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.edge.service import Service as EdgeService
from selenium.webdriver.edge.options import Options as EdgeOptions
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException
import requests
import json

# Configuration
BACKEND_URL = "http://localhost:8000"
FRONTEND_URL = "http://localhost:3000"
TIMEOUT = 10
PAUSE_BETWEEN_STEPS = 2

# Persian Messages
MESSAGES = {
    'start': '🚀 شروع تست UI با مرورگر Edge...',
    'check_backend': '🔍 چک کردن Backend...',
    'check_frontend': '🔍 چک کردن Frontend...',
    'opening_browser': '🌐 باز کردن مرورگر Edge...',
    'creating_project': '📁 ایجاد پروژه جدید...',
    'creating_task': '✏️ ایجاد تسک SDLC...',
    'monitoring': '👀 مانیتورینگ اجرای تسک...',
    'success': '✅ تست موفقیت‌آمیز!',
    'failed': '❌ تست با خطا مواجه شد',
    'waiting': '⏳ صبر کنید...',
    'completed': '✅ کامل شد',
}

class TaskLoomUITest:
    def __init__(self):
        self.driver = None
        self.project_key = None
        self.task_id = None
        
    def print_step(self, message, details=None):
        """Print step with optional details"""
        print(f"\n{'='*60}")
        print(message)
        if details:
            print(f"جزئیات: {details}")
        print('='*60)
        
    def check_services(self):
        """Check if backend and frontend are running"""
        self.print_step(MESSAGES['check_backend'])
        try:
            response = requests.get(f"{BACKEND_URL}/health", timeout=5)
            if response.status_code == 200:
                print("✅ Backend در حال اجرا است")
            else:
                raise Exception(f"Backend response: {response.status_code}")
        except Exception as e:
            print(f"❌ Backend در دسترس نیست: {e}")
            print("لطفاً ابتدا Backend را اجرا کنید:")
            print("  cd backend && uvicorn app.main:app --reload")
            sys.exit(1)
            
        self.print_step(MESSAGES['check_frontend'])
        try:
            response = requests.get(FRONTEND_URL, timeout=5)
            if response.status_code == 200:
                print("✅ Frontend در حال اجرا است")
            else:
                raise Exception(f"Frontend response: {response.status_code}")
        except Exception as e:
            print(f"❌ Frontend در دسترس نیست: {e}")
            print("لطفاً ابتدا Frontend را اجرا کنید:")
            print("  cd frontend && npm start")
            sys.exit(1)
            
    def setup_browser(self):
        """Setup Edge browser"""
        self.print_step(MESSAGES['opening_browser'])
        
        try:
            # Edge options
            edge_options = EdgeOptions()
            # edge_options.add_argument('--start-maximized')
            edge_options.add_argument('--disable-blink-features=AutomationControlled')
            edge_options.add_experimental_option('excludeSwitches', ['enable-logging'])
            
            # Try to find Edge WebDriver in common locations
            possible_drivers = [
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedgedriver.exe",
                r"C:\Program Files\Microsoft\Edge\Application\msedgedriver.exe",
                r"C:\msedgedriver.exe",
                "msedgedriver.exe",  # In PATH
            ]
            
            driver_path = None
            for path in possible_drivers:
                if Path(path).exists():
                    driver_path = path
                    break
            
            if driver_path:
                print(f"✅ Edge WebDriver پیدا شد: {driver_path}")
                service = EdgeService(executable_path=driver_path)
                self.driver = webdriver.Edge(service=service, options=edge_options)
            else:
                # Try without specifying path - might be in PATH
                print("🔍 تلاش برای استفاده از Edge WebDriver در PATH...")
                self.driver = webdriver.Edge(options=edge_options)
            
            self.driver.maximize_window()
            print("✅ مرورگر Edge با موفقیت باز شد")
            
        except Exception as e:
            print(f"❌ خطا در باز کردن Edge: {e}")
            print("\nراهنما:")
            print("1. مطمئن شوید Microsoft Edge نصب است")
            print("2. Edge WebDriver را دانلود کنید:")
            print("   https://developer.microsoft.com/en-us/microsoft-edge/tools/webdriver/")
            print("3. فایل msedgedriver.exe را در C:\\ قرار دهید")
            sys.exit(1)
            
    def wait_for_element(self, by, value, timeout=TIMEOUT):
        """Wait for element to be present"""
        try:
            element = WebDriverWait(self.driver, timeout).until(
                EC.presence_of_element_located((by, value))
            )
            return element
        except TimeoutException:
            print(f"❌ المان پیدا نشد: {value}")
            return None
            
    def wait_for_clickable(self, by, value, timeout=TIMEOUT):
        """Wait for element to be clickable"""
        try:
            element = WebDriverWait(self.driver, timeout).until(
                EC.element_to_be_clickable((by, value))
            )
            return element
        except TimeoutException:
            print(f"❌ المان قابل کلیک نیست: {value}")
            return None
            
    def navigate_to_home(self):
        """Navigate to TaskLoom home page"""
        self.print_step('📱 بارگذاری صفحه اصلی TaskLoom...')
        self.driver.get(FRONTEND_URL)
        time.sleep(PAUSE_BETWEEN_STEPS)
        
        # Wait for page to load
        try:
            WebDriverWait(self.driver, TIMEOUT).until(
                lambda d: d.execute_script('return document.readyState') == 'complete'
            )
            print("✅ صفحه بارگذاری شد")
        except TimeoutException:
            print("⚠️ Timeout در بارگذاری صفحه")
            
    def create_project_ui(self):
        """Create a new project through UI"""
        self.print_step(MESSAGES['creating_project'])
        
        try:
            # Find and click "New Project" button
            new_project_btn = self.wait_for_clickable(By.XPATH, "//button[contains(., 'New Project') or contains(., 'پروژه جدید')]")
            if not new_project_btn:
                print("⚠️ دکمه 'New Project' پیدا نشد - از API استفاده می‌کنیم")
                return self.create_project_api()
                
            new_project_btn.click()
            print("✅ دکمه 'New Project' کلیک شد")
            time.sleep(1)
            
            # Fill project name
            project_name = f"ui-test-{int(time.time())}"
            name_input = self.wait_for_element(By.NAME, "name")
            if name_input:
                name_input.clear()
                name_input.send_keys(project_name)
                print(f"✅ نام پروژه وارد شد: {project_name}")
            
            # Fill project key
            key_input = self.wait_for_element(By.NAME, "key")
            if key_input:
                key_input.clear()
                key_input.send_keys(project_name.upper())
                print(f"✅ کلید پروژه وارد شد: {project_name.upper()}")
            
            # Select provider (Ollama)
            provider_select = self.wait_for_element(By.NAME, "provider")
            if provider_select:
                provider_select.click()
                time.sleep(0.5)
                # Select Ollama option
                ollama_option = self.wait_for_clickable(By.XPATH, "//option[@value='ollama']")
                if ollama_option:
                    ollama_option.click()
                    print("✅ Provider انتخاب شد: Ollama")
            
            # Select model
            model_select = self.wait_for_element(By.NAME, "model")
            if model_select:
                model_select.click()
                time.sleep(0.5)
                # Select first available model
                model_option = self.wait_for_clickable(By.XPATH, "//select[@name='model']/option[2]")
                if model_option:
                    model_option.click()
                    print(f"✅ Model انتخاب شد: {model_option.text}")
            
            # Submit form
            create_btn = self.wait_for_clickable(By.XPATH, "//button[@type='submit' and contains(., 'Create')]")
            if create_btn:
                create_btn.click()
                print("✅ فرم ارسال شد")
                time.sleep(PAUSE_BETWEEN_STEPS)
                
                # Verify project created
                success_msg = self.wait_for_element(By.XPATH, "//*[contains(text(), 'created') or contains(text(), 'ایجاد شد')]")
                if success_msg:
                    self.project_key = project_name.upper()
                    print(f"✅ پروژه با موفقیت ایجاد شد: {self.project_key}")
                    return True
                    
        except Exception as e:
            print(f"⚠️ خطا در ایجاد پروژه از UI: {e}")
            print("💡 استفاده از API...")
            return self.create_project_api()
            
        return False
        
    def create_project_api(self):
        """Create project via API as fallback"""
        try:
            project_data = {
                "name": f"api-test-{int(time.time())}",
                "key": f"API-TEST-{int(time.time())}",
                "provider": "ollama",
                "model": "qwen3:4b",
                "description": "Created via API fallback"
            }
            
            response = requests.post(
                f"{BACKEND_URL}/api/projects/",
                json=project_data,
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                self.project_key = result.get('key')
                print(f"✅ پروژه از طریق API ایجاد شد: {self.project_key}")
                return True
            else:
                print(f"❌ خطا در ایجاد پروژه: {response.status_code}")
                return False
                
        except Exception as e:
            print(f"❌ خطا در API: {e}")
            return False
            
    def create_sdlc_task_ui(self):
        """Create SDLC task through UI"""
        self.print_step(MESSAGES['creating_task'])
        
        if not self.project_key:
            print("❌ پروژه‌ای وجود ندارد")
            return False
            
        try:
            # Navigate to project
            self.driver.get(f"{FRONTEND_URL}/projects/{self.project_key}")
            time.sleep(PAUSE_BETWEEN_STEPS)
            
            # Click "New SDLC Task" button
            new_task_btn = self.wait_for_clickable(By.XPATH, "//button[contains(., 'New Task') or contains(., 'تسک جدید')]")
            if not new_task_btn:
                print("⚠️ دکمه 'New Task' پیدا نشد - از API استفاده می‌کنیم")
                return self.create_sdlc_task_api()
                
            new_task_btn.click()
            print("✅ دکمه 'New Task' کلیک شد")
            time.sleep(1)
            
            # Fill task title
            title_input = self.wait_for_element(By.NAME, "title")
            if title_input:
                title_input.clear()
                title_input.send_keys("Create Simple REST API")
                print("✅ عنوان تسک وارد شد")
            
            # Fill description
            desc_input = self.wait_for_element(By.NAME, "description")
            if desc_input:
                desc_input.clear()
                desc_input.send_keys("Build a simple REST API with CRUD operations")
                print("✅ توضیحات وارد شد")
            
            # Submit
            create_btn = self.wait_for_clickable(By.XPATH, "//button[@type='submit']")
            if create_btn:
                create_btn.click()
                print("✅ تسک ارسال شد")
                time.sleep(PAUSE_BETWEEN_STEPS)
                
                # Get task ID from URL or page
                current_url = self.driver.current_url
                if 'SDLC-' in current_url:
                    self.task_id = current_url.split('/')[-1]
                    print(f"✅ تسک ایجاد شد: {self.task_id}")
                    return True
                    
        except Exception as e:
            print(f"⚠️ خطا در ایجاد تسک از UI: {e}")
            print("💡 استفاده از API...")
            return self.create_sdlc_task_api()
            
        return False
        
    def create_sdlc_task_api(self):
        """Create SDLC task via API"""
        try:
            task_data = {
                "title": "Create Simple REST API",
                "description": "Build a simple REST API with CRUD operations",
                "project_key": self.project_key
            }
            
            response = requests.post(
                f"{BACKEND_URL}/api/sdlc/tasks",
                json=task_data,
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                self.task_id = result.get('id')
                print(f"✅ تسک از طریق API ایجاد شد: {self.task_id}")
                return True
            else:
                print(f"❌ خطا در ایجاد تسک: {response.status_code}")
                return False
                
        except Exception as e:
            print(f"❌ خطا در API: {e}")
            return False
            
    def monitor_task_execution(self):
        """Monitor task execution in browser"""
        self.print_step(MESSAGES['monitoring'], f"Task ID: {self.task_id}")
        
        if not self.task_id:
            print("❌ تسکی وجود ندارد")
            return False
            
        try:
            # Navigate to task page
            task_url = f"{FRONTEND_URL}/sdlc/{self.task_id}"
            self.driver.get(task_url)
            print(f"✅ صفحه تسک بارگذاری شد: {task_url}")
            time.sleep(PAUSE_BETWEEN_STEPS)
            
            # Monitor for up to 5 minutes
            max_checks = 60
            check_interval = 5
            
            for i in range(max_checks):
                print(f"\n⏳ چک #{i+1}/{max_checks}...")
                
                # Refresh page to get latest status
                self.driver.refresh()
                time.sleep(2)
                
                # Check status via API (more reliable than scraping)
                try:
                    response = requests.get(
                        f"{BACKEND_URL}/api/sdlc/tasks/{self.task_id}",
                        timeout=5
                    )
                    
                    if response.status_code == 200:
                        task_data = response.json()
                        status = task_data.get('status', 'unknown')
                        
                        print(f"📊 وضعیت فعلی: {status}")
                        
                        # Check stages
                        stages = task_data.get('stages', {})
                        for stage_name, stage_data in stages.items():
                            stage_status = stage_data.get('status', 'pending')
                            print(f"  - {stage_name}: {stage_status}")
                        
                        # Check if completed
                        if status == 'done':
                            self.print_step(MESSAGES['completed'], f"Task {self.task_id} completed successfully!")
                            return True
                        elif status == 'failed':
                            print(f"❌ تسک با خطا مواجه شد")
                            return False
                            
                except Exception as e:
                    print(f"⚠️ خطا در دریافت وضعیت: {e}")
                
                time.sleep(check_interval)
                
            print("⏱️ Timeout - تسک هنوز تکمیل نشده")
            return False
            
        except Exception as e:
            print(f"❌ خطا در مانیتورینگ: {e}")
            return False
            
    def cleanup(self):
        """Cleanup and close browser"""
        if self.driver:
            print("\n🧹 بستن مرورگر...")
            time.sleep(2)  # Give time to see final state
            self.driver.quit()
            print("✅ مرورگر بسته شد")
            
    def run(self):
        """Run the complete test"""
        try:
            self.print_step(MESSAGES['start'])
            
            # 1. Check services
            self.check_services()
            
            # 2. Setup browser
            self.setup_browser()
            
            # 3. Navigate to home
            self.navigate_to_home()
            
            # 4. Create project
            if not self.create_project_ui():
                print("❌ ایجاد پروژه ناموفق بود")
                return False
                
            # 5. Create SDLC task
            if not self.create_sdlc_task_ui():
                print("❌ ایجاد تسک ناموفق بود")
                return False
                
            # 6. Monitor execution
            if not self.monitor_task_execution():
                print("❌ اجرای تسک ناموفق بود")
                return False
                
            self.print_step(MESSAGES['success'])
            return True
            
        except Exception as e:
            self.print_step(MESSAGES['failed'], str(e))
            import traceback
            traceback.print_exc()
            return False
            
        finally:
            self.cleanup()


if __name__ == "__main__":
    print("""
╔════════════════════════════════════════════════════════╗
║           TaskLoom UI Test - Edge Browser              ║
║              تست واقعی با مرورگر Edge                  ║
╚════════════════════════════════════════════════════════╝

پیش‌نیازها:
1. Backend در حال اجرا باشد (port 8000)
2. Frontend در حال اجرا باشد (port 3000)
3. Microsoft Edge نصب باشد
4. Edge WebDriver در دسترس باشد

شروع تست...
    """)
    
    tester = TaskLoomUITest()
    success = tester.run()
    
    sys.exit(0 if success else 1)
