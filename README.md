# TaskLoom

| بخش | ورودی |
|---|---|
| [رابط کاربری](frontend/README.md) | frontend/src/main.jsx |
| [سرور](backend/README.md) | main.py و backend/app/main.py |
| [تست‌ها](tests/README.md) | tests/backend، tests/browser و tests/manual |
| [کتاب دانش](docs/knowledge/README.md) | [درخت](docs/knowledge/tree.md) · [گزارش تغییرات پیشنهادی](docs/review.md) |


سامانهٔ تعریف پروژه، اجرای عامل‌ها و بازبینی کار در چند مرحله. برای شناخت پروژه از [کتاب دانش فارسی](docs/knowledge/README.md) شروع کنید.

## اجرای محلی در ویندوز

با Python، Node.js و npm در ریشهٔ مخزن اجرا کنید.

```powershell
python -m pip install -r requirements.txt
.\TASKLOOM.bat dev
```

رابط توسعه روی http://localhost:5173 و وضعیت سرویس روی http://127.0.0.1:8003/api/health در دسترس است. برای ساخت رابط و ارائهٔ آن از سرور، `TASKLOOM.bat` را بدون آرگومان اجرا کنید.

## راهنماها

- [درخت فایل‌ها](docs/knowledge/tree.md) · [مسیرهای API](docs/knowledge/api.md) · [آزمون‌ها](docs/knowledge/qa/README.md)
- [مستندات فنی](docs/README.md) · [گزارش‌های قبلی](docs/history/) · [راهنمای سایت نمونه](frontend/examples/intro-website/README.md)
