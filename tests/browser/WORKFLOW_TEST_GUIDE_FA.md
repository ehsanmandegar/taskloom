# 🎯 راهنمای تست Workflow کامل TaskLoom

## 📋 توضیحات

یک تست End-to-End کامل که تمام مراحل کار با TaskLoom رو تست می‌کنه:

1. ✅ باز کردن UI
2. ✅ ایجاد پروژه جدید
3. ✅ انتخاب فریمورک (React, Vue, Next.js, Angular و...)
4. ✅ تنظیم مسیر پروژه
5. ✅ ساخت Repository
6. ✅ ایجاد Task جدید
7. ✅ اجرای Task
8. ✅ مانیتور کردن پیشرفت

---

## 🚀 روش اجرا

### با Playwright (پیشنهادی)

```bash
# تست کامل workflow
npm run test:workflow

# با UI برای دیدن جریان کار
npm run test:workflow:ui

# با مرورگر visible (ببینی چی داره میشه)
npm run test:workflow:headed

# با debug mode
npm run test:workflow:debug
```

### با Selenium

```bash
cd selenium-tests
pip install -r requirements.txt
python complete-workflow-selenium.py
```

---

## 📊 مقایسه Playwright vs Selenium

| ویژگی | Playwright | Selenium |
|-------|-----------|----------|
| **سرعت** | ⚡⚡⚡ خیلی سریع | ⚡⚡ متوسط |
| **پایداری** | 🟢 عالی | 🟡 خوب |
| **UI Debug** | ✅ دارد | ❌ ندارد |
| **گزارش‌دهی** | 📊 کامل + اسکرین‌شات | 📄 ساده |
| **یادگیری** | 🎓 آسان | 🎓 آسان |
| **پشتیبانی مرورگر** | Chrome, Firefox, Safari, Edge | همه مرورگرها |
| **زبان** | JavaScript/TypeScript | Python, Java, C#, ... |
| **CI/CD** | 🚀 بهینه شده | ✅ خوب |

---

## 🎬 مراحل تست

### مرحله 1️⃣: باز کردن UI
```
🌐 لود http://127.0.0.1:8003
⏳ منتظر لود شدن root element
✅ UI آماده است
```

### مرحله 2️⃣: کلیک روی "پروژه جدید"
```
🔍 جستجو برای دکمه: پروژه جدید، New Project، Create Project
🖱️ کلیک روی دکمه
✅ فرم ایجاد پروژه باز شد
```

### مرحله 3️⃣: وارد کردن نام پروژه
```
📝 نام: test-react-project-1234567890
✅ نام وارد شد
```

### مرحله 4️⃣: انتخاب React
```
⚛️ کلیک روی React
✅ فریمورک انتخاب شد
```

گزینه‌های دیگر:
- Vue.js
- Next.js  
- Angular
- Svelte
- Node.js

### مرحله 5️⃣: تنظیم مسیر
```
📂 مسیر: C:\Users\Administrator\Desktop\test-react-project-1234567890
✅ مسیر ست شد
```

### مرحله 6️⃣: فعال‌سازی Repository
```
☑️ چک کردن "ایجاد مخزن"
✅ Repository فعال شد
```

### مرحله 7️⃣: ثبت پروژه
```
🖱️ کلیک روی "ایجاد"
⏳ در حال ساخت پروژه...
✅ پروژه ساخته شد
```

### مرحله 8️⃣: ایجاد Task
```
➕ کلیک روی "تسک جدید"
📝 شرح: Create a simple React component with counter functionality
✅ Task ایجاد شد
```

### مرحله 9️⃣: اجرای Task
```
▶️ کلیک روی "اجرا"
⏳ Task در حال اجرا...
✅ Task تکمیل شد
```

### مرحله 🔟: بررسی نهایی
```
📸 اسکرین‌شات نهایی
✅ تست موفق بود! 🎉
```

---

## 🎯 ویژگی‌های تست

### ✅ Playwright Test

**مزایا:**
- 🎭 UI Mode برای debug
- 📸 اسکرین‌شات خودکار
- 📊 گزارش HTML کامل
- ⚡ خیلی سریع
- 🔄 Retry خودکار
- 📝 لاگ‌های جامع

**نحوه اجرا:**
```bash
npm run test:workflow:ui    # بهترین روش برای اولین بار
```

### ✅ Selenium Test

**مزایا:**
- 🐍 Python native
- 👴 قدیمی و پایدار
- 📚 مستندات زیاد
- 🌍 پشتیبانی گسترده
- 🔧 کاستومایز آسان

**نحوه اجرا:**
```bash
python selenium-tests/complete-workflow-selenium.py
```

---

## 📸 اسکرین‌شات‌ها

بعد از اجرای تست، اسکرین‌شات‌ها در:
```
taskloomtest/test-results/
├── complete-workflow-final.png      (Playwright)
├── selenium-workflow-final.png      (Selenium)
└── selenium-error-*.png             (در صورت خطا)
```

---

## ⚙️ تنظیمات

### تغییر فریمورک

می‌تونی فریمورک رو در کد تغییر بدی:

**Playwright:**
```javascript
// در فایل complete-workflow.spec.js
// خط 54: جستجو برای 'React' رو به 'Vue' تغییر بده
const reactSelectors = [
  'button:has-text("Vue")',  // به جای React
  ...
];
```

**Selenium:**
```python
# در فایل complete-workflow-selenium.py
# خط 143: متد step_4_select_react رو به step_4_select_vue تغییر بده
react_selectors = [
    (By.XPATH, "//button[contains(text(), 'Vue')]"),  # به جای React
    ...
]
```

### تغییر مسیر پروژه

**Playwright:**
```javascript
const projectPath = `D:\\MyProjects\\${projectName}`;  // مسیر دلخواه
```

**Selenium:**
```python
self.project_path = f"D:\\MyProjects\\{self.project_name}"  # مسیر دلخواه
```

---

## 🐛 عیب‌یابی

### مشکل: Backend در حال اجرا نیست

**راه‌حل:**
```bash
# در terminal جدا
cd c:\taskloom
python main.py --no-browser
```

### مشکل: Element پیدا نمی‌شه

**راه‌حل:**
```bash
# با UI mode debug کن
npm run test:workflow:ui

# یا با headed mode ببین
npm run test:workflow:headed
```

### مشکل: تست خیلی طول می‌کشه

**راه‌حل:**
- افزایش timeout در `playwright.config.js`
- کم کردن `waitForTimeout` ها
- چک کردن سرعت اینترنت

### مشکل: مرورگر باز نمی‌شه (Selenium)

**راه‌حل:**
```bash
pip install webdriver-manager
```

---

## 📊 نتایج و گزارش‌ها

### Playwright

بعد از اجرا:
```bash
npm run test:report    # باز کردن گزارش HTML
```

گزارش شامل:
- ✅ تعداد تست‌های موفق/ناموفق
- 📸 اسکرین‌شات‌ها
- 📝 لاگ‌های کامل
- ⏱️ زمان اجرا
- 🎥 Video (اگه فعال باشه)

### Selenium

خروجی در console:
```
📌 مرحله 1: باز کردن TaskLoom UI
✅ UI با موفقیت لود شد
...
🎉 تست Complete Workflow با موفقیت تکمیل شد!
```

---

## 🎓 آموزش گام به گام

### برای مبتدی‌ها

1. **نصب**
```bash
cd tests/browser
npm install
```

2. **اجرا با UI Mode (پیشنهادی)**
```bash
npm run test:workflow:ui
```

3. **تماشای مرورگر**
```bash
npm run test:workflow:headed
```

4. **دیدن گزارش**
```bash
npm run test:report
```

### برای حرفه‌ای‌ها

```bash
# اجرای سریع
npm run test:workflow

# اجرای همه تست‌ها با workflow
npm test

# Debug خطاها
npm run test:workflow:debug
```

---

## 🔧 کاستومایزیشن

### افزودن مرحله جدید

**Playwright:**
```javascript
test('should do something custom', async ({ page }) => {
  await page.goto('/');
  // کد خودت
});
```

**Selenium:**
```python
def step_13_custom(self):
    """مرحله سفارشی"""
    print("📌 مرحله 13: کار سفارشی")
    # کد خودت
```

---

## 📚 مثال‌های بیشتر

### تست چند پروژه همزمان

```javascript
test('should create multiple projects', async ({ page }) => {
  const frameworks = ['React', 'Vue', 'Next.js'];
  
  for (const framework of frameworks) {
    // ایجاد پروژه با هر فریمورک
  }
});
```

### تست با تنظیمات مختلف

```javascript
test('should create project with custom settings', async ({ page }) => {
  // با TypeScript
  // با ESLint
  // با Testing Library
  // و...
});
```

---

## 🎯 نکات مهم

1. ✅ **همیشه backend رو اول اجرا کن**
2. ✅ **از UI mode برای debug استفاده کن**
3. ✅ **گزارش‌ها رو مرور کن**
4. ✅ **اسکرین‌شات‌ها رو نگه دار**
5. ✅ **timeout ها رو تنظیم کن**

---

## 🚀 CI/CD

### GitHub Actions

```yaml
- name: Run Workflow Test
  run: |
    npm run test:workflow
```

### GitLab CI

```yaml
workflow-test:
  script:
    - npm run test:workflow
```

---

## 📞 پشتیبانی

اگه مشکلی داشتی:

1. **مستندات رو بخون**: `README.md`
2. **UI mode رو امتحان کن**: `npm run test:workflow:ui`
3. **لاگ‌ها رو چک کن**: در console
4. **اسکرین‌شات‌ها رو ببین**: در `test-results/`

---

## 🎉 موفق باشی!

با این تست می‌تونی:
- ✅ کل workflow TaskLoom رو تست کنی
- ✅ از صحت کار اپ مطمئن بشی
- ✅ Regression تست داشته باشی
- ✅ توی CI/CD integrate کنی
- ✅ با اطمینان deploy کنی

**Happy Testing! 🎭**
