# ۶ · از شاخه تا انتشار

## انتخاب مخزن

در [repository_strategy.jsx](../../../frontend/src/repository_strategy.jsx) انتخاب کاربر را ببینید. عملیات Git اجرای مستقل در [git_flow.py](../../../backend/app/git_flow.py) و عملیات گردش چندمرحله‌ای در [sdlc_git.py](../../../backend/app/sdlc_git.py) قرار دارند. در پروژه‌ای با چند مخزن، شناسهٔ عامل و مسیر کاری همان مرحله را همراه نام شاخه ثبت کنید.

## بازبینی و انتشار

۱. از workflow-status وضعیت بازبینی کار را بخوانید. مسیرهای backend-review، frontend-review، qa-review و po-approval در [نمایه](../api.md) آمده‌اند.

۲. در [رابط انتشار](../../../frontend/src/release_management.jsx) مخزن و کارهای واجد شرایط را با پاسخ repositories و eligible-tasks زیر /api/releases مقایسه کنید. برای پیدا کردن انتشار قبلی کار از by-task/{task_id} استفاده کنید.

۳. پس از ساخت انتشار، شناسهٔ release_id را برای پیگیری نگه دارید. start، approve، retry و rebuild همگی می‌توانند ۲۰۲ برگردانند. نتیجه را با GET /api/releases/{release_id} دوباره بخوانید. پیش از تلاش مجدد، وضعیت ثبت‌شده و شاخهٔ مقصد را در [منطق انتشار](../../../backend/app/releases.py) بررسی کنید.

[کلاینت انتشار](../../../frontend/src/releases.js) · [آزمون سرور](../../../tests/backend/test_releases.py) · [آزمون رابط](../../../frontend/src/releases.test.js)

[فهرست کتاب](../README.md) · [درخت](../tree.md) · [نمایهٔ API](../api.md)
