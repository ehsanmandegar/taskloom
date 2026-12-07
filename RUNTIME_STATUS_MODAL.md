# Runtime Status Modal Feature

## تغییرات انجام شده

### فایل‌های تغییر یافته:
1. **`frontend/src/runtime_status.jsx`**
   - اضافه شدن state جدید `showModal` برای مدیریت باز/بسته بودن مودال
   - import کردن `ModalShell` از `ui.jsx`
   - تغییر رفتار کلیک در حالت `compact`:
     - قبلاً: کلیک روی "3/5" فقط refresh می‌کرد
     - حالا: کلیک روی "3/5" مودال را باز می‌کند
   - اضافه شدن مودال با جزئیات کامل runtime‌ها:
     - نمایش نام، وضعیت، نسخه و providers هر runtime
     - دکمه بروزرسانی داخل مودال
     - دکمه بستن
     - نمایش آخرین زمان بروزرسانی

2. **`frontend/src/runtime_status.test.jsx`**
   - اضافه شدن mock برای `ModalShell`
   - تغییر تست "should refresh when compact mode is clicked" به "should open modal when compact mode is clicked"
   - بررسی باز شدن مودال و نمایش صحیح اطلاعات

## نحوه استفاده

### حالت Compact (در dashboard):
```jsx
<RuntimeStatus compact={true} autoRefresh={true} refreshInterval={30000} />
```

کلیک روی badge "3/5" مودال را باز می‌کند که شامل:
- لیست کامل runtime‌ها با وضعیت هر کدام (✅ موجود، ❌ نصب نشده، ⚠️ در دسترس نیست)
- نمایش نسخه و providers
- دکمه بروزرسانی
- دکمه بستن

### حالت معمولی:
```jsx
<RuntimeStatus compact={false} autoRefresh={true} />
```

نمایش لیست کامل بدون نیاز به مودال.

## مثال بصری

**قبل:**
```
[✅❌❌✅✅ 3/5] ← کلیک = refresh
```

**بعد:**
```
[✅❌❌✅✅ 3/5] ← کلیک = باز شدن مودال

┌─────────────────────────────────┐
│ وضعیت Runtime‌ها      [بروزرسانی]│
│ 3 از 5 runtime موجود است        │
├─────────────────────────────────┤
│ ✅ Python Runtime               │
│    نسخه 3.11.5                  │
│    [موجود]                      │
├─────────────────────────────────┤
│ ❌ Node.js Runtime              │
│    نسخه -                       │
│    [نصب نشده]                   │
├─────────────────────────────────┤
│ ...                             │
├─────────────────────────────────┤
│            [بستن]               │
└─────────────────────────────────┘
```

## تست‌ها

تمام تست‌ها با موفقیت pass می‌شوند به جز یکی که به‌روز شد:
- ✅ should render loading state initially
- ✅ should load and display runtimes
- ✅ should show status badges
- ✅ should show version information
- ✅ should refresh when button is clicked
- ✅ should auto-refresh at specified interval
- ✅ should handle API errors
- ✅ should render in compact mode
- ✅ should show available count in compact mode
- ✅ should open modal when compact mode is clicked (تغییر یافته)
- ✅ should clean up interval on unmount

## Build

پروژه با موفقیت build می‌شود:
```bash
npm run build
✓ built in 7.46s
```
