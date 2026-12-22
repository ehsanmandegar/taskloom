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

### انتقال پیش‌نویس‌های گفت‌وگو

از ریشهٔ پروژه `python -m backend.scripts.import_conversation_drafts` را اجرا کنید. این فرمان فایل‌های `data/task-discovery/sessions` و `data/conversations` را در یک تراکنش وارد می‌کند. فایل‌ها حفظ می‌شوند و رکوردهای موجود بازنویسی نمی‌شوند. پیش‌نویس بدون مالک آرشیو می‌شود و در فهرست شخصی هیچ کاربری نمی‌آید.

## چه چیزی مشترک می‌شود

- پروژه‌ها و همهٔ تنظیمات آن‌ها (workflow، agentها، مدل‌ها، MCP، مخزن‌ها)
- تسک‌های SDLC و وضعیت/مرحله/تاریخچهٔ آن‌ها
- اجراهای معمولی (TaskState) و لاگ‌هایشان
- فهرست مرحله‌های سفارشی، اعضای بازبینی و مسیرهای دانش نقش‌ها
- سؤال‌ها و پاسخ‌های «منتظر انسان» در رکورد تسک، همراه کنترل نسخه برای جلوگیری از پاسخ تکراری
- پیش‌نویس‌های ساخت تسک و پروژه و وضعیت ایجاد پروژه در `conversation_drafts`
- پروفایل‌های شخصی جدید در `workspace_profiles` و سوابق انتشار جدید در `releases`

## چه چیزی محلی می‌ماند

- مخازن Git و مقدار `project_path`؛ این مسیرها مخصوص هر سیستم هستند.
- توکن‌های GitHub/GitLab در `data/secrets.json` (عمداً در دیتابیس نیستند).
- فایل‌های قدیمی پروفایل و انتشار خودکار وارد نمی‌شوند. در حالت PostgreSQL فقط رکوردهای دیتابیس خوانده می‌شوند.
- فایل‌های کاری، اسناد موقت تحلیل، فرایندهای در حال اجرا و تنظیمات ظاهری مرورگر.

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
curl.exe -H "Authorization: Bearer $env:TASKLOOM_SESSION" http://127.0.0.1:8003/api/sdlc/projects
curl.exe -H "Authorization: Bearer $env:TASKLOOM_SESSION" http://127.0.0.1:8003/api/sdlc/stages
curl.exe -H "Authorization: Bearer $env:TASKLOOM_SESSION" http://127.0.0.1:8003/api/sdlc/tasks
curl.exe -H "Authorization: Bearer $env:TASKLOOM_SESSION" http://127.0.0.1:8003/api/tasks
```

برای مقایسه، با همان حساب و هدر `Authorization: Bearer <token>` روی هر دو سیستم آزمایش کنید. نتیجه تابع دسترسی حساب است. اگر یکی خالی بود، اول `/api/health` و
اتصال دیتابیس را بررسی کنید و مطمئن شوید `TASKLOOM_STORAGE` در همان پروسه
خوانده می‌شود.

### دسته‌بندی شخصی و پایش اتصال

پس از ساخت جداول حساب‌ها و اجراها، برنامه جدول `conversation_preferences` را به‌صورت خودکار ایجاد می‌کند. برای اجرای دستی از `backend/scripts/create_conversation_preferences.sql` استفاده کنید. هر کاربر برای هر گفت‌وگو یک دسته و یک نشان شخصی دارد. با لغو اشتراک، دسترسی به تنظیمات همان گفت‌وگو هم قطع می‌شود. حذف گفت‌وگو در PostgreSQL تنظیمات مربوط به آن را نیز پاک می‌کند.

مسیر `GET /api/health` در حالت PostgreSQL دسترسی خواندن به جداول را بررسی می‌کند. در پاسخ موفق، هدر `X-Taskloom-Storage` نوع ذخیره‌سازی را نشان می‌دهد. خطای اتصال یا نبود جدول با وضعیت ۵۰۳ گزارش می‌شود. مقدار `TASKLOOM_DB_MAX_CONNECTIONS` سقف اتصال هر فرایند است و پیش‌فرض آن ۴ است. تغییر آن پس از راه‌اندازی دوبارهٔ فرایند اعمال می‌شود.

## خطاهای رایج

- `remaining connection slots are reserved for roles with the SUPERUSER attribute`:
  تعداد اتصال‌های همزمان زیاد است؛ برنامه را دوباره اجرا کنید یا سقف pool را
  کم کنید (`backend/app/db.py`، `ThreadedConnectionPool`).
- `permission denied for schema scm_tasklom`: کاربر دیتابیس باید مالک یا دارای
  مجوز `CREATE`/`USAGE` روی schema باشد.

## Live updates

Each signed-in browser tab opens one WebSocket at `/api/live`. Forward WebSocket
upgrades at the reverse proxy and preserve the original Host. For a separate
frontend origin, set `TASKLOOM_LIVE_ORIGINS` to a comma-separated list of exact
origins including the scheme and port. The Vite proxy supports upgrades.
The first frame contains the session token. Clients receive scoped invalidations
and fetch fresh data through the authenticated REST routes. A heartbeat every
20 seconds checks the transport. Reconnect and returning to a visible tab
trigger a snapshot refresh. While disconnected the visible tab refreshes
every 30 seconds.

In PostgreSQL mode reserve one additional database connection per application
process for LISTEN and NOTIFY. Use a direct connection or session pooling for
this channel. No migration or database trigger is required. Application saves
publish routing metadata after commit. Direct SQL edits do not emit events.
Notifications are transient. Recovery uses current snapshots without replaying
intermediate changes. Live agent output and subprocess logs reside in the
worker that runs the job. Use a single application worker for those streams.

## مدل‌های هر کاربر در مراحل توسعه

اگر هر نفر Taskloom را روی سیستم خودش با دیتابیس مشترک اجرا کند، فهرست مدل‌ها از
CLI همان سیستم خوانده می‌شود. در مرحلهٔ چهارم فرم پروژه، تنظیمات کلی و تنظیمات هر
مرحله پنل‌های جداگانه دارند. پیش از شروع یا اجرای مجدد مرحله، در جزئیات تسک می‌توانید
«مدل اختصاصی برای این مرحله از تسک» را انتخاب کنید. انتخاب با شناسهٔ مرحله در همان
تسک ذخیره می‌شود. با برداشتن تیک و شروع مرحله، انتخاب اختصاصی پاک می‌شود.

اگر چند نفر از یک سرور Taskloom استفاده می‌کنند، به‌صورت پیش‌فرض CLI همان سرور را
می‌بینند. برای انتخاب تنظیمات جداگانه در فرم پروژه و اجرای دستی مرحله، مدیر سرور
می‌تواند مسیر یک پوشهٔ اختصاصی خارج از مخزن را در متغیر محیطی
`TASKLOOM_CLI_USERS_DIR` تعیین کند. هر کاربر زیرپوشه‌ای با شناسهٔ UUID حساب
Taskloom خودش دارد. ساختار نمونه برای یک حساب به این شکل است.

```text
<root>/<user-uuid>/.codex/
<root>/<user-uuid>/.claude/
```

CLI مربوطه باید در پوشهٔ همان فرد پیکربندی و وارد حساب شده باشد. Taskloom مسیر
اول را به‌عنوان `CODEX_HOME` و مسیر دوم را به‌عنوان `CLAUDE_CONFIG_DIR` به فرایند
می‌دهد. این تنظیم فقط مسیر پیکربندی را انتخاب می‌کند. فرایندها همچنان با هویت
سیستم‌عامل سرور اجرا می‌شوند. برای جداسازی کامل حساب‌ها، اجرای جداگانه روی دستگاه
هر فرد مناسب است. در حالت پوشه‌های جداگانه اجرای خودکار CLI بدون هویت کاربر پس از
راه‌اندازی دوبارهٔ سرور نیاز به شروع مجدد از حساب کاربر دارد. Ollama همچنان محلی
است. فهرست ذخیره‌شدهٔ Codex و پروفایل‌های سفارشی تضمین دسترسی زنده به مدل نیستند.
