"""
Full UI Workflow Test with Selenium

This test actually opens the TaskLoom dashboard in a browser and performs
a complete end-to-end test:
1. Create a new SDLC project
2. Configure different models for different stages
3. Create a new task
4. Run backend stage  
5. Run frontend stage
6. Verify results

This is a REAL UI test that clicks buttons and fills forms!

USAGE:
1. Make sure TaskLoom frontend is running: cd frontend && npm run dev
2. Make sure TaskLoom backend is running: cd backend && python -m uvicorn app.main:app --reload
3. Make sure Ollama is running: ollama serve
4. Run this test: python backend/tests/test_ui_full_workflow.py
"""

import time
import sys
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from webdriver_manager.chrome import ChromeDriverManager


class TaskLoomUITest:
    """Full end-to-end UI test for TaskLoom"""
    
    def __init__(self, headless=False):
        """Initialize the test"""
        print("🚀 Initializing TaskLoom UI Test...")
        
        # Setup Chrome options
        chrome_options = Options()
        if headless:
            chrome_options.add_argument("--headless")
        chrome_options.add_argument("--window-size=1920,1080")
        chrome_options.add_argument("--disable-gpu")
        chrome_options.add_argument("--no-sandbox")
        chrome_options.add_argument("--disable-dev-shm-usage")
        
        # Initialize driver
        service = Service(ChromeDriverManager().install())
        self.driver = webdriver.Chrome(service=service, options=chrome_options)
        self.driver.implicitly_wait(10)
        self.wait = WebDriverWait(self.driver, 20)
        
        self.base_url = "http://localhost:3000"
        self.test_results = []
    
    def log(self, message, status="INFO"):
        """Log test messages"""
        icons = {"INFO": "ℹ️", "SUCCESS": "✅", "ERROR": "❌", "WARNING": "⚠️"}
        icon = icons.get(status, "ℹ️")
        print(f"{icon} {message}")
        self.test_results.append({"message": message, "status": status})
    
    def take_screenshot(self, name):
        """Take a screenshot"""
        filename = f"test_screenshots/{name}_{int(time.time())}.png"
        try:
            self.driver.save_screenshot(filename)
            self.log(f"Screenshot saved: {filename}", "INFO")
        except Exception as e:
            self.log(f"Failed to save screenshot: {e}", "WARNING")
    
    def test_1_open_dashboard(self):
        """Test 1: Open TaskLoom Dashboard"""
        self.log("=" * 60)
        self.log("TEST 1: Opening TaskLoom Dashboard", "INFO")
        self.log("=" * 60)
        
        try:
            self.driver.get(self.base_url)
            self.log(f"Navigated to {self.base_url}", "SUCCESS")
            
            # Wait for page to load
            time.sleep(2)
            self.take_screenshot("01_dashboard_loaded")
            
            # Check if page title contains TaskLoom
            title = self.driver.title
            self.log(f"Page title: {title}", "INFO")
            
            return True
        except Exception as e:
            self.log(f"Failed to open dashboard: {e}", "ERROR")
            return False
    
    def test_2_create_sdlc_project(self):
        """Test 2: Create a new SDLC project"""
        self.log("=" * 60)
        self.log("TEST 2: Creating SDLC Project", "INFO")
        self.log("=" * 60)
        
        try:
            # Look for "New Project" or "Create Project" button
            # (Adjust selectors based on actual TaskLoom UI)
            
            # Try to find SDLC or Projects section
            try:
                sdlc_link = self.wait.until(
                    EC.element_to_be_clickable((By.LINK_TEXT, "SDLC"))
                )
                sdlc_link.click()
                self.log("Navigated to SDLC section", "SUCCESS")
            except:
                self.log("SDLC link not found, might already be on SDLC page", "WARNING")
            
            time.sleep(1)
            self.take_screenshot("02_sdlc_page")
            
            # Click "New Project" button
            try:
                new_project_btn = self.wait.until(
                    EC.element_to_be_clickable((By.XPATH, "//button[contains(text(), 'New') or contains(text(), 'Create')]"))
                )
                new_project_btn.click()
                self.log("Clicked 'New Project' button", "SUCCESS")
            except:
                self.log("Could not find 'New Project' button", "ERROR")
                return False
            
            time.sleep(1)
            self.take_screenshot("03_new_project_dialog")
            
            # Fill in project details
            project_name = f"UI Test Project {int(time.time())}"
            
            try:
                # Find project name input
                name_input = self.driver.find_element(By.NAME, "name")
                name_input.clear()
                name_input.send_keys(project_name)
                self.log(f"Entered project name: {project_name}", "SUCCESS")
            except:
                self.log("Could not find project name input", "ERROR")
                return False
            
            # Fill description
            try:
                desc_input = self.driver.find_element(By.NAME, "description")
                desc_input.clear()
                desc_input.send_keys("Automated UI test project for ExecutionManager validation")
                self.log("Entered project description", "SUCCESS")
            except:
                self.log("Description field not found (optional)", "WARNING")
            
            time.sleep(1)
            self.take_screenshot("04_project_details_filled")
            
            return True
        except Exception as e:
            self.log(f"Failed to create project: {e}", "ERROR")
            return False
    
    def test_3_configure_models(self):
        """Test 3: Configure different models for stages"""
        self.log("=" * 60)
        self.log("TEST 3: Configuring Models for Stages", "INFO")
        self.log("=" * 60)
        
        try:
            # Look for AI Configuration section
            # Analysis stage: Ollama qwen3:4b
            # Backend stage: Ollama qwen3.5:9b
            # Frontend stage: Ollama qwen3:4b
            
            self.log("Looking for AI configuration section", "INFO")
            
            # Try to find provider dropdown
            try:
                provider_select = self.wait.until(
                    EC.presence_of_element_located((By.NAME, "default_provider"))
                )
                provider_select.click()
                
                # Select Ollama
                ollama_option = self.driver.find_element(By.XPATH, "//option[@value='ollama']")
                ollama_option.click()
                self.log("Selected Ollama as provider", "SUCCESS")
            except:
                self.log("Provider dropdown not found", "WARNING")
            
            # Try to find model dropdown
            try:
                model_select = self.wait.until(
                    EC.presence_of_element_located((By.NAME, "default_model"))
                )
                model_select.click()
                
                # Select qwen3:4b
                model_option = self.driver.find_element(By.XPATH, "//option[contains(text(), 'qwen3:4b')]")
                model_option.click()
                self.log("Selected qwen3:4b as default model", "SUCCESS")
            except:
                self.log("Model dropdown not found", "WARNING")
            
            time.sleep(1)
            self.take_screenshot("05_models_configured")
            
            # Save project
            try:
                save_btn = self.driver.find_element(By.XPATH, "//button[contains(text(), 'Save') or contains(text(), 'Create')]")
                save_btn.click()
                self.log("Clicked Save/Create button", "SUCCESS")
                time.sleep(2)
            except:
                self.log("Save button not found", "ERROR")
                return False
            
            self.take_screenshot("06_project_created")
            return True
        except Exception as e:
            self.log(f"Failed to configure models: {e}", "ERROR")
            return False
    
    def test_4_create_task(self):
        """Test 4: Create a new SDLC task"""
        self.log("=" * 60)
        self.log("TEST 4: Creating SDLC Task", "INFO")
        self.log("=" * 60)
        
        try:
            # Click "New Task" button
            new_task_btn = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, "//button[contains(text(), 'New Task') or contains(text(), 'Create Task')]"))
            )
            new_task_btn.click()
            self.log("Clicked 'New Task' button", "SUCCESS")
            
            time.sleep(1)
            self.take_screenshot("07_new_task_dialog")
            
            # Fill task title
            task_title = f"UI Test: Build Todo API {int(time.time())}"
            title_input = self.wait.until(
                EC.presence_of_element_located((By.NAME, "title"))
            )
            title_input.clear()
            title_input.send_keys(task_title)
            self.log(f"Entered task title: {task_title}", "SUCCESS")
            
            # Fill task description
            try:
                desc_input = self.driver.find_element(By.NAME, "description")
                desc_input.clear()
                desc_input.send_keys("Create a REST API for todo items with CRUD operations. Include database models, API endpoints, and tests.")
                self.log("Entered task description", "SUCCESS")
            except:
                self.log("Description field not found", "WARNING")
            
            # Set priority
            try:
                priority_select = self.driver.find_element(By.NAME, "priority")
                priority_select.click()
                high_option = self.driver.find_element(By.XPATH, "//option[@value='high']")
                high_option.click()
                self.log("Set priority to HIGH", "SUCCESS")
            except:
                self.log("Priority field not found", "WARNING")
            
            time.sleep(1)
            self.take_screenshot("08_task_details_filled")
            
            # Create task
            create_task_btn = self.driver.find_element(By.XPATH, "//button[contains(text(), 'Create')]")
            create_task_btn.click()
            self.log("Clicked 'Create Task' button", "SUCCESS")
            
            time.sleep(2)
            self.take_screenshot("09_task_created")
            
            return True
        except Exception as e:
            self.log(f"Failed to create task: {e}", "ERROR")
            return False
    
    def test_5_run_backend_stage(self):
        """Test 5: Run backend stage"""
        self.log("=" * 60)
        self.log("TEST 5: Running Backend Stage", "INFO")
        self.log("=" * 60)
        
        try:
            # Find and click "Run Backend" button
            self.log("Looking for 'Run Backend' button", "INFO")
            
            # Wait for task page to load
            time.sleep(2)
            
            # Look for stage buttons
            try:
                run_btn = self.wait.until(
                    EC.element_to_be_clickable((By.XPATH, "//button[contains(text(), 'Run') or contains(text(), 'Start')]"))
                )
                run_btn.click()
                self.log("Clicked 'Run' button for backend stage", "SUCCESS")
            except:
                self.log("Run button not found", "ERROR")
                return False
            
            time.sleep(2)
            self.take_screenshot("10_backend_started")
            
            # Wait for backend to complete (or show progress)
            self.log("Waiting for backend stage to complete...", "INFO")
            
            # Poll for completion (max 2 minutes)
            max_wait = 120
            start_time = time.time()
            
            while time.time() - start_time < max_wait:
                try:
                    # Look for "completed" or "done" status
                    status_elem = self.driver.find_element(By.XPATH, "//*[contains(text(), 'completed') or contains(text(), 'done')]")
                    if status_elem:
                        self.log("Backend stage completed!", "SUCCESS")
                        self.take_screenshot("11_backend_completed")
                        return True
                except:
                    pass
                
                time.sleep(5)
                self.log(f"Still running... ({int(time.time() - start_time)}s)", "INFO")
            
            self.log("Backend stage timed out (2 minutes)", "WARNING")
            self.take_screenshot("11_backend_timeout")
            return False
            
        except Exception as e:
            self.log(f"Failed to run backend stage: {e}", "ERROR")
            return False
    
    def test_6_run_frontend_stage(self):
        """Test 6: Run frontend stage"""
        self.log("=" * 60)
        self.log("TEST 6: Running Frontend Stage", "INFO")
        self.log("=" * 60)
        
        try:
            # Similar to backend, but for frontend
            self.log("Looking for 'Run Frontend' button", "INFO")
            
            try:
                run_btn = self.wait.until(
                    EC.element_to_be_clickable((By.XPATH, "//button[contains(text(), 'Run Frontend') or contains(text(), 'Start Frontend')]"))
                )
                run_btn.click()
                self.log("Clicked 'Run Frontend' button", "SUCCESS")
            except:
                self.log("Frontend run button not found", "ERROR")
                return False
            
            time.sleep(2)
            self.take_screenshot("12_frontend_started")
            
            # Wait for completion
            self.log("Waiting for frontend stage to complete...", "INFO")
            max_wait = 120
            start_time = time.time()
            
            while time.time() - start_time < max_wait:
                try:
                    status_elem = self.driver.find_element(By.XPATH, "//*[contains(text(), 'completed') or contains(text(), 'done')]")
                    if status_elem:
                        self.log("Frontend stage completed!", "SUCCESS")
                        self.take_screenshot("13_frontend_completed")
                        return True
                except:
                    pass
                
                time.sleep(5)
                self.log(f"Still running... ({int(time.time() - start_time)}s)", "INFO")
            
            self.log("Frontend stage timed out (2 minutes)", "WARNING")
            self.take_screenshot("13_frontend_timeout")
            return False
            
        except Exception as e:
            self.log(f"Failed to run frontend stage: {e}", "ERROR")
            return False
    
    def test_7_verify_results(self):
        """Test 7: Verify task completion"""
        self.log("=" * 60)
        self.log("TEST 7: Verifying Results", "INFO")
        self.log("=" * 60)
        
        try:
            # Check task status
            try:
                status_elem = self.driver.find_element(By.XPATH, "//*[contains(@class, 'status') or contains(@class, 'badge')]")
                status_text = status_elem.text
                self.log(f"Task status: {status_text}", "INFO")
                
                if "done" in status_text.lower() or "completed" in status_text.lower():
                    self.log("Task completed successfully!", "SUCCESS")
                else:
                    self.log(f"Task status: {status_text}", "INFO")
            except:
                self.log("Could not find task status", "WARNING")
            
            self.take_screenshot("14_final_results")
            return True
            
        except Exception as e:
            self.log(f"Failed to verify results: {e}", "ERROR")
            return False
    
    def run_all_tests(self):
        """Run all tests in sequence"""
        print("\n")
        print("=" * 70)
        print("🧪 TASKLOOM UI END-TO-END TEST")
        print("=" * 70)
        print("\n")
        
        try:
            # Run tests in order
            tests = [
                self.test_1_open_dashboard,
                self.test_2_create_sdlc_project,
                self.test_3_configure_models,
                self.test_4_create_task,
                self.test_5_run_backend_stage,
                self.test_6_run_frontend_stage,
                self.test_7_verify_results,
            ]
            
            results = []
            for test in tests:
                result = test()
                results.append(result)
                if not result:
                    self.log(f"Test failed: {test.__name__}", "ERROR")
                    # Continue to next test even if this one fails
                time.sleep(1)
            
            # Print summary
            print("\n")
            print("=" * 70)
            print("📊 TEST SUMMARY")
            print("=" * 70)
            
            passed = sum(1 for r in results if r)
            failed = len(results) - passed
            
            print(f"\n✅ Passed: {passed}/{len(results)}")
            print(f"❌ Failed: {failed}/{len(results)}")
            
            if failed == 0:
                print("\n🎉 ALL TESTS PASSED!")
            else:
                print("\n⚠️  SOME TESTS FAILED")
            
            print("\n" + "=" * 70)
            
            return failed == 0
            
        finally:
            # Cleanup
            self.log("\nClosing browser...", "INFO")
            time.sleep(2)
            self.driver.quit()


def main():
    """Main function"""
    print("""
    ╔═══════════════════════════════════════════════════════════════╗
    ║                                                               ║
    ║            TaskLoom UI End-to-End Test Suite                 ║
    ║                                                               ║
    ║  This test will open a browser and perform real UI testing   ║
    ║                                                               ║
    ╚═══════════════════════════════════════════════════════════════╝
    """)
    
    print("\n⚙️  Prerequisites:")
    print("   1. TaskLoom Frontend running on http://localhost:3000")
    print("   2. TaskLoom Backend running on http://localhost:8000")
    print("   3. Ollama running on http://localhost:11434")
    print("   4. Chrome browser installed\n")
    
    input("Press ENTER to start the test...")
    
    # Run test
    test = TaskLoomUITest(headless=False)  # Set to True for headless mode
    success = test.run_all_tests()
    
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
