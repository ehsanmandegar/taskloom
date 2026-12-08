# TaskLoom Live UI - راهنمای استفاده

## 🎯 توضیحات

این یک رابط کاربری Terminal-based است که به صورت **زنده** workflow TaskLoom رو نمایش می‌ده، مثل یه بروزر ولی توی console!

## 🚀 نحوه استفاده

### 1. اطمینان از اجرای Backend

```powershell
cd backend
uvicorn app.main:app --reload
```

### 2. اجرای Live UI

```powershell
python taskloom_live_ui.py
```

## ⌨️ کلیدهای میانبر

- **`c`** - ایجاد پروژه جدید (AI-based)
- **`t`** - ایجاد تسک SDLC
- **`r`** - رفرش دستی
- **`q`** - خروج

## 🎮 دکمه‌ها

- **🆕 Create Project (AI)** - پروژه با AI flow
- **📝 Create Project (Manual)** - پروژه دستی (قریباً)
- **➕ Create Task** - ایجاد تسک SDLC
- **🔄 Refresh** - رفرش دستی

## 📋 بخش‌های UI

### 1. Project Section (بالا)
نمایش اطلاعات پروژه فعلی:
- Project ID
- Name
- Provider (Ollama/Codex/etc.)
- Model

### 2. Task Section (وسط)
نمایش وضعیت task فعلی:
- Task ID
- Title
- Status (done/running/failed/etc.)
- Current Stage
- Agent Results (وضعیت هر مرحله)

### 3. Actions (پایین)
دکمه‌های عملیات

### 4. Event Log (انتهای صفحه)
لاگ رویدادها با timestamp

## 🔄 Auto-Refresh

UI به صورت خودکار هر 5 ثانیه رفرش می‌شه و وضعیت جدید رو نمایش می‌ده!

## 🎨 رنگ‌ها و Emoji

### Status Colors
- ✅ **Green** - Done/Completed
- 🔄 **Cyan** - Running/In Progress
- ⏳ **Yellow** - Queued/Pending
- ❌ **Red** - Failed
- ❓ **Grey** - Unknown

### Stage Emoji
- 🔍 Analysis
- ⚙️ Backend Development
- 🎨 Frontend Development
- 🧪 QA/Testing

## 📝 مثال‌های استفاده

### سناریو 1: ایجاد پروژه و تسک با AI

1. اجرای UI: `python taskloom_live_ui.py`
2. فشردن `c` یا کلیک روی "Create Project (AI)"
3. صبر کنید تا پروژه ساخته بشه
4. فشردن `t` یا کلیک روی "Create Task"
5. مشاهده‌ی اجرای خودکار در real-time!

### سناریو 2: مانیتورینگ تسک موجود

اگه قبلاً task ساختید، می‌تونید با ویرایش کد، task_id رو set کنید و فقط مانیتور کنید.

## 🐛 Troubleshooting

### Backend در دسترس نیست
```
❌ Error: Connection refused
```
**راه حل:** Backend رو استارت کنید

### Ollama models پیدا نشدن
```
❌ No Ollama models available
```
**راه حل:** Ollama رو استارت کنید و مدل‌ها رو بررسی کنید:
```bash
ollama list
```

## 💡 نکات

1. **Performance:** UI lightweight است و CPU کمی مصرف می‌کنه
2. **Network:** فقط REST API استفاده می‌کنه (مثل Frontend)
3. **Real-time:** Auto-refresh هر 5 ثانیه (قابل تنظیم)
4. **Responsive:** با resize terminal سازگار است

## 🔮 قابلیت‌های آینده

- [ ] Manual project creation با form
- [ ] Task filtering و search
- [ ] Multiple tasks monitoring
- [ ] Export logs
- [ ] Custom themes
- [ ] WebSocket برای real-time updates

---

**Version:** 1.0
**Date:** December 7, 2026
