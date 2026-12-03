# راهنمای تبدیل فایل‌ها به سیستم i18n

## وضعیت فعلی

✅ **فایل‌های تبدیل‌شده (کامل):**
- `ui.jsx` - کامل شد
- `ui_tag.jsx` - کامل شد
- `sdlc_automation.jsx` - کامل شد
- `git_tasks.jsx` - کامل شد

⏳ **فایل‌های نیاز به تبدیل:**
- `dashboard.jsx` - 157 متن فارسی (85 یونیک)
- `ai_provider_config.jsx` - 76 متن فارسی (38 یونیک)
- `model_settings.jsx` - 182 متن فارسی (78 یونیک)
- `project_builder.jsx` - 106 متن فارسی (70 یونیک)
- `release_management.jsx` - 325 متن فارسی (132 یونیک) ⚠️ بزرگترین
- `sdlc_dashboard.jsx` - 735 متن فارسی (263 یونیک) ⚠️ خیلی بزرگ

## کلیدهای اضافه‌شده به i18n.ts

تمام کلیدهای مورد نیاز برای فایل‌های بالا به `i18n.ts` اضافه شده‌اند:

### دسته‌بندی کلیدها:
- **UI Dialog**: `dialog_*`
- **UI Tag**: `ui_tag_*`
- **SDLC Automation**: `timeline_*`, `server_error_*`
- **Git Tasks**: `git_tasks_*`
- **Dashboard**: `dashboard_*`
- **AI Provider Config**: `ai_config_*`, `ai_provider_*`, `ai_stage_*`
- **Model Settings**: `model_settings_*`
- **Project Builder**: `project_builder_*`
- **Release Management**: `release_*`
- **SDLC Dashboard**: `sdlc_*`

## چگونه یک فایل را تبدیل کنیم؟

### مرحله 1: Import کردن تابع t

```jsx
// قبل:
import React from 'react';

// بعد:
import React from 'react';
import { t } from './i18n';
```

### مرحله 2: جایگزینی متن‌های فارسی

#### نمونه 1: متن ساده در JSX

```jsx
// قبل:
<h1>مدیریت نسخه</h1>

// بعد:
<h1>{t('release_management_title')}</h1>
```

#### نمونه 2: متن با HTML

```jsx
// قبل:
<p>تسک‌های دارای برنچ <code dir="ltr">tasks/*</code> در پروژه</p>

// بعد:
<p dangerouslySetInnerHTML={{ __html: t('git_tasks_description') }}/>
```

#### نمونه 3: متن با متغیر (placeholder)

```jsx
// قبل:
<p>خطای سرور (${response.status})</p>

// بعد:
<p>{t('server_error_status').replace('{status}', response.status)}</p>
```

#### نمونه 4: متن در Attribute

```jsx
// قبل:
<button aria-label="به‌روزرسانی تسک‌های Git">

// بعد:
<button aria-label={t('git_tasks_refresh_aria')}>
```

#### نمونه 5: متن در Default Value

```jsx
// قبل:
function MyComponent({title = 'تأیید'}) {

// بعد:
function MyComponent({title = t('dialog_confirm_title')}) {
```

### مرحله 3: استفاده از useTranslation برای کامپوننت‌های بزرگ

اگر کامپوننت خیلی بزرگ است و از `t()` زیاد استفاده می‌کند:

```jsx
// قبل:
import { t } from './i18n';

export default function MyComponent() {
  return <div>{t('key1')} {t('key2')}</div>;
}

// بهتر:
import { useTranslation } from './translation_context';

export default function MyComponent() {
  const { t } = useTranslation();
  return <div>{t('key1')} {t('key2')}</div>;
}
```

## الگوهای رایج

### الگوی 1: لیست با map

```jsx
// قبل:
{stages.map(stage => (
  <div key={stage.id}>
    <h3>{stage.id === 'analyst' ? 'تحلیلگر' : stage.id === 'developer' ? 'توسعه‌دهنده' : '...'}</h3>
  </div>
))}

// بعد:
{stages.map(stage => (
  <div key={stage.id}>
    <h3>{t(`dashboard_stage_${stage.id}`)}</h3>
  </div>
))}
```

### الگوی 2: شرط در متن

```jsx
// قبل:
<p>{row.local && row.remote ? 'محلی و origin' : row.local ? 'محلی' : 'origin'}</p>

// بعد:
<p>{row.local && row.remote ? t('git_tasks_location_both') : row.local ? t('git_tasks_location_local') : t('git_tasks_location_remote')}</p>
```

### الگوی 3: متن با فرمت عدد

```jsx
// قبل:
<strong>{tasks.length.toLocaleString('fa-IR')}</strong>

// بعد:
import { formatNumber } from './i18n';
<strong>{formatNumber(tasks.length)}</strong>
```

## چک‌لیست تبدیل یک فایل

- [ ] Import کردن `t` یا `useTranslation`
- [ ] جایگزینی تمام متن‌های فارسی با `t('key')`
- [ ] جایگزینی aria-label ها و placeholder ها
- [ ] جایگزینی default values در پارامترهای تابع
- [ ] تست کردن فایل (npm run dev)
- [ ] چک کردن که هیچ متن فارسی باقی نمانده (با regex: `['"][\u0600-\u06FF]`)

## ابزار کمکی

### جستجوی متن‌های فارسی باقیمانده

```powershell
# در PowerShell:
Get-Content "path/to/file.jsx" | Select-String "[\u0600-\u06FF]"
```

```bash
# در bash:
grep -n '[آ-ی]' path/to/file.jsx
```

### شمارش متن‌های فارسی

```bash
node count_persian.js
```

## اولویت‌بندی تبدیل

1. **اولویت بالا** (فایل‌های کوچک و پرکاربرد):
   - ✅ `ui.jsx`
   - ✅ `ui_tag.jsx`
   - ✅ `git_tasks.jsx`

2. **اولویت متوسط**:
   - `dashboard.jsx`
   - `ai_provider_config.jsx`
   - `model_settings.jsx`
   - `project_builder.jsx`

3. **اولویت پایین** (خیلی بزرگ، زمان‌بر):
   - `release_management.jsx`
   - `sdlc_dashboard.jsx`

## نکات مهم

1. **همیشه فایل را قبل از ویرایش بخوانید** تا ساختار آن را بفهمید
2. **تست کنید** بعد از هر تغییر بزرگ
3. **از git استفاده کنید** تا بتوانید تغییرات را برگردانید
4. **متن‌های HTML را با `dangerouslySetInnerHTML`** نمایش دهید
5. **برای متن‌های طولانی** از template string یا multiline در i18n.ts استفاده کنید

## مثال کامل: تبدیل یک کامپوننت

```jsx
// قبل از تبدیل (dashboard.jsx):
export const stages=[
  {id:'analyst',label:'تحلیلگر',hint:'بررسی و تحلیل نیازمندی‌ها'},
  {id:'developer',label:'توسعه‌دهنده',hint:'پیاده‌سازی و توسعه'},
];

export default function Dashboard({tasks}) {
  return (
    <main>
      <h1>نمای کلی</h1>
      <p>وضعیت تسک‌ها در مسیر نقش‌های تیم</p>
      <button disabled={loading}>
        {loading ? 'در حال دریافت…' : 'به‌روزرسانی'}
      </button>
    </main>
  );
}

// بعد از تبدیل:
import { t } from './i18n';

export const stages=[
  {id:'analyst', label: t('dashboard_stage_analyst'), hint: t('dashboard_stage_analyst_hint')},
  {id:'developer', label: t('dashboard_stage_developer'), hint: t('dashboard_stage_developer_hint')},
];

export default function Dashboard({tasks}) {
  return (
    <main>
      <h1>{t('dashboard_overview_heading')}</h1>
      <p>{t('dashboard_overview_description')}</p>
      <button disabled={loading}>
        {loading ? t('release_refreshing') : t('release_refresh')}
      </button>
    </main>
  );
}
```

## سوالات متداول

**Q: آیا باید تمام فایل‌ها را یکجا تبدیل کنم؟**
A: خیر، می‌توانید تدریجی و در طول زمان تبدیل کنید. فایل‌های کوچک را اول تبدیل کنید.

**Q: اگر یک کلید در i18n.ts نبود چه کنم؟**
A: کلید را به هر دو بخش `en` و `fa` در i18n.ts اضافه کنید.

**Q: برای متن‌های خیلی طولانی چکار کنم؟**
A: می‌توانید از template literals استفاده کنید یا متن را به چند قسمت تقسیم کنید.

**Q: چگونه مطمئن شوم که همه متن‌ها تبدیل شدند؟**
A: با اجرای `node count_persian.js` یا جستجو با regex در ویرایشگر.

---

**نویسنده**: Generated by Kiro AI
**تاریخ**: 2024
**نسخه**: 1.0
