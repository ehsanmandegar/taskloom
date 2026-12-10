# ✅ تست Complete Workflow برای TaskLoom - آماده شد! 🎉

## 🎯 چی ساخته شد؟

یک تست End-to-End کامل که **تمام workflow TaskLoom** رو تست می‌کنه:

```
UI باز می‌شه → پروژه جدید می‌سازه → React انتخاب می‌کنه → 
مسیر ست می‌کنه → Repo می‌سازه → Task ایجاد می‌کنه → 
Task رو اجرا می‌کنه → پیشرفت رو دنبال می‌کنه → تایید می‌کنه ✅
```

---

## 📁 فایل‌های جدید

### 1️⃣ تست Playwright (پیشنهادی)
```
taskloomtest/tests/complete-workflow.spec.js
```

**ویژگی‌ها:**
- ✅ 3 تست کامل
- ✅ پشتیبانی از React, Vue, Next.js, Angular و...
- ✅ تست validation مسیر
- ✅ لاگ‌های کامل فارسی
- ✅ اسکرین‌شات خودکار
- ✅ گزارش HTML جامع

### 2️⃣ تست Selenium (Python)
```
taskloomtest/selenium-tests/complete-workflow-selenium.py
```

**ویژگی‌ها:**
- ✅ کد Python تمیز
- ✅ کلاس‌بندی شده
- ✅ لاگ‌های فارسی گام به گام
- ✅ مدیریت خطا
- ✅ اسکرین‌شات در صورت خطا
- ✅ قابل کاستومایز

### 3️⃣ مستندات
```
taskloomtest/WORKFLOW_TEST_GUIDE_FA.md           # راهنمای کامل فارسی
taskloomtest/selenium-tests/README_SELENIUM.md   # راهنمای Selenium
taskloomtest/selenium-tests/requirements.txt     # وابستگی‌های Python
```

---

## 🚀 نحوه اجرا

### روش 1: Playwright (سریع و قدرتمند)

```bash
cd taskloomtest

# با UI برای دیدن جریان کار (پیشنهادی!)
npm run test:workflow:ui

# با مرورگر visible
npm run test:workflow:headed

# اجرای سریع
npm run test:workflow

# Debug mode
npm run test:workflow:debug
```

### روش 2: Selenium (Python)

```bash
cd taskloomtest/selenium-tests

# نصب وابستگی‌ها (فقط یکبار)
pip install -r requirements.txt

# اجرای تست
python complete-workflow-selenium.py
```

---

## 📊 مقایسه Playwright vs Selenium

| ویژگی | Playwright | Selenium |
|-------|-----------|----------|
| **سرعت** | ⚡⚡⚡ خیلی سریع | ⚡⚡ متوسط |
| **UI Debug** | ✅ دارد (عالیه!) | ❌ ندارد |
| **گزارش** | 📊 HTML کامل | 📄 Console |
| **یادگیری** | 🎓 آسان | 🎓 آسان |
| **زبان** | JavaScript | Python |
| **پیشنهاد** | 🌟🌟🌟🌟🌟 | 🌟🌟🌟🌟 |

**نتیجه: Playwright برای اکثر موارد بهتره، ولی Selenium هم عالیه!**

---

## 🎬 تست چیکار می‌کنه؟

### مراحل دقیق:

```
1️⃣  باز کردن http://127.0.0.1:8003
2️⃣  کلیک روی "پروژه جدید" یا "New Project"
3️⃣  وارد کردن نام پروژه (مثلا: test-react-project-1702345678)
4️⃣  انتخاب فریمورک React (یا Vue, Next.js, Angular و...)
5️⃣  تنظیم مسیر پروژه (C:\Users\Administrator\Desktop\...)
6️⃣  فعال کردن "ایجاد مخزن" (Create Repository)
7️⃣  کلیک روی "ایجاد" یا "Create"
8️⃣  منتظر ماندن تا پروژه ساخته بشه
9️⃣  کلیک روی "تسک جدید" یا "New Task"
🔟  وارد کردن شرح تسک
1️⃣1️⃣  کلیک روی "اجرا" یا "Execute"
1️⃣2️⃣  مانیتور کردن پیشرفت
1️⃣3️⃣  اسکرین‌شات نهایی و تایید ✅
```

---

## 🎯 ویژگی‌های خاص

### ✨ هوشمند

تست **خودش** المنت‌ها رو پیدا می‌کنه:
- ✅ فارسی: "پروژه جدید", "ایجاد", "اجرا"
- ✅ انگلیسی: "New Project", "Create", "Execute"
- ✅ با چندین selector مختلف
- ✅ اگه یکی پیدا نشد، بقیه رو امتحان می‌کنه

### 📸 اسکرین‌شات

- ✅ Playwright: اسکرین‌شات خودکار در `test-results/`
- ✅ Selenium: `selenium-workflow-final.png`
- ✅ در صورت خطا: `selenium-error-*.png`

### 📝 لاگ‌های جامع

```
📌 مرحله 1: باز کردن TaskLoom UI
✅ UI با موفقیت لود شد: http://127.0.0.1:8003

📌 مرحله 2: یافتن دکمه ایجاد پروژه
✅ کلیک روی دکمه پروژه: //button[contains(text(), 'New Project')]

📌 مرحله 3: وارد کردن نام پروژه
✅ نام پروژه وارد شد: test-react-project-1702345678
...
🎉 تست Complete Workflow با موفقیت تکمیل شد!
```

---

## 🔧 کاستومایزیشن

### تغییر فریمورک

**می‌خوای Vue تست کنی؟**

**Playwright:**
```javascript
// خط 54 در complete-workflow.spec.js
const reactSelectors = [
  'button:has-text("Vue")',  // 👈 اینجا رو عوض کن
  'div:has-text("Vue")',
  ...
];
```

**Selenium:**
```python
# خط 143 در complete-workflow-selenium.py
react_selectors = [
    (By.XPATH, "//button[contains(text(), 'Vue')]"),  # 👈 اینجا رو عوض کن
    ...
]
```

### تغییر مسیر پروژه

**Playwright:**
```javascript
const projectPath = `D:\\MyProjects\\${projectName}`;  // 👈 مسیر دلخواه
```

**Selenium:**
```python
self.project_path = f"D:\\MyProjects\\{self.project_name}"  # 👈 مسیر دلخواه
```

### تغییر شرح Task

**Playwright:**
```javascript
const taskDescription = 'شرح دلخواهت';  // 👈 هر چی بخوای
```

**Selenium:**
```python
self.task_description = "شرح دلخواهت"  # 👈 هر چی بخوای
```

---

## 🎓 مثال‌های کاربردی

### تست چندین فریمورک

```javascript
// در Playwright
const frameworks = ['React', 'Vue', 'Next.js', 'Angular'];

for (const framework of frameworks) {
  // تست هر کدوم
}
```

### تست با تنظیمات مختلف

```javascript
test('با TypeScript', async ({ page }) => {
  // فعال کردن TypeScript checkbox
});

test('با ESLint', async ({ page }) => {
  // فعال کردن ESLint checkbox
});
```

---

## 🐛 عیب‌یابی

### ❌ خطا: Backend در حال اجرا نیست

**راه‌حل:**
```bash
# در terminal جدا
cd c:\taskloom
python main.py --no-browser
```

### ❌ خطا: Element پیدا نمی‌شه

**راه‌حل:**
```bash
# با UI mode debug کن (عالیه!)
npm run test:workflow:ui

# یا با headed mode ببین چی میشه
npm run test:workflow:headed
```

### ❌ خطا: Timeout

**راه‌حل:**
1. افزایش timeout در `playwright.config.js`
2. چک کن backend درست کار می‌کنه
3. سرعت اینترنت رو چک کن

### ❌ خطا: Driver not found (Selenium)

**راه‌حل:**
```bash
pip install webdriver-manager
```

---

## 📸 نتایج

### Playwright

بعد از اجرا:
```bash
npm run test:report
```

می‌بینی:
- ✅ گزارش HTML زیبا
- 📸 اسکرین‌شات‌های هر مرحله
- 📊 نمودارها و آمار
- ⏱️ زمان اجرای هر تست
- 🎥 ویدیو (اگه فعال باشه)

### Selenium

خروجی در console:
```
╔═══════════════════════════════════════════════════════════╗
║   TaskLoom Complete Workflow Test با Selenium            ║
╚═══════════════════════════════════════════════════════════╝

🎬 شروع تست Complete Workflow TaskLoom
...
🎉 تست Complete Workflow با موفقیت تکمیل شد!
```

---

## 🎯 فایل‌های ایجاد شده

```
taskloomtest/
├── tests/
│   └── complete-workflow.spec.js       ⭐ تست Playwright اصلی
├── selenium-tests/
│   ├── complete-workflow-selenium.py   ⭐ تست Selenium اصلی
│   ├── README_SELENIUM.md              📚 راهنمای Selenium
│   └── requirements.txt                📦 وابستگی‌های Python
├── WORKFLOW_TEST_GUIDE_FA.md           📖 راهنمای کامل فارسی
└── package.json                        (اضافه شد: test:workflow)
```

---

## 🎨 مثال اجرا

### با Playwright UI Mode (پیشنهادی!)

```bash
cd taskloomtest
npm run test:workflow:ui
```

**می‌بینی:**
1. 🎭 UI مخصوص Playwright باز میشه
2. ▶️ می‌تونی تست رو step by step ببینی
3. 🔍 روی هر مرحله کلیک کنی و ببینی چی شد
4. 📸 اسکرین‌شات هر مرحله رو ببینی
5. 🐛 اگه خطا بود، دقیقا کجا بوده رو ببینی

**این بهترین راهه! 🌟**

### با Selenium

```bash
cd taskloomtest/selenium-tests
python complete-workflow-selenium.py
```

**می‌بینی:**
1. 🌐 Edge باز میشه
2. 🤖 خودکار کارها رو انجام میده
3. 📝 لاگ‌ها رو در console می‌بینی
4. 📸 در پایان اسکرین‌شات میگیره
5. ✅ نتیجه رو نشون میده

---

## 🎁 بونوس: تست‌های اضافه

در فایل Playwright سه تست داریم:

### تست 1: Complete Workflow
```javascript
test('should create a new React project, setup path, create repo, and execute task')
```
تست کامل از اول تا آخر

### تست 2: Multiple Frameworks
```javascript
test('should handle multiple framework options (React, Vue, Next.js)')
```
چک می‌کنه همه فریمورک‌ها در دسترسن

### تست 3: Path Validation
```javascript
test('should validate project path input')
```
تست اعتبارسنجی مسیر

---

## 🚀 آماده برای اجرا!

### چک‌لیست نهایی:

- ✅ فایل‌ها ساخته شدن
- ✅ مستندات کامله
- ✅ Playwright آمادست
- ✅ Selenium آمادست
- ✅ راهنماها به فارسی و انگلیسی
- ✅ مثال‌ها و کاستومایزیشن

### اولین اجرا:

```bash
# مطمئن شو backend در حال اجراست
cd c:\taskloom
python main.py --no-browser

# در terminal جدید
cd taskloomtest
npm run test:workflow:ui    # 👈 شروع اینجا! بهترینه!
```

---

## 🎉 نتیجه‌گیری

حالا می‌تونی:

✅ **تست کامل workflow** - از اول تا آخر  
✅ **با هر فریمورک** - React, Vue, Next.js, Angular و...  
✅ **با Playwright یا Selenium** - هر کدوم که دوست داری  
✅ **Debug آسان** - با UI mode عالی  
✅ **گزارش‌های جامع** - با اسکرین‌شات  
✅ **کاستومایز کامل** - هر چی بخوای عوض کن  
✅ **لاگ‌های فارسی** - بفهمی چی داره میشه  
✅ **آماده برای CI/CD** - توی pipeline بذار  

---

## 📞 کمک و پشتیبانی

اگه سوالی داشتی:

1. **راهنماها رو بخون:**
   - `WORKFLOW_TEST_GUIDE_FA.md` - راهنمای کامل فارسی
   - `selenium-tests/README_SELENIUM.md` - راهنمای Selenium

2. **UI Mode رو امتحان کن:**
   ```bash
   npm run test:workflow:ui
   ```

3. **لاگ‌ها رو بخون:**
   - همه چیز توضیح داده شده

4. **اسکرین‌شات‌ها رو ببین:**
   - در `test-results/`

---

## 🎯 بهترین روش

```bash
# 1. Backend رو اجرا کن
python main.py --no-browser

# 2. UI mode رو باز کن (در terminal جدید)
cd taskloomtest
npm run test:workflow:ui

# 3. تست رو اجرا کن و تماشا کن! 🎬
# 4. بعدش گزارش رو ببین
npm run test:report
```

---

**موفق باشی! 🚀**

**Happy Testing! 🎭**
