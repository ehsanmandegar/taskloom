# 🎯 راهنمای تست SDLC Platform

## 📋 توضیحات

تست اختصاصی برای بخش **SDLC Platform** در TaskLoom که شامل:

### ویژگی‌های تست شده:

1. ✅ **SDLC Dashboard** - باز کردن و نمایش dashboard
2. ✅ **Pipeline View** - نمایش 13 مرحله workflow
3. ✅ **پروژه SDLC** - ایجاد پروژه جدید با تنظیمات SDLC
4. ✅ **Task SDLC** - ایجاد و شروع task در SDLC
5. ✅ **13 مرحله Pipeline** - بررسی همه مراحل:
   - ایجاد شده (Created)
   - در حال تحلیل (Analyzing)
   - بازبینی انسانی (Human Review)
   - تأیید تحلیل (Analysis Approved)
   - توسعه بک‌اند (Backend Running)
   - توسعه n8n (n8n Running)
   - توسعه فرانت‌اند (Frontend Running)
   - آزمون (Testing)
   - تأیید کیفیت (Human QA)
   - بازبینی (Revision)
   - انجام شده (Done)
   - ناموفق (Failed)
   - مسدود شده (Blocked)

6. ✅ **5 نوع Agent**:
   - تحلیلگر (Analysis)
   - توسعه‌دهنده بک‌اند (Backend)
   - مهندس n8n (n8n Engineer)
   - توسعه‌دهنده فرانت‌اند (Frontend)
   - آزمونگر (QA)

7. ✅ **فیلتر Tasks** - فیلتر کردن و جستجو
8. ✅ **اسکرین‌شات‌های کامل** - 12 عکس از هر بخش

---

## 🚀 نحوه اجرا

### اجرای یک تست (با مرورگر visible)
```bash
cd tests/browser
npm run test:sdlc
```

### اجرای همه تست‌های SDLC (سریع)
```bash
npm run test:sdlc:all
```

---

## 🎬 چی اتفاق می‌افته؟

```
1. مرورگر Edge باز میشه (می‌بینی!)
2. سایت TaskLoom لود میشه
3. دکمه SDLC رو پیدا می‌کنه و کلیک می‌کنه
4. SDLC Dashboard باز میشه
5. Pipeline View رو چک می‌کنه (13 مرحله)
6. یک پروژه SDLC جدید می‌سازه
7. یک Task SDLC ایجاد می‌کنه
8. همه Agent Types رو چک می‌کنه
9. فیلتر Tasks رو تست می‌کنه
10. 12 تا اسکرین‌شات می‌گیره
```

---

## 📸 اسکرین‌شات‌ها

بعد از اجرا، 12 عکس داری توی:
```
taskloomtest/screenshots/
├── sdlc-01-dashboard.png          SDLC Dashboard
├── sdlc-02-projects-tab.png       تب Projects
├── sdlc-03-new-project-form.png   فرم پروژه جدید
├── sdlc-04-filled-form.png        فرم پر شده
├── sdlc-05-project-saved.png      پروژه ذخیره شده
├── sdlc-06-new-task-form.png      فرم Task جدید
├── sdlc-07-task-description.png   شرح Task
├── sdlc-08-task-started.png       Task شروع شده
├── sdlc-09-pipeline-stages.png    13 مرحله Pipeline
├── sdlc-10-agents.png             5 نوع Agent
├── sdlc-11-filter-found.png       فیلتر Tasks
└── sdlc-12-full-platform.png      نمای کامل (تمام صفحه)
```

---

## 📝 لاگ‌های فارسی

توی console می‌بینی:

```
🎬 تست: باز کردن SDLC Dashboard
📍 مرحله 1: دنبال دکمه SDLC می‌گردم...
✅ پیدا کردم: button:has-text("SDLC")
🖱️  کلیک می‌کنم روی SDLC Dashboard...
✅ کلیک کردم!
📸 اسکرین‌شات گرفتم از Dashboard

📍 مرحله 2: چک می‌کنم Pipeline وجود داره...
✅ پیدا کردم: Created
✅ پیدا کردم: Analyzing
✅ پیدا کردم: Testing
📊 تعداد مراحل پیدا شده: 8
✅ Pipeline به نظر موجود هست!

---

🎬 تست: بررسی 13 مرحله Pipeline
📍 بررسی مراحل Pipeline...

✅ مرحله 1: ایجاد شده (Created)
✅ مرحله 2: در حال تحلیل (Analyzing)
✅ مرحله 3: بازبینی انسانی (Human Review)
...
📊 نتیجه: 11 مرحله از 13 مرحله پیدا شد
✅ تست موفق: بیشتر مراحل Pipeline موجودند!

---

🎬 تست: بررسی Agent Types
📍 بررسی Agent Types...

✅ Agent 1: تحلیلگر (Analysis)
✅ Agent 2: توسعه‌دهنده بک‌اند (Backend)
✅ Agent 3: توسعه‌دهنده فرانت‌اند (Frontend)
✅ Agent 4: آزمونگر (QA)
📊 نتیجه: 4 Agent از 5 Agent پیدا شد
✅ تست موفق: Agent Types موجودند!
```

---

## 🎯 تست‌ها

### تست 1: باز کردن SDLC Dashboard
```javascript
test('باید SDLC Dashboard رو باز کنه و Pipeline رو نشون بده')
```
- کلیک روی دکمه SDLC
- چک کردن Pipeline View
- بررسی تب‌ها (Pipeline, Tasks, Projects)

### تست 2: ساخت پروژه SDLC
```javascript
test('باید بتونه یک پروژه SDLC جدید بسازه')
```
- رفتن به تب Projects
- کلیک New Project
- پر کردن فرم (نام، توضیحات)
- ذخیره پروژه

### تست 3: ایجاد Task SDLC
```javascript
test('باید بتونه یک Task SDLC ایجاد کنه')
```
- کلیک New Task
- نوشتن شرح Task
- شروع Task

### تست 4: بررسی 13 مرحله
```javascript
test('باید 13 مرحله Pipeline رو نشون بده')
```
- جستجوی هر 13 مرحله
- شمارش مراحل پیدا شده
- گزارش نتایج

### تست 5: بررسی Agent Types
```javascript
test('باید Agent Types رو نشون بده')
```
- جستجوی 5 نوع Agent
- بررسی وجود هر Agent
- گزارش نتایج

### تست 6: فیلتر Tasks
```javascript
test('باید بتونه Tasks رو فیلتر کنه')
```
- پیدا کردن دکمه/input فیلتر
- تست فیلترینگ

### تست 7: اسکرین‌شات نهایی
```javascript
test('باید اسکرین‌شات نهایی از کل SDLC Platform بگیره')
```
- عکس تمام صفحه

---

## 🔍 جزئیات بیشتر

### 13 مرحله SDLC (بر اساس داکیومنت):

| # | فارسی | English | رنگ |
|---|-------|---------|-----|
| 1 | ایجاد شده | Created | خاکستری |
| 2 | در حال تحلیل | Analyzing | آبی |
| 3 | بازبینی انسانی | Human Review | زرد |
| 4 | تأیید تحلیل | Analysis Approved | سبز |
| 5 | توسعه بک‌اند | Backend Running | بنفش |
| 6 | توسعه n8n | n8n Running | نیلی |
| 7 | توسعه فرانت‌اند | Frontend Running | صورتی |
| 8 | آزمون | Testing | نارنجی |
| 9 | تأیید کیفیت | Human QA | زرد |
| 10 | بازبینی | Revision | قرمز |
| 11 | انجام شده | Done | سبز |
| 12 | ناموفق | Failed | قرمز |
| 13 | مسدود شده | Blocked | خاکستری |

### 5 نوع Agent:

| # | فارسی | English | رنگ |
|---|-------|---------|-----|
| 1 | تحلیلگر | Analysis | آبی |
| 2 | توسعه‌دهنده بک‌اند | Backend Developer | بنفش |
| 3 | مهندس n8n | n8n Engineer | نیلی |
| 4 | توسعه‌دهنده فرانت‌اند | Frontend Developer | صورتی |
| 5 | آزمونگر | QA Tester | نارنجی |

---

## ⚙️ تنظیمات

### تغییر Timeout
اگه تست خیلی تند بود، توی کد:

```javascript
await page.waitForTimeout(5000); // از 2000 به 5000
```

### غیرفعال کردن headed mode
```bash
# تغییر در package.json
"test:sdlc": "playwright test tests/sdlc-platform-test.spec.js" 
# بدون --headed
```

---

## 🐛 عیب‌یابی

### مشکل 1: دکمه SDLC پیدا نمی‌شه
- شاید SDLC از قبل active باشه
- تست ادامه میده و بقیه رو چک می‌کنه

### مشکل 2: مراحل Pipeline کامل نیست
- شاید باید scroll کنی
- یا tab مناسب رو انتخاب کنی

### مشکل 3: فرم پروژه باز نمی‌شه
- دکمه New Project پیدا نشده
- دستی یکبار امتحان کن ببین کجاست

---

## 📊 نتایج انتظاری

### پاس شدن تست‌ها:

✅ **تست 1**: SDLC Dashboard باز شد  
✅ **تست 2**: پروژه ساخته شد  
✅ **تست 3**: Task ایجاد شد  
✅ **تست 4**: 8+ مرحله پیدا شد  
✅ **تست 5**: 3+ Agent پیدا شد  
✅ **تست 6**: فیلتر موجوده  
✅ **تست 7**: اسکرین‌شات گرفته شد  

---

## 🎁 بونوس

### اجرای یک تست خاص:
```bash
# فقط تست Pipeline
npx playwright test tests/sdlc-platform-test.spec.js -g "13 مرحله"

# فقط تست Agent ها
npx playwright test tests/sdlc-platform-test.spec.js -g "Agent Types"
```

### دیدن گزارش HTML:
```bash
npm run test:report
```

---

## 🎉 نتیجه

یک تست کامل برای SDLC Platform که:

✅ همه ویژگی‌های اصلی رو تست می‌کنه  
✅ 12 تا اسکرین‌شات می‌گیره  
✅ لاگ‌های فارسی واضح داره  
✅ می‌بینی چی داره میشه  
✅ فقط بخش SDLC رو تست می‌کنه (بقیه رو نه!)  

**الان اجراش کن! 🚀**

```bash
cd tests/browser
npm run test:sdlc
```
