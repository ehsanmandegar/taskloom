# ذخیره‌سازی مشترک با PostgreSQL

به‌صورت پیش‌فرض Taskloom وضعیت را در فایل‌های محلی نگه می‌دارد. با فعال کردن
`TASKLOOM_STORAGE=postgres`، پروژه‌ها، تنظیماتشان، مرحله‌ها و تسک‌ها در یک
PostgreSQL مشترک ذخیره می‌شوند و هر سیستمی که به همان دیتابیس وصل شود همان داده را
می‌بیند.

## تنظیمات هر سیستم

در فایل `.env` ریشهٔ پروژه (این فایل نباید در Git قرار بگیرد):

```dotenv
TASKLOOM_STORAGE=postgres
DATABASE_URL=postgresql://db-host:5432/database_name
PGUSER=your_database_user
PGPASSWORD=YOUR_DATABASE_PASSWORD
```

- اگر `DATABASE_URL` نام کاربر و رمز نداشته باشد، درایور از `PGUSER` و
  `PGPASSWORD` استفاده می‌کند.
- `search_path` به‌صورت خودکار روی `scm_tasklom,public` تنظیم می‌شود.
- بدون `TASKLOOM_STORAGE=postgres` برنامه دقیقاً مثل قبل از فایل‌های محلی
  (`~/.taskloom/sessions.json` و `data/`) استفاده می‌کند.

## ساخت جدول‌ها

برنامه در اولین درخواست، اگر کاربر دیتابیس اجازهٔ ساخت داشته باشد، جدول‌ها را
خودکار می‌سازد (`app/db.py`). برای ساخت دستی یا بررسی:

```powershell
psql -h db-host -U your_database_user -d database_name -f backend/scripts/create_taskloom_schema.sql
psql -h db-host -U your_database_user -d database_name -f backend/scripts/test_taskloom_schema.sql
```

`create_roles_table.sql` نقش‌های پایه (`analyst`، `developer`، `tester`،
`product_owner`) را در صورت نبود اضافه می‌کند.

## انتقال داده‌های فعلی

روی سیستمی که داده‌های محلی را دارد:

```powershell
python backend/scripts/import_taskloom_data.py
.venv\Scripts\python.exe backend/scripts/import_taskloom_state.py
```

اسکریپت اول پروژه‌ها، مرحله‌های سفارشی و اعضای بازبینی را وارد می‌کند و مقادیر
حساس (توکن/رمز) را خالی می‌گذارد. اسکریپت دوم اجراهای
`~/.taskloom/sessions.json` و تسک‌های `data/tasks/*/task.json` را وارد می‌کند.
هر دو اسکریپت idempotent هستند و اجرای دوباره داده را تکراری نمی‌کند.

## چه چیزی مشترک می‌شود

- پروژه‌ها و همهٔ تنظیمات آن‌ها (workflow، agentها، مدل‌ها، MCP، مخزن‌ها)
- تسک‌های SDLC و وضعیت/مرحله/تاریخچهٔ آن‌ها
- اجراهای معمولی (TaskState) و لاگ‌هایشان
- فهرست مرحله‌های سفارشی، اعضای بازبینی و مسیرهای دانش نقش‌ها
- سؤال‌های باز «منتظر انسان» (از روی خود تسک خوانده می‌شوند)

## چه چیزی محلی می‌ماند

- مخازن Git و مقدار `project_path`؛ این مسیرها مخصوص هر سیستم هستند.
- توکن‌های GitHub/GitLab در `data/secrets.json` (عمداً در دیتابیس نیستند).
- پروفایل‌های ذخیره‌شده در `~/.taskloom/profiles.json`.
- خروجی‌های release محلی در `data/releases`.

یعنی «دیدن» پروژه از هر سیستم کار می‌کند، اما اجرای مرحله‌ها و push کردن به
Git نیاز به توکن و مسیر محلی همان سیستمِ مجری دارد.

## اجرا و همزمانی

فقط یک نمونه از برنامه مجاز است مرحله‌ها را اجرا کند: قفل محلی
`data/tasks/.server.lock`. نمونه‌های دیگر روی همان دیتابیس به‌صورت read-only
کار می‌کنند و داده را می‌بینند، ولی دکمه‌های اجرا/تأیید برایشان خطا می‌دهد.
اگر می‌خواهید از چند سیستم همزمان تسک اجرا شود، ابتدا باید قفل اجرا به
دیتابیس منتقل شود (در حال حاضر پیاده‌سازی نشده است).

اگر می‌خواهید فقط یک سیستم میزبان باشد و بقیه از طریق مرورگر به آن وصل شوند:

```powershell
python main.py --host 0.0.0.0 --port 8003
```

سپس از هر سیستم `http://<server-ip>:8003` را باز کنید. در این حالت فقط یک
نمونهٔ بک‌اند اجرا می‌شود و نیازی به اجرای Taskloom روی هر سیستم نیست.

## بررسی سریع

```powershell
curl http://127.0.0.1:8003/api/sdlc/projects
curl http://127.0.0.1:8003/api/sdlc/stages
curl http://127.0.0.1:8003/api/sdlc/tasks
curl http://127.0.0.1:8003/api/tasks
```

هر دو سیستم باید خروجی یکسان ببینند. اگر یکی خالی بود، اول `/api/health` و
اتصال دیتابیس را بررسی کنید و مطمئن شوید `TASKLOOM_STORAGE` در همان پروسه
خوانده می‌شود.

## خطاهای رایج

- `remaining connection slots are reserved for roles with the SUPERUSER attribute`:
  تعداد اتصال‌های همزمان زیاد است؛ برنامه را دوباره اجرا کنید یا سقف pool را
  کم کنید (`backend/app/db.py`، `ThreadedConnectionPool`).
- `permission denied for schema scm_tasklom`: کاربر دیتابیس باید مالک یا دارای
  مجوز `CREATE`/`USAGE` روی schema باشد.
