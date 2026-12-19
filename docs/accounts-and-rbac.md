# کاربران، تیم‌ها و RBAC

Taskloom سه هویت جدا دارد:

- **عضو عادی**: پنل SDLC را می‌بیند و به بازبینی‌های انسانی (`human review`) و
  درخواست‌های مداخلهٔ انسان (`human intervention`) پاسخ می‌دهد.
- **ادمین تیم**: اعضا، نقش‌ها، دسترسی‌ها و پروژه‌های تیم را مدیریت می‌کند.
- **ادمین کل سامانه**: تیم و مدیر تیم (نام کاربری و رمز عبور) را می‌سازد، مدیر
  تیم را ویرایش یا جابه‌جا می‌کند و پنل ادمین کل سامانه را می‌بیند.

احراز هویت با `username`/`password` و توکن Bearer انجام می‌شود. صفحهٔ ورود سه
گزینهٔ «کاربر عادی»، «مدیر تیم» و «سوپرادمین» را کنار هم نشان می‌دهد؛ هر گزینه
پس از ورود، دسترسی حساب به همان پنل را بررسی می‌کند و در صورت نبود دسترسی پیام
«به این پنل دسترسی ندارید» را نمایش می‌دهد. کاربر عادی به پنل SDLC و مدیر تیم
به پنل مدیریت تیم می‌رود؛ سوپرادمین هم پس از ورود به پنل ادمین کل سامانه با
دسترسی به همهٔ تیم‌ها هدایت می‌شود. در زبانهٔ «ساخت تیم» این پنل، نام تیم و نام
کاربری و رمز عبور مدیر تیم وارد می‌شود؛ همان اعتبارنامه برای ورود مدیر تیم از
گزینهٔ «مدیر تیم» در صفحهٔ ورود استفاده می‌شود. در فهرست «تیم‌های سامانه» هر تیم
دکمهٔ «ویرایش مدیر تیم» دارد که نام کاربری، نام نمایشی، رمز عبور (اختیاری) و
فعال/غیرفعال بودن حساب مدیر را تغییر می‌دهد و با انتخاب کاربر دیگر، مدیریت تیم را
به او منتقل می‌کند؛ مدیر قبلی به عضو عادی تبدیل می‌شود.

## راه‌اندازی ادمین کل

در `.env` ریشهٔ پروژه:

```dotenv
TASKLOOM_SUPERADMIN_USERNAME=YOUR_SUPERADMIN_USERNAME
TASKLOOM_SUPERADMIN_PASSWORD=YOUR_SUPERADMIN_PASSWORD
TASKLOOM_SUPERADMIN_DISPLAY_NAME=System administrator
```

هنگام بالا آمدن سرور (و دوباره در اولین ورود) این کاربر ساخته می‌شود. عملیات
idempotent است و اگر متغیرها خالی باشند هیچ کاری انجام نمی‌شود. سپس:

```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"YOUR_SUPERADMIN_USERNAME","password":"YOUR_SUPERADMIN_PASSWORD"}'
```

پاسخ شامل `token` است. آن را در هدر زیر بفرستید:

```text
Authorization: Bearer <token>
```

`TASKLOOM_ADMIN_TOKEN` قدیمی هم برای `/api/admin/*` و تأییدهای نهایی پذیرفته
می‌شود (`X-Taskloom-Admin-Token`) تا مهاجرت تدریجی ممکن باشد.

## جدول‌های دیتابیس

با `TASKLOOM_STORAGE=postgres` جدول‌ها در schema `scm_tasklom` و هنگام startup
توسط `db.ensure_schema()` ساخته می‌شوند:

| جدول | کاربرد |
|---|---|
| `app_users` | حساب‌ها، هش رمز، وضعیت فعال، پرچم ادمین کل |
| `teams` | تیم، صاحب تیم، وضعیت فعال |
| `team_members` | عضویت کاربر در تیم و `membership_role` (`team_admin`/`member`) |
| `team_projects` | اتصال یک‌به‌یک پروژه به تیم |
| `access_roles` | نقش‌های سیستمی و سفارشی هر تیم |
| `permissions` | فهرست ثابت کلیدهای دسترسی |
| `role_permissions` | دسترسی‌های هر نقش |
| `user_role_assignments` | نقش کاربر با اسکوپ `project_id` و `stage_id` |
| `auth_sessions` | هش توکن نشست، انقضا و ابطال |
| `auth_audit_log` | رویدادهای امنیتی و مدیریتی |
| `review_members` | هویت بازبینی متصل به `user_id` (سازگار با نسخهٔ قبلی) |

در حالت فایل، همان ساختار در `data/auth.json` نگه داشته می‌شود.

## RBAC بر اساس پروژه و مرحله

- `project_id = NULL` یعنی «همهٔ پروژه‌های تیم».
- `stage_id = NULL` یعنی «همهٔ مراحل».
- هر پروژه فقط به یک تیم متصل می‌شود تا مرز دسترسی روشن بماند.
- کلیدهای دسترسی: `sdlc.view`، `sdlc.create_tasks`، `sdlc.transition_tasks`،
  `sdlc.manage_projects`، `human_review.respond`،
  `human_intervention.respond`، `team.members.manage`، `team.roles.manage`،
  `team.projects.manage`، `team.settings.manage` و `release.manage`.
- نقش‌های سیستمی هر تیم: `team_admin` (همهٔ دسترسی‌ها)، `member`، `reviewer` و
  `project_manager`. دسترسی نقش‌های سیستمی قابل ویرایش نیست؛ برای دسترسی
  سفارشی نقش جدید بسازید.

`membership_role` تعیین می‌کند چه کسی به پنل ادمین تیم دسترسی دارد. صرف داشتن
یک نقش با دسترسی `team.*` این دسترسی را نمی‌دهد. فقط ادمین کل سامانه می‌تواند
`membership_role` را `team_admin` کند.

## پاسخ کاربر عادی به بازبینی انسانی

وقتی یک مرحله به بازبینی انسانی می‌رود، کاربر عادی فقط در صورتی می‌تواند آن را
تأیید یا درخواست اصلاح کند که نقش او در همان تیم، دسترسی
`human_review.respond` را برای پروژه و مرحلهٔ همان بازبینی داشته باشد. اسکوپ
`project_id` یا `stage_id` خالی یعنی همهٔ پروژه‌ها یا همهٔ مراحل آن تیم.

پاسخ نشست (`/api/auth/login` و `/api/auth/me`) علاوه بر `memberships`، سه فیلد
زیر را برای همگام‌سازی کنترل‌های UI برمی‌گرداند:

- `access`: فهرست `{team_id, project_id, stage_id, permissions}` برای همهٔ
  اسکوپ‌های کاربر.
- `team_projects`: نگاشت `team_id` به شناسهٔ پروژه‌های متصل به آن تیم.
- `team_admin_projects`: پروژه‌هایی که کاربر به‌عنوان ادمین تیم به آن‌ها دسترسی
  کامل دارد.

`GET /api/sdlc/reviews` فقط بازبینی‌های در انتظاری را برمی‌گرداند که کاربر با
نشست خود در اسکوپ پروژه/مرحله‌شان مجاز به پاسخ است (یا با
`X-Taskloom-Reviewer-Token` به هویت بازبینی قدیمی متصل است).
`POST /api/sdlc/tasks/{task_id}/reviews/{review_id}` هم همین بررسی را دوباره
انجام می‌دهد و در غیر این صورت `403` برمی‌گرداند. ادمین کل سامانه همهٔ
بازبینی‌ها را می‌بیند و پاسخ می‌دهد.

## API

### احراز هویت

| متد | مسیر | توضیح |
|---|---|---|
| `POST` | `/api/auth/login` | ورود با `username` و `password` |
| `GET` | `/api/auth/me` | نشست فعلی، عضویت‌ها و پرچم ادمین کل |
| `POST` | `/api/auth/logout` | ابطال توکن فعلی |
| `POST` | `/api/auth/change-password` | تغییر رمز خود با `current_password` و `new_password` |

### ادمین کل سامانه

| متد | مسیر | توضیح |
|---|---|---|
| `GET` | `/api/admin/permissions` | فهرست کلیدهای دسترسی |
| `GET` | `/api/admin/users` | فهرست کاربران |
| `POST` | `/api/admin/users` | ساخت کاربر (`username`, `display_name`, `password`, `is_super_admin`) |
| `PATCH` | `/api/admin/users/{user_id}` | ویرایش نام کاربری، نام نمایشی یا وضعیت فعال مدیر/کاربر |
| `POST` | `/api/admin/users/{user_id}/password` | بازنشانی رمز کاربر |
| `GET` | `/api/admin/teams` | فهرست تیم‌ها |
| `POST` | `/api/admin/teams` | ساخت تیم و صاحب تیم (`owner_user_id` یا `owner_username` + `owner_password`) |
| `POST` | `/api/admin/teams/{team_id}/owner` | تغییر صاحب تیم |

### ادمین تیم

| متد | مسیر | توضیح |
|---|---|---|
| `GET` | `/api/team` | تیم‌هایی که کاربر ادمین آن‌هاست |
| `GET` | `/api/team/{team_id}` | مشخصات تیم |
| `PATCH` | `/api/team/{team_id}` | ویرایش نام و توضیح تیم |
| `GET` | `/api/team/{team_id}/permissions` | فهرست کلیدهای دسترسی |
| `GET` | `/api/team/{team_id}/members` | اعضای تیم |
| `POST` | `/api/team/{team_id}/members` | ساخت عضو و اتصال به تیم |
| `PATCH` | `/api/team/{team_id}/members/{user_id}` | تغییر نقش عضویت یا فعال/غیرفعال |
| `POST` | `/api/team/{team_id}/members/{user_id}/password` | بازنشانی رمز عضو |
| `GET` | `/api/team/{team_id}/roles` | نقش‌های تیم |
| `POST` | `/api/team/{team_id}/roles` | ساخت نقش سفارشی |
| `PUT` | `/api/team/{team_id}/roles/{role_id}/permissions` | جایگزینی دسترسی‌های نقش |
| `DELETE` | `/api/team/{team_id}/roles/{role_id}` | حذف نقش سفارشی |
| `GET` | `/api/team/{team_id}/assignments` | اسکوپ‌های دسترسی |
| `POST` | `/api/team/{team_id}/assignments` | افزودن اسکوپ (`user_id`, `role_id`, `project_id`, `stage_id`) |
| `DELETE` | `/api/team/{team_id}/assignments/{assignment_id}` | حذف اسکوپ |
| `GET` | `/api/team/{team_id}/projects` | پروژه‌های متصل به تیم |
| `POST` | `/api/team/{team_id}/projects` | اتصال پروژه به تیم |
| `DELETE` | `/api/team/{team_id}/projects/{project_id}` | قطع اتصال پروژه |
| `GET` | `/api/team/{team_id}/audit?limit=100` | رویدادهای حسابرسی تیم |

## نکات امنیتی

- رمزها با PBKDF2-HMAC-SHA256 و ۳۹۰٬۰۰۰ تکرار و salt تصادفی ۱۶ بایتی هش
  می‌شوند و هرگز در پاسخ API برنمی‌گردند.
- توکن نشست ۴۸ بایت تصادفی است و فقط SHA-256 آن در دیتابیس ذخیره می‌شود.
  مدت اعتبار با `TASKLOOM_SESSION_HOURS` (پیش‌فرض ۱۲ ساعت) کنترل می‌شود.
- ادمین تیم نمی‌تواند ادمین تیم دیگری بسازد یا کسی را به `team_admin` ارتقا دهد.
- ادمین تیم نمی‌تواند رمز یا وضعیت صاحب تیم، ادمین دیگر یا ادمین کل سامانه را
  تغییر دهد و نمی‌تواند حسابی را که عضو تیم دیگری هم هست غیرفعال کند.
- توکن یک‌بارمصرف هویت بازبینی از پاسخ‌های مربوط به حساب‌ها حذف شده است؛
  اعضا با نشست خودشان به بازبینی‌ها پاسخ می‌دهند.
- همهٔ تغییرات مدیریتی در `auth_audit_log` ثبت می‌شوند.

## تست

```bash
python -m pytest tests/backend/test_accounts.py tests/backend/test_sdlc_lifecycle.py -q
```

تست‌ها با `TASKLOOM_STORAGE=file` و مسیرهای موقت اجرا می‌شوند و به دیتابیس
اصلی دست نمی‌زنند.
