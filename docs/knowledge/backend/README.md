# ۲ · بک‌اند و قرارداد درخواست

```text
main.py
└── backend/app/main.py
    ├── accounts.py → session / permissions / teams
    ├── models.py → request / response
    ├── services.py → tasks / project state
    ├── sdlc_policy.py → sdlc_runner.py
    └── db.py / file_lock.py
```

## پیگیری اجرای مستقل

[تابع create_task](../../../backend/app/main.py) ابتدا نشست و مسیر مخزن را بررسی می‌کند. مسیر نامعتبر خطای ۴۲۲ می‌دهد. وجود اجرای queued، running یا testing در همان مسیر باعث ۴۰۹ می‌شود. در حالت تغییرات محلی تأییدنشده، کد `dirty_worktree_confirmation_required` را از detail بخوانید. این دو حالت ۴۰۹ اقدام‌های متفاوتی می‌خواهند.

پاسخ ۲۰۲ یعنی درخواست پذیرفته شده است. وضعیت اجرا را با `GET /api/tasks/{run_id}` بخوانید. برای کار چندمرحله‌ای از `GET /api/sdlc/tasks/{task_id}/workflow-status` استفاده کنید. عملیات transition، approve، reviews و send-back هرکدام ورودی و کنترل مستقل دارند.

## تغییر قرارداد

- مدل ورودی و خروجی را در [models.py](../../../backend/app/models.py) و handler را در [نمایه](../api.md) کنار هم بخوانید. سازگاری فیلد تازه را با دادهٔ ذخیره‌شدهٔ قبلی بررسی کنید.
- ورود، نشست، کاربران و تیم‌ها زیر پیشوند /api در [accounts.py](../../../backend/app/accounts.py) ثبت می‌شوند. هنگام تغییر دامنهٔ دید، هم فهرست و هم دریافت با شناسه را برای دو تیم آزمایش کنید.
- برای تغییر ذخیره‌سازی، [services.py](../../../backend/app/services.py)، [db.py](../../../backend/app/db.py) و [تعریف جداول](../../../backend/scripts/create_taskloom_schema.sql) را با هم بررسی کنید. آزمون بازیابی و اجرای هم‌زمان در [آزمون‌های سرور](../../../tests/backend/) است.

[دسترسی‌ها](../../accounts-and-rbac.md) · [مراحل مشترک](../../shared-workflow-stages.md)

[فهرست کتاب](../README.md) · [درخت](../tree.md) · [نمایهٔ API](../api.md)
