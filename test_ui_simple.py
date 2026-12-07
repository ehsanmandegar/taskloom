"""
تست UI ساده بدون نیاز به دانلود ChromeDriver

Selenium 4.6+ خودش ChromeDriver را مدیریت می‌کند
"""

import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.chrome.options import Options

print("""
╔═══════════════════════════════════════════════════════════════╗
║           🧪 TaskLoom UI Test - نسخه ساده 🧪                ║
╚═══════════════════════════════════════════════════════════════╝
""")

print("📦 راه‌اندازی Chrome...")

# تنظیمات Chrome
options = Options()
options.add_argument("--start-maximized")
options.add_experimental_option("excludeSwitches", ["enable-automation"])
options.add_experimental_option('useAutomationExtension', False)

try:
    # Selenium 4.6+ خودکار ChromeDriver را دانلود و مدیریت می‌کند
    driver = webdriver.Chrome(options=options)
    print("✅ Chrome با موفقیت باز شد!")
    
    print("\n🌐 رفتن به TaskLoom...")
    driver.get("http://localhost:3000")
    
    print(f"📄 عنوان صفحه: {driver.title}")
    print(f"🔗 URL: {driver.current_url}")
    
    print("\n✅ تست اولیه موفق بود!")
    print("👀 مرورگر را ببینید - TaskLoom باز شده است")
    print("\n⏸️  برای بستن مرورگر ENTER بزنید...")
    input()
    
    driver.quit()
    print("✅ تست تمام شد")
    
except Exception as e:
    print(f"\n❌ خطا: {e}")
    print("\n💡 راهکارها:")
    print("   1. مطمئن شوید Chrome نصب است")
    print("   2. مطمئن شوید Frontend در حال اجرا است: http://localhost:3000")
    print("   3. pip install --upgrade selenium")
