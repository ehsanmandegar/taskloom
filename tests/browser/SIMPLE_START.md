# 🚀 راه‌اندازی خیلی ساده TaskLoom Test

## 🎯 فقط یک دستور!

```bash
cd tests/browser
npm run test:real
```

**همین!** دیگه کاری نداری! 🎉

---

## 🤔 چرا؟

چون Playwright خودش `-TASKLOOM.bat` رو اجرا می‌کنه!

### قبلاً باید این کارها رو می‌کردی:
```bash
# Terminal 1
python main.py --no-browser

# Terminal 2  
cd tests/browser
npm run test:real
```

### الان فقط یک خط:
```bash
cd tests/browser
npm run test:real
```

---

## 🎬 چی اتفاق می‌افته؟

وقتی `npm run test:real` رو می‌زنی:

### 1️⃣ Playwright خودکار `-TASKLOOM.bat` رو اجرا می‌کنه
```
✅ چک می‌کنه Python نصبه
✅ چک می‌کنه npm نصبه
✅ چک می‌کنه Ollama در حال اجراست
✅ node_modules رو نصب می‌کنه (اگه نباشه)
✅ Frontend رو build می‌کنه
✅ Backend رو اجرا می‌کنه روی http://127.0.0.1:8003
```

### 2️⃣ بعد تست شروع میشه
```
✅ مرورگر باز میشه
✅ سایت رو باز می‌کنه
✅ مثل یک کاربر واقعی کار می‌کنه
✅ پروژه می‌سازه
✅ تسک اجرا می‌کنه
✅ 13 تا عکس می‌گیره
```

---

## 💡 مزایا

### روش قدیمی (دستی):
```bash
# Terminal 1
python main.py --no-browser   # ❌ دستی

# Terminal 2
cd tests/browser
npm run test:real             # ✅ تست
```

**مشکلات:**
- ❌ باید 2 تا terminal باز کنی
- ❌ باید اول backend رو اجرا کنی
- ❌ اگه فراموش کنی، تست fail میشه
- ❌ باید خودت frontend رو build کنی

### روش جدید (خودکار):
```bash
cd tests/browser
npm run test:real             # ✅ همه چیز!
```

**مزایا:**
- ✅ فقط یک دستور
- ✅ فقط یک terminal
- ✅ خودکار همه چیز رو اجرا می‌کنه
- ✅ مثل یک کاربر واقعی!

---

## 🎯 دقیقاً مثل کاربر واقعی!

یک کاربر واقعی چیکار می‌کنه؟

```bash
# فقط:
.\TASKLOOM.bat
```

تست ما هم همینطور:
```bash
# Playwright خودش -TASKLOOM.bat رو اجرا می‌کنه
npm run test:real
```

**این همون چیزیه که می‌خواستی! 🎉**

---

## 📋 تست چیکار می‌کنه؟

```
1. TASKLOOM.bat اجرا میشه (خودکار)
   ├─ Python چک میشه
   ├─ npm چک میشه
   ├─ Ollama چک میشه
   ├─ node_modules نصب میشه
   ├─ Frontend build میشه
   └─ Backend اجرا میشه

2. مرورگر باز میشه (می‌بینیش!)
   ├─ سایت رو باز می‌کنه
   ├─ دکمه "پروژه جدید" رو پیدا می‌کنه
   ├─ کلیک می‌کنه
   ├─ نام پروژه رو تایپ می‌کنه (حرف به حرف!)
   ├─ React رو انتخاب می‌کنه
   ├─ مسیر رو می‌نویسه
   ├─ Checkbox رو تیک می‌زنه
   ├─ دکمه ایجاد رو می‌زنه
   ├─ تسک جدید می‌سازه
   ├─ شرح رو می‌نویسه
   ├─ اجرا می‌کنه
   └─ 13 تا عکس می‌گیره

3. نتایج
   ├─ screenshots/ → 13 تا عکس
   ├─ test-results/ → ویدیو و گزارش
   └─ console → لاگ‌های فارسی
```

---

## 🎮 دستورات

### اجرای ساده
```bash
cd tests/browser
npm run test:real
```

### اجرای کند (timeout بیشتر)
```bash
npm run test:real:slow
```

### اجرای همه تست‌ها
```bash
npm test
```

---

## 🔥 مثال کامل

```bash
# 1. برو تو پوشه تست
cd c:\taskloom\taskloomtest

# 2. فقط این دستور!
npm run test:real

# حالا تماشا کن:
# ✅ -TASKLOOM.bat اجرا میشه (خودکار)
# ✅ Backend اجرا میشه (خودکار)  
# ✅ مرورگر باز میشه (می‌بینیش!)
# ✅ تست اجرا میشه (تماشا کن!)
# ✅ عکس‌ها گرفته میشن (13 تا!)

# 3. نتایج رو ببین
dir screenshots       # 13 تا عکس
npm run test:report   # گزارش HTML
```

---

## ⚡ نکات مهم

### 1. اولین بار کندتره
اولین بار که اجرا می‌کنی:
- node_modules نصب میشه
- Frontend build میشه
- کمی طول می‌کشه (2-3 دقیقه)

### 2. دفعات بعدی سریعه
دفعات بعدی:
- از node_modules و build استفاده می‌کنه
- خیلی سریع‌تر (30 ثانیه)

### 3. اگه backend از قبل در حال اجرا بود
اگه قبلاً `-TASKLOOM.bat` رو زده بودی:
- Playwright از همون استفاده می‌کنه
- دوباره اجرا نمی‌کنه

---

## 🎯 تفاوت اصلی

### قبل از تغییر:
```javascript
// playwright.config.js
webServer: {
  command: 'python main.py --no-browser',  // ❌ فقط backend
  ...
}
```

**مشکل:** باید دستی frontend رو build کنی!

### بعد از تغییر:
```javascript
// playwright.config.js
webServer: {
  command: '-TASKLOOM.bat',  // ✅ همه چیز!
  ...
}
```

**عالی:** دقیقاً مثل یک کاربر واقعی! `-TASKLOOM.bat` رو اجرا می‌کنه!

---

## 🎉 نتیجه

**الان تست دقیقاً مثل یک کاربر واقعی کار می‌کنه:**

```
کاربر واقعی:  .\TASKLOOM.bat
تست ما:       npm run test:real (که خودش TASKLOOM.bat رو اجرا می‌کنه!)
```

**این همون چیزیه که می‌خواستی! 🎉🎬**

---

## 🚀 الان اجرا کن!

```bash
cd c:\taskloom\taskloomtest
npm run test:real
```

**تماشا کن! 🍿**
