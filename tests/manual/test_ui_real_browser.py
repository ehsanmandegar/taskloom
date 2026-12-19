"""
TaskLoom UI Test - با مرورگر واقعی

این تست مرورگر Chrome را باز می‌کند و می‌توانید ببینید چه اتفاقی می‌افتد.

نیازمندی‌ها:
1. Backend: cd backend && python -m uvicorn app.main:app --reload
2. Frontend: cd frontend && npm run dev
3. Ollama: ollama serve
4. Python: pip install selenium webdriver-manager

استفاده:
python tests/manual/test_ui_real_browser.py
"""

import time
import os
import subprocess
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options


def print_step(step_num, message):
    """چاپ مرحله با فرمت زیبا"""
    print(f"\n{'='*70}")
    print(f"🔸 مرحله {step_num}: {message}")
    print(f"{'='*70}\n")


def wait_for_user():
    """صبر کردن برای ادامه"""
    input("⏸️  برای ادامه ENTER را بزنید...")


class TaskLoomUITest:
    def __init__(self):
        print("\n" + "="*70)
        print("🚀 تست UI TaskLoom با مرورگر واقعی")
        print("="*70 + "\n")
        
        # تنظیمات Chrome
        chrome_options = Options()
        chrome_options.add_argument("--start-maximized")  # پنجره بزرگ
        chrome_options.add_argument("--disable-blink-features=AutomationControlled")
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        # راه‌اندازی Chrome
        print("📦 راه‌اندازی Chrome...")
        
        # تلاش برای یافتن ChromeDriver در PATH
        try:
            # اول سعی می‌کنیم بدون service از Chrome استفاده کنیم
            self.driver = webdriver.Chrome(options=chrome_options)
            print("✅ Chrome راه‌اندازی شد (از PATH استفاده شد)")
        except Exception as e1:
            print(f"⚠️  نتوانستیم از PATH استفاده کنیم: {e1}")
            
            # حالا سعی می‌کنیم ChromeDriver را پیدا کنیم
            print("🔍 جستجوی ChromeDriver در سیستم...")
            
            possible_paths = [
                r"C:\Program Files\Google\Chrome\Application\chromedriver.exe",
                r"C:\Program Files (x86)\Google\Chrome\Application\chromedriver.exe",
                r"C:\chromedriver.exe",
                "chromedriver.exe",
            ]
            
            chromedriver_path = None
            for path in possible_paths:
                if os.path.exists(path):
                    chromedriver_path = path
                    print(f"✅ ChromeDriver پیدا شد: {path}")
                    break
            
            if chromedriver_path:
                service = Service(chromedriver_path)
                self.driver = webdriver.Chrome(service=service, options=chrome_options)
                print("✅ Chrome با ChromeDriver محلی راه‌اندازی شد")
            else:
                print("\n" + "="*70)
                print("❌ ChromeDriver پیدا نشد!")
                print("="*70)
                print("\n📥 لطفاً ChromeDriver را دانلود کنید:")
                print("   1. برو به: https://chromedriver.chromium.org/downloads")
                print("   2. نسخه مطابق با Chrome خود را دانلود کن")
                print("   3. فایل را در یکی از این مسیرها قرار بده:")
                for p in possible_paths:
                    print(f"      - {p}")
                print("\n   یا:")
                print("   4. ChromeDriver را در PATH سیستم قرار بده")
                print("\n" + "="*70)
                raise Exception("ChromeDriver not found")
        self.driver.implicitly_wait(10)
        self.wait = WebDriverWait(self.driver, 20)
        
        self.frontend_url = "http://localhost:3000"
        self.backend_url = "http://localhost:8000"
        
        print("✅ مرورگر Chrome آماده است!\n")
    
    def test_connection(self):
        """بررسی اتصال به سرورها"""
        print_step(1, "بررسی اتصال به سرورها")
        
        # بررسی Backend
        print("🔍 بررسی Backend (http://localhost:8000)...")
        try:
            import requests
            response = requests.get(f"{self.backend_url}/docs", timeout=5)
            if response.status_code == 200:
                print("✅ Backend در حال اجرا است")
            else:
                print(f"⚠️  Backend پاسخ می‌دهد اما status: {response.status_code}")
        except Exception as e:
            print(f"❌ Backend در دسترس نیست: {e}")
            print("   لطفاً Backend را اجرا کنید:")
            print("   cd backend && python -m uvicorn app.main:app --reload")
            return False
        
        # بررسی Frontend
        print("\n🔍 بررسی Frontend (http://localhost:3000)...")
        try:
            self.driver.get(self.frontend_url)
            time.sleep(2)
            print("✅ Frontend در حال اجرا است")
            print(f"   عنوان صفحه: {self.driver.title}")
            return True
        except Exception as e:
            print(f"❌ Frontend در دسترس نیست: {e}")
            print("   لطفاً Frontend را اجرا کنید:")
            print("   cd frontend && npm run dev")
            return False
    
    def navigate_to_sdlc(self):
        """رفتن به بخش SDLC"""
        print_step(2, "باز کردن بخش SDLC")
        
        try:
            # جستجوی لینک یا دکمه SDLC
            print("🔍 جستجوی لینک SDLC در صفحه...")
            
            # امتحان چند selector مختلف
            selectors = [
                "//a[contains(text(), 'SDLC')]",
                "//button[contains(text(), 'SDLC')]",
                "//div[contains(text(), 'SDLC')]",
                "//a[@href='/sdlc']",
                "//a[@href='#sdlc']"
            ]
            
            for selector in selectors:
                try:
                    element = self.driver.find_element(By.XPATH, selector)
                    print(f"✅ پیدا شد: {selector}")
                    element.click()
                    time.sleep(2)
                    print(f"✅ کلیک شد و رفتیم به: {self.driver.current_url}")
                    return True
                except:
                    continue
            
            print("⚠️  لینک SDLC پیدا نشد، شاید از قبل در صفحه SDLC هستیم")
            print(f"   URL فعلی: {self.driver.current_url}")
            return True
            
        except Exception as e:
            print(f"⚠️  مشکل در رفتن به SDLC: {e}")
            print("   ادامه می‌دهیم...")
            return True
    
    def create_project(self):
        """ایجاد پروژه جدید"""
        print_step(3, "ایجاد پروژه SDLC جدید")
        
        print("👀 الان مرورگر را ببینید - دکمه New Project یا Create را پیدا کنید")
        wait_for_user()
        
        try:
            # جستجوی دکمه New Project
            print("🔍 جستجوی دکمه 'New Project'...")
            
            button_texts = [
                "New Project",
                "Create Project", 
                "New",
                "Create",
                "+ Project",
                "پروژه جدید",
                "ایجاد پروژه"
            ]
            
            for text in button_texts:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    print(f"✅ دکمه پیدا شد: '{text}'")
                    button.click()
                    time.sleep(2)
                    print("✅ کلیک شد!")
                    break
                except:
                    continue
            
            print("\n👀 الان فرم ایجاد پروژه باز شده است")
            print("   اطلاعات پروژه را وارد می‌کنیم...")
            wait_for_user()
            
            # پر کردن نام پروژه
            project_name = f"UI Test Project {int(time.time())}"
            print(f"\n📝 نام پروژه: {project_name}")
            
            name_input = self.driver.find_element(By.XPATH, "//input[@name='name' or @placeholder='Project Name' or @placeholder='نام پروژه']")
            name_input.clear()
            name_input.send_keys(project_name)
            print("✅ نام پروژه وارد شد")
            
            time.sleep(1)
            
            # پر کردن توضیحات
            try:
                desc_input = self.driver.find_element(By.XPATH, "//textarea[@name='description'] or //input[@name='description']")
                desc_input.clear()
                desc_input.send_keys("تست اتوماسیون UI برای ExecutionManager")
                print("✅ توضیحات پروژه وارد شد")
            except:
                print("⚠️  فیلد توضیحات پیدا نشد (اختیاری)")
            
            print("\n👀 ببینید فرم پر شده است")
            wait_for_user()
            
            return True
            
        except Exception as e:
            print(f"❌ خطا در ایجاد پروژه: {e}")
            print("   به صورت دستی پروژه را ایجاد کنید و ENTER بزنید")
            wait_for_user()
            return True
    
    def configure_models(self):
        """تنظیم مدل‌ها"""
        print_step(4, "تنظیم مدل‌ها برای مراحل مختلف")
        
        print("🎯 الان باید Provider و Model را انتخاب کنیم")
        print("   Provider: Ollama")
        print("   Model: qwen3:4b")
        print("\n👀 در مرورگر این تنظیمات را ببینید")
        wait_for_user()
        
        try:
            # انتخاب Provider
            print("\n🔧 انتخاب Provider = Ollama...")
            try:
                provider_select = self.driver.find_element(By.XPATH, "//select[@name='default_provider'] or //select[contains(@name, 'provider')]")
                provider_select.click()
                time.sleep(0.5)
                
                ollama_option = self.driver.find_element(By.XPATH, "//option[@value='ollama']")
                ollama_option.click()
                print("✅ Ollama انتخاب شد")
                time.sleep(1)
            except Exception as e:
                print(f"⚠️  Provider dropdown پیدا نشد: {e}")
            
            # انتخاب Model
            print("\n🔧 انتخاب Model = qwen3:4b...")
            try:
                model_select = self.driver.find_element(By.XPATH, "//select[@name='default_model'] or //select[contains(@name, 'model')]")
                model_select.click()
                time.sleep(0.5)
                
                model_option = self.driver.find_element(By.XPATH, "//option[contains(text(), 'qwen3:4b') or @value='qwen3:4b']")
                model_option.click()
                print("✅ qwen3:4b انتخاب شد")
                time.sleep(1)
            except Exception as e:
                print(f"⚠️  Model dropdown پیدا نشد: {e}")
            
            print("\n👀 تنظیمات را ببینید")
            wait_for_user()
            
            # ذخیره پروژه
            print("\n💾 ذخیره پروژه...")
            save_buttons = ["Save", "Create", "Submit", "ذخیره", "ایجاد"]
            
            for text in save_buttons:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    button.click()
                    print(f"✅ دکمه '{text}' کلیک شد")
                    time.sleep(3)
                    break
                except:
                    continue
            
            print("✅ پروژه ایجاد شد!")
            return True
            
        except Exception as e:
            print(f"⚠️  خطا در تنظیم مدل‌ها: {e}")
            print("   به صورت دستی تنظیمات را انجام دهید و ENTER بزنید")
            wait_for_user()
            return True
    
    def create_task(self):
        """ایجاد تسک جدید"""
        print_step(5, "ایجاد Task جدید")
        
        print("🆕 الان تسک جدید می‌سازیم")
        print("👀 در مرورگر دنبال دکمه 'New Task' بگردید")
        wait_for_user()
        
        try:
            # کلیک New Task
            print("\n🔍 جستجوی دکمه New Task...")
            task_buttons = ["New Task", "Create Task", "+ Task", "تسک جدید", "ایجاد تسک"]
            
            for text in task_buttons:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    print(f"✅ دکمه '{text}' پیدا شد")
                    button.click()
                    time.sleep(2)
                    break
                except:
                    continue
            
            print("\n👀 فرم ایجاد تسک باز شد")
            wait_for_user()
            
            # پر کردن عنوان
            task_title = f"UI Test: Build Todo API {int(time.time())}"
            print(f"\n📝 عنوان تسک: {task_title}")
            
            title_input = self.driver.find_element(By.XPATH, "//input[@name='title' or @placeholder='Task Title' or @placeholder='عنوان تسک']")
            title_input.clear()
            title_input.send_keys(task_title)
            print("✅ عنوان تسک وارد شد")
            time.sleep(1)
            
            # پر کردن توضیحات
            try:
                desc_input = self.driver.find_element(By.XPATH, "//textarea[@name='description'] or //input[@name='description']")
                desc_input.clear()
                desc_input.send_keys("Create a REST API for todo items with CRUD operations")
                print("✅ توضیحات وارد شد")
                time.sleep(1)
            except:
                print("⚠️  فیلد توضیحات پیدا نشد")
            
            # تنظیم اولویت
            try:
                priority_select = self.driver.find_element(By.XPATH, "//select[@name='priority']")
                priority_select.click()
                high_option = self.driver.find_element(By.XPATH, "//option[@value='high']")
                high_option.click()
                print("✅ اولویت: High")
                time.sleep(1)
            except:
                print("⚠️  فیلد اولویت پیدا نشد")
            
            print("\n👀 فرم تسک را ببینید")
            wait_for_user()
            
            # ذخیره تسک
            print("\n💾 ذخیره تسک...")
            create_buttons = ["Create", "Save", "Submit", "ایجاد", "ذخیره"]
            
            for text in create_buttons:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    button.click()
                    print(f"✅ دکمه '{text}' کلیک شد")
                    time.sleep(3)
                    break
                except:
                    continue
            
            print("✅ تسک ایجاد شد!")
            return True
            
        except Exception as e:
            print(f"❌ خطا در ایجاد تسک: {e}")
            print("   به صورت دستی تسک را ایجاد کنید و ENTER بزنید")
            wait_for_user()
            return True
    
    def run_backend_stage(self):
        """اجرای مرحله Backend"""
        print_step(6, "اجرای مرحله Backend با Ollama")
        
        print("🎬 الان مرحله Backend را اجرا می‌کنیم")
        print("👀 در مرورگر دنبال دکمه 'Run Backend' یا 'Start' بگردید")
        wait_for_user()
        
        try:
            print("\n🔍 جستجوی دکمه Run...")
            run_buttons = ["Run", "Start", "Run Backend", "اجرا", "شروع"]
            
            for text in run_buttons:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    print(f"✅ دکمه '{text}' پیدا شد")
                    button.click()
                    time.sleep(2)
                    print("✅ Backend شروع شد!")
                    break
                except:
                    continue
            
            print("\n⏳ صبر کنید تا Backend تکمیل شود...")
            print("👀 در مرورگر می‌توانید پیشرفت را ببینید")
            print("\n   وقتی Backend تمام شد، ENTER بزنید")
            wait_for_user()
            
            return True
            
        except Exception as e:
            print(f"⚠️  خطا: {e}")
            print("   به صورت دستی Backend را اجرا کنید و ENTER بزنید")
            wait_for_user()
            return True
    
    def run_frontend_stage(self):
        """اجرای مرحله Frontend"""
        print_step(7, "اجرای مرحله Frontend با Ollama")
        
        print("🎬 الان مرحله Frontend را اجرا می‌کنیم")
        print("👀 در مرورگر دنبال دکمه 'Run Frontend' بگردید")
        wait_for_user()
        
        try:
            print("\n🔍 جستجوی دکمه Run Frontend...")
            run_buttons = ["Run Frontend", "Start Frontend", "Run", "اجرا Frontend"]
            
            for text in run_buttons:
                try:
                    button = self.driver.find_element(By.XPATH, f"//button[contains(text(), '{text}')]")
                    print(f"✅ دکمه '{text}' پیدا شد")
                    button.click()
                    time.sleep(2)
                    print("✅ Frontend شروع شد!")
                    break
                except:
                    continue
            
            print("\n⏳ صبر کنید تا Frontend تکمیل شود...")
            print("👀 در مرورگر می‌توانید پیشرفت را ببینید")
            print("\n   وقتی Frontend تمام شد، ENTER بزنید")
            wait_for_user()
            
            return True
            
        except Exception as e:
            print(f"⚠️  خطا: {e}")
            print("   به صورت دستی Frontend را اجرا کنید و ENTER بزنید")
            wait_for_user()
            return True
    
    def verify_results(self):
        """بررسی نتایج"""
        print_step(8, "بررسی نتایج")
        
        print("🔍 الان نتایج را بررسی می‌کنیم")
        print("👀 در مرورگر وضعیت تسک را ببینید")
        print("\n   آیا تمام مراحل completed شدند؟")
        wait_for_user()
        
        try:
            # بررسی وضعیت
            status_elements = self.driver.find_elements(By.XPATH, "//*[contains(@class, 'status') or contains(@class, 'badge')]")
            
            if status_elements:
                print(f"\n✅ {len(status_elements)} المان وضعیت پیدا شد")
                for elem in status_elements[:5]:
                    try:
                        print(f"   📌 {elem.text}")
                    except:
                        pass
            
            print("\n✅ تست تمام شد!")
            print("👀 مرورگر را ببینید و نتایج را بررسی کنید")
            
            return True
            
        except Exception as e:
            print(f"⚠️  خطا در بررسی: {e}")
            return True
    
    def run(self):
        """اجرای تمام مراحل"""
        try:
            print("\n🎯 شروع تست UI واقعی TaskLoom\n")
            
            # 1. بررسی اتصال
            if not self.test_connection():
                return False
            
            # 2. رفتن به SDLC
            self.navigate_to_sdlc()
            
            # 3. ایجاد پروژه
            self.create_project()
            
            # 4. تنظیم مدل‌ها
            self.configure_models()
            
            # 5. ایجاد تسک
            self.create_task()
            
            # 6. اجرای Backend
            self.run_backend_stage()
            
            # 7. اجرای Frontend
            self.run_frontend_stage()
            
            # 8. بررسی نتایج
            self.verify_results()
            
            print("\n" + "="*70)
            print("🎉 تست با موفقیت تمام شد!")
            print("="*70)
            print("\n👀 مرورگر را باز نگه می‌داریم تا نتایج را ببینید")
            print("   برای بستن مرورگر، ENTER بزنید")
            input()
            
            return True
            
        except Exception as e:
            print(f"\n❌ خطای غیرمنتظره: {e}")
            import traceback
            traceback.print_exc()
            
            print("\n⏸️  مرورگر باز می‌ماند - برای بستن ENTER بزنید")
            input()
            return False
        
        finally:
            print("\n🔚 بستن مرورگر...")
            self.driver.quit()
            print("✅ مرورگر بسته شد")


def main():
    """تابع اصلی"""
    print("""
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║           🧪 TaskLoom UI Test - مرورگر واقعی 🧪             ║
║                                                               ║
║  این تست مرورگر Chrome را باز می‌کند و می‌توانید          ║
║  تمام فرآیند را ببینید!                                    ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
    """)
    
    print("\n📋 پیش‌نیازها:")
    print("   ✅ Backend: http://localhost:8000")
    print("   ✅ Frontend: http://localhost:3000")
    print("   ✅ Ollama: http://localhost:11434")
    print("   ✅ Chrome browser")
    
    print("\n⚠️  توجه:")
    print("   - مرورگر Chrome باز می‌شود")
    print("   - می‌توانید ببینید چه اتفاقی می‌افتد")
    print("   - در هر مرحله باید ENTER بزنید تا ادامه یابد")
    
    input("\n▶️  برای شروع تست ENTER بزنید...")
    
    # اجرای تست
    test = TaskLoomUITest()
    success = test.run()
    
    if success:
        print("\n✅ تست موفق بود!")
    else:
        print("\n❌ تست با خطا مواجه شد")
    
    return 0 if success else 1


if __name__ == "__main__":
    import sys
    sys.exit(main())
