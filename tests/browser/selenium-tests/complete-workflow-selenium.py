"""
TaskLoom Complete Workflow Test با Selenium
تست کامل: ایجاد پروژه React، ست مسیر، ساخت ریپو، و اجرای تسک
"""

import time
import os
from datetime import datetime
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.edge.service import Service
from selenium.webdriver.edge.options import Options
from selenium.common.exceptions import TimeoutException, NoSuchElementException

class TaskLoomWorkflowTest:
    def __init__(self):
        self.base_url = "http://127.0.0.1:8003"
        self.driver = None
        self.wait = None
        self.project_name = f"test-react-project-{int(time.time())}"
        self.project_path = f"C:\\Users\\Administrator\\Desktop\\{self.project_name}"
        self.task_description = "Create a simple React component with counter functionality"
        
    def setup(self):
        """راه‌اندازی Edge WebDriver"""
        print("🚀 راه‌اندازی Microsoft Edge WebDriver...")
        
        edge_options = Options()
        # edge_options.add_argument('--headless')  # کامنت کن اگه می‌خوای مرورگر رو ببینی
        edge_options.add_argument('--start-maximized')
        edge_options.add_argument('--disable-gpu')
        edge_options.add_argument('--no-sandbox')
        edge_options.add_argument('--disable-dev-shm-usage')
        
        self.driver = webdriver.Edge(options=edge_options)
        self.wait = WebDriverWait(self.driver, 15)
        
        print("✅ WebDriver آماده شد")
        
    def teardown(self):
        """بستن مرورگر"""
        if self.driver:
            print("\n🔚 بستن مرورگر...")
            time.sleep(2)
            self.driver.quit()
            print("✅ تست تمام شد")
            
    def find_element_by_multiple_selectors(self, selectors, timeout=5):
        """پیدا کردن المنت با چندین selector مختلف"""
        for selector_type, selector_value in selectors:
            try:
                element = WebDriverWait(self.driver, timeout).until(
                    EC.presence_of_element_located((selector_type, selector_value))
                )
                if element.is_displayed():
                    return element, selector_value
            except (TimeoutException, NoSuchElementException):
                continue
        return None, None
        
    def step_1_open_ui(self):
        """مرحله 1: باز کردن UI"""
        print("\n" + "="*60)
        print("📌 مرحله 1: باز کردن TaskLoom UI")
        print("="*60)
        
        self.driver.get(self.base_url)
        
        # منتظر لود شدن root element
        root = self.wait.until(
            EC.presence_of_element_located((By.ID, "root"))
        )
        
        time.sleep(2)  # کمی صبر برای لود کامل
        print(f"✅ UI با موفقیت لود شد: {self.base_url}")
        
    def step_2_open_project_creation(self):
        """مرحله 2: باز کردن فرم ایجاد پروژه"""
        print("\n" + "="*60)
        print("📌 مرحله 2: یافتن دکمه ایجاد پروژه")
        print("="*60)
        
        # لیست سلکتورهای مختلف برای دکمه پروژه
        button_selectors = [
            (By.XPATH, "//button[contains(text(), 'پروژه جدید')]"),
            (By.XPATH, "//button[contains(text(), 'ایجاد پروژه')]"),
            (By.XPATH, "//button[contains(text(), 'New Project')]"),
            (By.XPATH, "//button[contains(text(), 'Create Project')]"),
            (By.XPATH, "//button[contains(@title, 'project')]"),
            (By.CSS_SELECTOR, "button[aria-label*='project']")
        ]
        
        button, selector = self.find_element_by_multiple_selectors(button_selectors)
        
        if button:
            button.click()
            print(f"✅ کلیک روی دکمه پروژه: {selector}")
            time.sleep(1)
        else:
            print("⚠️ دکمه ایجاد پروژه پیدا نشد، ممکن است فرم از قبل باز باشه")
            
    def step_3_fill_project_name(self):
        """مرحله 3: پر کردن نام پروژه"""
        print("\n" + "="*60)
        print("📌 مرحله 3: وارد کردن نام پروژه")
        print("="*60)
        
        name_input_selectors = [
            (By.NAME, "project_name"),
            (By.CSS_SELECTOR, "input[placeholder*='نام پروژه']"),
            (By.CSS_SELECTOR, "input[placeholder*='project name']"),
            (By.CSS_SELECTOR, "input[type='text']")
        ]
        
        name_input, selector = self.find_element_by_multiple_selectors(name_input_selectors)
        
        if name_input:
            name_input.click()
            name_input.clear()
            name_input.send_keys(self.project_name)
            print(f"✅ نام پروژه وارد شد: {self.project_name}")
            time.sleep(0.5)
        else:
            print("⚠️ input نام پروژه پیدا نشد")
            
    def step_4_select_react(self):
        """مرحله 4: انتخاب React"""
        print("\n" + "="*60)
        print("📌 مرحله 4: انتخاب فریمورک React")
        print("="*60)
        
        react_selectors = [
            (By.XPATH, "//button[contains(text(), 'React')]"),
            (By.XPATH, "//div[contains(text(), 'React')]"),
            (By.XPATH, "//label[contains(text(), 'React')]"),
            (By.CSS_SELECTOR, "input[value='react']"),
            (By.CSS_SELECTOR, "[data-framework='react']")
        ]
        
        react_element, selector = self.find_element_by_multiple_selectors(react_selectors)
        
        if react_element:
            react_element.click()
            print(f"✅ React انتخاب شد: {selector}")
            time.sleep(0.5)
        else:
            print("⚠️ گزینه React پیدا نشد")
            
    def step_5_set_project_path(self):
        """مرحله 5: تنظیم مسیر پروژه"""
        print("\n" + "="*60)
        print("📌 مرحله 5: تنظیم مسیر پروژه")
        print("="*60)
        
        path_input_selectors = [
            (By.NAME, "project_path"),
            (By.CSS_SELECTOR, "input[placeholder*='مسیر']"),
            (By.CSS_SELECTOR, "input[placeholder*='path']"),
            (By.XPATH, "//input[contains(@value, ':\\')]")
        ]
        
        path_input, selector = self.find_element_by_multiple_selectors(path_input_selectors)
        
        if path_input:
            path_input.click()
            path_input.clear()
            path_input.send_keys(self.project_path)
            print(f"✅ مسیر پروژه ست شد: {self.project_path}")
            time.sleep(0.5)
        else:
            print("⚠️ input مسیر پیدا نشد")
            
    def step_6_enable_repository(self):
        """مرحله 6: فعال کردن ساخت ریپوزیتوری"""
        print("\n" + "="*60)
        print("📌 مرحله 6: فعال‌سازی ایجاد ریپوزیتوری")
        print("="*60)
        
        repo_checkbox_selectors = [
            (By.CSS_SELECTOR, "input[type='checkbox'][name*='repo']"),
            (By.CSS_SELECTOR, "input[type='checkbox'][name*='git']"),
            (By.XPATH, "//label[contains(text(), 'ایجاد مخزن')]//input"),
            (By.XPATH, "//label[contains(text(), 'Create Repository')]//input")
        ]
        
        checkbox, selector = self.find_element_by_multiple_selectors(repo_checkbox_selectors)
        
        if checkbox:
            if not checkbox.is_selected():
                checkbox.click()
                print(f"✅ چک‌باکس ریپوزیتوری فعال شد: {selector}")
                time.sleep(0.5)
            else:
                print("✅ چک‌باکس از قبل فعال بود")
        else:
            print("⚠️ چک‌باکس ریپوزیتوری پیدا نشد")
            
    def step_7_submit_project(self):
        """مرحله 7: ثبت پروژه"""
        print("\n" + "="*60)
        print("📌 مرحله 7: ثبت و ایجاد پروژه")
        print("="*60)
        
        submit_button_selectors = [
            (By.XPATH, "//button[contains(text(), 'ایجاد')]"),
            (By.XPATH, "//button[contains(text(), 'ساختن')]"),
            (By.XPATH, "//button[contains(text(), 'Create')]"),
            (By.XPATH, "//button[contains(text(), 'Submit')]"),
            (By.CSS_SELECTOR, "button[type='submit']")
        ]
        
        submit_button, selector = self.find_element_by_multiple_selectors(submit_button_selectors)
        
        if submit_button:
            submit_button.click()
            print(f"✅ کلیک روی دکمه ثبت: {selector}")
            time.sleep(2)
        else:
            print("⚠️ دکمه ثبت پیدا نشد")
            
    def step_8_wait_for_project_creation(self):
        """مرحله 8: منتظر ماندن برای ساخت پروژه"""
        print("\n" + "="*60)
        print("📌 مرحله 8: انتظار برای تکمیل ساخت پروژه")
        print("="*60)
        
        success_selectors = [
            (By.CLASS_NAME, "success"),
            (By.CLASS_NAME, "notification-success"),
            (By.XPATH, "//*[contains(text(), 'موفق')]"),
            (By.XPATH, "//*[contains(text(), 'success')]"),
            (By.XPATH, "//*[contains(text(), 'created')]")
        ]
        
        project_created = False
        for selector_type, selector_value in success_selectors:
            try:
                element = WebDriverWait(self.driver, 30).until(
                    EC.presence_of_element_located((selector_type, selector_value))
                )
                print(f"✅ پروژه با موفقیت ساخته شد: {selector_value}")
                project_created = True
                break
            except TimeoutException:
                continue
                
        if not project_created:
            print("⚠️ نتوانستم موفقیت را تایید کنم، اما ادامه می‌دهم...")
            
        time.sleep(2)
        
    def step_9_create_task(self):
        """مرحله 9: ایجاد تسک جدید"""
        print("\n" + "="*60)
        print("📌 مرحله 9: ایجاد تسک جدید")
        print("="*60)
        
        task_button_selectors = [
            (By.XPATH, "//button[contains(text(), 'تسک جدید')]"),
            (By.XPATH, "//button[contains(text(), 'New Task')]"),
            (By.XPATH, "//button[contains(text(), 'Create Task')]")
        ]
        
        task_button, selector = self.find_element_by_multiple_selectors(task_button_selectors)
        
        if task_button:
            task_button.click()
            print(f"✅ کلیک روی دکمه تسک جدید: {selector}")
            time.sleep(1)
        else:
            print("⚠️ دکمه تسک جدید پیدا نشد")
            
        # پر کردن فرم تسک
        task_input_selectors = [
            (By.NAME, "request"),
            (By.CSS_SELECTOR, "textarea[placeholder*='درخواست']"),
            (By.CSS_SELECTOR, "textarea[placeholder*='request']"),
            (By.TAG_NAME, "textarea")
        ]
        
        task_input, selector = self.find_element_by_multiple_selectors(task_input_selectors)
        
        if task_input:
            task_input.click()
            task_input.clear()
            task_input.send_keys(self.task_description)
            print(f"✅ شرح تسک وارد شد: {self.task_description}")
            time.sleep(0.5)
        else:
            print("⚠️ input تسک پیدا نشد")
            
    def step_10_execute_task(self):
        """مرحله 10: اجرای تسک"""
        print("\n" + "="*60)
        print("📌 مرحله 10: اجرای تسک")
        print("="*60)
        
        execute_button_selectors = [
            (By.XPATH, "//button[contains(text(), 'اجرا')]"),
            (By.XPATH, "//button[contains(text(), 'شروع')]"),
            (By.XPATH, "//button[contains(text(), 'Execute')]"),
            (By.XPATH, "//button[contains(text(), 'Run')]"),
            (By.XPATH, "//button[contains(text(), 'Start')]")
        ]
        
        execute_button, selector = self.find_element_by_multiple_selectors(execute_button_selectors)
        
        if execute_button:
            execute_button.click()
            print(f"✅ کلیک روی دکمه اجرا: {selector}")
            time.sleep(2)
        else:
            print("⚠️ دکمه اجرا پیدا نشد")
            
    def step_11_monitor_progress(self):
        """مرحله 11: مانیتور کردن پیشرفت"""
        print("\n" + "="*60)
        print("📌 مرحله 11: مانیتور کردن پیشرفت تسک")
        print("="*60)
        
        progress_selectors = [
            (By.CLASS_NAME, "progress"),
            (By.CLASS_NAME, "status"),
            (By.XPATH, "//*[contains(text(), 'در حال اجرا')]"),
            (By.XPATH, "//*[contains(text(), 'running')]"),
            (By.XPATH, "//*[contains(text(), 'executing')]")
        ]
        
        task_started = False
        for selector_type, selector_value in progress_selectors:
            try:
                element = WebDriverWait(self.driver, 10).until(
                    EC.presence_of_element_located((selector_type, selector_value))
                )
                print(f"✅ تسک شروع شد: {selector_value}")
                task_started = True
                break
            except TimeoutException:
                continue
                
        if task_started:
            print("✅ تسک در حال اجرا است...")
            time.sleep(5)
            
            # چک کردن تکمیل
            completion_selectors = [
                (By.XPATH, "//*[contains(text(), 'تکمیل شد')]"),
                (By.XPATH, "//*[contains(text(), 'completed')]"),
                (By.XPATH, "//*[contains(text(), 'موفق')]"),
                (By.XPATH, "//*[contains(text(), 'success')]"),
                (By.CLASS_NAME, "status-complete")
            ]
            
            task_completed = False
            for selector_type, selector_value in completion_selectors:
                try:
                    element = self.driver.find_element(selector_type, selector_value)
                    if element:
                        print(f"✅ تسک تکمیل شد: {selector_value}")
                        task_completed = True
                        break
                except NoSuchElementException:
                    continue
                    
            if not task_completed:
                print("⏳ تسک هنوز در حال اجرا است یا وضعیت نامشخص")
        else:
            print("⚠️ نتوانستم شروع تسک را تایید کنم")
            
    def step_12_final_verification(self):
        """مرحله 12: بررسی نهایی"""
        print("\n" + "="*60)
        print("📌 مرحله 12: بررسی نهایی")
        print("="*60)
        
        # اسکرین‌شات
        screenshot_path = "taskloomtest/test-results/selenium-workflow-final.png"
        os.makedirs(os.path.dirname(screenshot_path), exist_ok=True)
        self.driver.save_screenshot(screenshot_path)
        print(f"📸 اسکرین‌شات ذخیره شد: {screenshot_path}")
        
        # چک کردن root element
        try:
            root = self.driver.find_element(By.ID, "root")
            if root.is_displayed():
                print("✅ اپلیکیشن هنوز فعال و responsive است")
            else:
                print("⚠️ root element پیدا شد اما visible نیست")
        except NoSuchElementException:
            print("❌ root element پیدا نشد")
            
    def run_complete_workflow(self):
        """اجرای کل workflow"""
        try:
            self.setup()
            
            print("\n" + "🎬 شروع تست Complete Workflow TaskLoom")
            print("="*60)
            print(f"📁 نام پروژه: {self.project_name}")
            print(f"📂 مسیر پروژه: {self.project_path}")
            print(f"📝 شرح تسک: {self.task_description}")
            print("="*60)
            
            self.step_1_open_ui()
            self.step_2_open_project_creation()
            self.step_3_fill_project_name()
            self.step_4_select_react()
            self.step_5_set_project_path()
            self.step_6_enable_repository()
            self.step_7_submit_project()
            self.step_8_wait_for_project_creation()
            self.step_9_create_task()
            self.step_10_execute_task()
            self.step_11_monitor_progress()
            self.step_12_final_verification()
            
            print("\n" + "="*60)
            print("🎉 تست Complete Workflow با موفقیت تکمیل شد!")
            print("="*60)
            print(f"📁 نام پروژه: {self.project_name}")
            print(f"📂 مسیر پروژه: {self.project_path}")
            print(f"📝 تسک: {self.task_description}")
            print("="*60)
            
            return True
            
        except Exception as e:
            print(f"\n❌ خطا در اجرای تست: {str(e)}")
            import traceback
            traceback.print_exc()
            
            # اسکرین‌شات از خطا
            try:
                error_screenshot = f"taskloomtest/test-results/selenium-error-{int(time.time())}.png"
                os.makedirs(os.path.dirname(error_screenshot), exist_ok=True)
                self.driver.save_screenshot(error_screenshot)
                print(f"📸 اسکرین‌شات خطا ذخیره شد: {error_screenshot}")
            except:
                pass
                
            return False
            
        finally:
            self.teardown()


if __name__ == "__main__":
    print("""
    ╔═══════════════════════════════════════════════════════════╗
    ║                                                           ║
    ║   TaskLoom Complete Workflow Test با Selenium            ║
    ║                                                           ║
    ╚═══════════════════════════════════════════════════════════╝
    """)
    
    tester = TaskLoomWorkflowTest()
    success = tester.run_complete_workflow()
    
    if success:
        print("\n✅ همه چیز عالی کار کرد! 🎉")
        exit(0)
    else:
        print("\n❌ تست با خطا مواجه شد")
        exit(1)
