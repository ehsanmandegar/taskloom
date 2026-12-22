# ۴ · از تنظیم مدل تا اجرای عامل

```text
execution_config_panel.jsx
└── api_client.js
    ├── /api/execution/resolve
    └── /api/execution/preview
        ↳ config_resolver.py
          ├── provider_registry.py + model_registry.py
          └── runtime_registry.py → runtime_adapter.py
```

## وقتی مدل نمایش‌داده‌شده با انتظار فرق دارد

در [ConfigurationResolver](../../../backend/app/config_resolver.py) ابتدا مقادیر کار، سپس تنظیم اختصاصی عامل، تنظیم مرحله و در پایان پیش‌فرض پروژه را بررسی کنید. اگر فقط مدل روی کار تعیین شده باشد، تأمین‌کننده از سطح پایین‌تر می‌آید. اگر تأمین‌کننده تعیین شده و مدل خالی باشد، تطابق با تأمین‌کنندهٔ پروژه بر انتخاب مدل پیش‌فرض اثر دارد.

نام مرحله و مقادیر ارسالی را در Network با نتیجهٔ resolve تطبیق دهید. سپس [پروفایل‌ها](../../../backend/app/execution_profiles.py) و [ترکیب‌ها](../../../backend/app/execution_combos.py) را بررسی کنید. برای تشخیص مشکل محیط اجرا، شناسه را از /api/execution/runtimes بگیرید و /api/execution/runtimes/{runtime_id}/validate را بخوانید.

## اجرای مرحله

[اجراکننده](../../../backend/app/sdlc_runner.py) مسیرهای خواندنی، بازخورد و متن درخواست را آماده می‌کند. build_stage_prompt، parse_agent_report و run_stage_tests سه نقطهٔ بررسی برای ورودی ناقص، گزارش نامعتبر و شکست آزمون هستند. اتصال ابزارهای مرحله در [stage_mcp_manager.py](../../../backend/app/stage_mcp_manager.py) و کنترل فرایندها در [run_processes.py](../../../backend/app/run_processes.py) است.

[معماری آداپتورها](../../runtime-adapter-architecture.md) · [آزمون پیش‌نمایش](../../../tests/backend/test_execution_preview.py)

[فهرست کتاب](../README.md) · [درخت](../tree.md) · [نمایهٔ API](../api.md)
