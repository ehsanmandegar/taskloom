# راهنمای آزمون TaskLoom

| مجموعه | محل | چه چیزی را می‌سنجد؟ |
|---|---|---|
| سرور | [backend](backend/) | قرارداد API، حساب، قفل، Git، بازیابی، اجرا و انتشار |
| منطق رابط | [frontend/src](../frontend/src/) با پسوند test.js | تبدیل داده، انتخاب مراحل و رفتار کلاینت‌ها در Node |
| محیط مرورگر شبیه‌سازی‌شده | همان پوشه با پسوند test.jsx | فرم‌ها، بازبینی و کلاینت اجرا در Vitest |
| مرورگر واقعی | [browser](browser/) | سناریوهای Playwright و Selenium |
| اجرای موردی | [manual](manual/) | ابزارهای تشخیصی، نمونه‌های اتصال و سناریوهای تعاملی |

## اجرای روزمره

از ریشهٔ مخزن اجرا کنید. در [conftest.py](backend/conftest.py) ذخیره‌سازی روی file تنظیم می‌شود تا آزمون‌های سرور به PostgreSQL مشترک متصل نشوند.

```powershell
python -m pytest --collect-only -q
python -m pytest tests/backend/test_paths.py tests/backend/test_packaging.py tests/backend/test_sdlc_locking.py
npm --prefix frontend test
npm --prefix frontend run test:vitest -- --run
```

برای اجرای تمام آزمون‌های خودکار پایتون از `python -m pytest` استفاده کنید. اگر pytest علامت asyncio را نمی‌شناسد، وابستگی‌های محیط تست را بررسی کنید. تست‌های تعاملی خارج از مسیر پیش‌فرض کشف pytest هستند.

## مرورگر واقعی

[پیکربندی Playwright](browser/playwright.config.js) سرور را از ریشه روی پورت ۸۰۰۳ پیدا یا اجرا می‌کند و کانال Edge را انتخاب می‌کند. بعضی سناریوها پروژه یا کار می‌سازند. از محیط آزمایشی مستقل استفاده کنید و ابتدا فهرست سناریوها را ببینید.

```powershell
npm --prefix tests/browser install
npm --prefix tests/browser test -- --list
npm --prefix tests/browser run test:app
```

برای ابزارهای پایتونی که backend را import می‌کنند، از ریشه اجرا کنید. نمونهٔ کشف تست با `python -m pytest tests/manual/test_config_resolver.py --collect-only` است. پیش‌نیازهای هر سناریو را از ابتدای همان فایل بخوانید.

[کتاب دانش QA](../docs/knowledge/qa/README.md) · [گزارش بازبینی](../docs/review.md)
