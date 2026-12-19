# ابزارهای مهاجرت ترجمه

این پوشه اسکریپت‌های تبدیل قبلی و داده‌های میانی آن‌ها را کنار هم نگه می‌دارد. مسیرهای src و فایل‌های .i18n در اسکریپت‌ها نسبت به پوشهٔ اجرای دستور تفسیر می‌شوند. برای بازسازی محیط قبلی، در یک نسخهٔ کاری موقت با وابستگی‌های نصب‌شده، از پوشهٔ frontend دستورهای زیر را اجرا کنید.

```powershell
Get-ChildItem -LiteralPath scripts/i18n-migration -Force -File -Exclude README.md,extract_persian_strings.py | Copy-Item -Destination .
node .i18n-scan.mjs
```

خروجی اسکن در .i18n-scan.json نوشته می‌شود. بعضی اسکریپت‌های تبدیل مستقیماً فایل‌های src را بازنویسی می‌کنند. برای ترجمه‌های فعلی [راهنمای رابط](../../../docs/knowledge/frontend/README.md) را بخوانید.
