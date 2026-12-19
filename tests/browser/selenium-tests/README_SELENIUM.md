# TaskLoom Selenium Tests

تست‌های End-to-End با Selenium برای TaskLoom

## نصب

```bash
cd taskloomtest/selenium-tests
pip install -r requirements.txt
```

## اجرای تست

### تست کامل Workflow
```bash
python complete-workflow-selenium.py
```

## توضیحات تست

این تست کامل workflow زیر را انجام می‌دهد:

### مراحل تست:

1. **باز کردن UI** - لود صفحه اصلی TaskLoom
2. **کلیک روی "پروژه جدید"** - باز کردن فرم ایجاد پروژه
3. **وارد کردن نام پروژه** - نام unique برای پروژه
4. **انتخاب React** - انتخاب فریمورک React
5. **تنظیم مسیر** - ست کردن مسیر پروژه
6. **فعال‌سازی Repository** - چک کردن گزینه ساخت ریپو
7. **ثبت پروژه** - کلیک روی دکمه Create
8. **انتظار برای ساخت** - منتظر تکمیل ساخت پروژه
9. **ایجاد تسک** - ساخت یک تسک جدید
10. **وارد کردن شرح** - نوشتن description تسک
11. **اجرای تسک** - شروع اجرای تسک
12. **مانیتور پیشرفت** - دنبال کردن وضعیت اجرا
13. **بررسی نهایی** - اسکرین‌شات و verification

## مقایسه Playwright vs Selenium

### ✅ Playwright (توصیه می‌شود)
- سریع‌تر و پایدارتر
- wait های خودکار
- گزارش‌دهی بهتر
- UI mode برای debug
- Screenshot و trace خودکار
- بهتر برای CI/CD

### ✅ Selenium
- محبوب‌تر و قدیمی‌تر
- پشتیبانی بیشتر از مرورگرها
- جامعه بزرگ‌تر
- integration آسان‌تر با سیستم‌های قدیمی
- Python native

## خطاها و راه‌حل‌ها

### مشکل: Driver پیدا نمی‌شه
```bash
# نصب webdriver-manager
pip install webdriver-manager
```

### مشکل: Element پیدا نمی‌شه
- افزایش timeout
- چک کردن selector ها
- استفاده از explicit wait

### مشکل: تست خیلی کنده
- کم کردن sleep ها
- استفاده از WebDriverWait
- headless mode: `edge_options.add_argument('--headless')`

## اسکرین‌شات‌ها

تمام اسکرین‌شات‌ها در `taskloomtest/test-results/` ذخیره می‌شن:
- `selenium-workflow-final.png` - نتیجه نهایی
- `selenium-error-*.png` - اسکرین‌شات‌های خطا

## نکات مهم

1. **Backend باید running باشه**: `python main.py --no-browser`
2. **Edge باید نصب باشه** (یا Chrome با تغییر کد)
3. **مسیر پروژه باید valid باشه**
4. **Port 8003 باید آزاد باشه**

## تست با مرورگرهای دیگه

### Chrome:
```python
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options

chrome_options = Options()
self.driver = webdriver.Chrome(options=chrome_options)
```

### Firefox:
```python
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options

firefox_options = Options()
self.driver = webdriver.Firefox(options=firefox_options)
```

## مثال سریع

```python
# Import
from complete_workflow_selenium import TaskLoomWorkflowTest

# اجرا
tester = TaskLoomWorkflowTest()
success = tester.run_complete_workflow()

if success:
    print("✅ تست موفق بود!")
else:
    print("❌ تست با خطا مواجه شد")
```

## لاگ‌ها

تست شامل لاگ‌های کامل فارسی است که نشون می‌ده چی داره اتفاق می‌افته:

```
🚀 راه‌اندازی Microsoft Edge WebDriver...
✅ WebDriver آماده شد
📌 مرحله 1: باز کردن TaskLoom UI
✅ UI با موفقیت لود شد
...
🎉 تست Complete Workflow با موفقیت تکمیل شد!
```

## دیباگ

برای دیدن مرورگر، خط headless رو کامنت کن:

```python
# edge_options.add_argument('--headless')  # این خط رو کامنت کن
```

## CI/CD Integration

```yaml
# Example GitHub Actions
- name: Run Selenium Tests
  run: |
    pip install -r taskloomtest/selenium-tests/requirements.txt
    python taskloomtest/selenium-tests/complete-workflow-selenium.py
```
