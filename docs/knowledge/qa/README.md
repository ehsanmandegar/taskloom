# ۷ · کنترل کیفیت

در ریشهٔ مخزن، pytest به‌صورت پیش‌فرض tests/backend را می‌خواند. سناریوهای تعاملی در tests/manual و tests/browser قرار دارند.

```powershell
python -m pytest tests/backend
npm --prefix frontend test
npm --prefix frontend run test:vitest -- --run
npm --prefix frontend run build
```

اسکریپت test در [package.json](../../../frontend/package.json) فایل‌های test.js را با Node اجرا می‌کند. مجموعهٔ Vitest شامل فایل‌های test.jsx از جمله api_client.test.jsx است. برای آزمون مؤلفه‌های JSX تنظیمات [Vitest](../../../frontend/vitest.config.js) را ببینید.

| تغییر | آزمون سرور در tests/backend | آزمون رابط در frontend/src |
|---|---|---|
| عضویت و دامنهٔ دید | test_accounts.py | main.test.js |
| مخزن پروژه | test_project_repository.py | project_builder.test.js |
| بازگرداندن کار | test_sdlc_send_back.py | stage_reviews.test.jsx |
| انتخاب اجرا | test_execution_preview.py | runtime_selector.test.jsx |
| بازیابی کار | test_sdlc_recovery.py، test_sdlc_locking.py | workflow_flow.test.jsx |

## سناریوی سرتاسری پیشنهادی

با پروژهٔ آزمایشی یک کار بسازید، شناسه را یادداشت کنید و صفحه را دوباره بارگذاری کنید. کار را با بازخورد برگردانید. مرحلهٔ مقصد، متن ثبت‌شده و امکان مشاهده با حساب تیم دیگر را بررسی کنید. گزارش شامل نسخهٔ کد، مسیر اجرا، انتظار، نتیجه و اولین درخواست ناموفق باشد.

[راهبرد آزمون](../../qa/docs/testing-strategy.md) · [سناریوهای مرورگر](../../../tests/browser/README.md)

[فهرست کتاب](../README.md) · [درخت](../tree.md) · [نمایهٔ API](../api.md)
