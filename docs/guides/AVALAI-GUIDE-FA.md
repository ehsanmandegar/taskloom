# راهنمای استفاده از AVALAI در TaskLoom

## 📋 فهرست مطالب
- [معرفی AVALAI](#معرفی-avalai)
- [پیکربندی اولیه](#پیکربندی-اولیه)
- [استفاده در پروژه‌ها](#استفاده-در-پروژه‌ها)
- [ترکیب با مدل‌های دیگر](#ترکیب-با-مدل‌های-دیگر)
- [عیب‌یابی](#عیب‌یابی)

---

## 🎯 معرفی AVALAI

**AVALAI** یک سرویس API ایرانی است که دسترسی به مدل‌های مختلف هوش مصنوعی را فراهم می‌کند. این سرویس با API استاندارد OpenAI سازگار است و به شما امکان می‌دهد از مدل‌های قدرتمند GPT و دیگر مدل‌ها استفاده کنید.

### ویژگی‌های AVALAI در TaskLoom:
- ✅ سازگاری کامل با API OpenAI
- ✅ دسترسی به مدل‌های GPT-6.1 Terra و سایر مدل‌ها
- ✅ پشتیبانی از Streaming (جریان پاسخ لحظه‌ای)
- ✅ پشتیبانی از Tool Calling
- ✅ قابل ترکیب با Codex، Claude و Ollama
- ✅ مناسب برای استفاده در پروداکشن

---

## ⚙️ پیکربندی اولیه

### گام 1: دریافت API Key

1. به سایت [AVALAI](https://avalai.ir) مراجعه کنید
2. ثبت‌نام کنید و API Key خود را دریافت کنید

### گام 2: تنظیم متغیرهای محیطی

فایل `.env` در ریشه پروژه را ویرایش کنید:

```env
# AVALAI Configuration
AVALAI_API_KEY=your-api-key-here
AVALAI_BASE_URL=https://api.avalai.ir/v1
AVALAI_MODEL=gpt-6.1-terra
```

**نکته مهم**: API Key خود را جایگزین `your-api-key-here` کنید.

### گام 3: بررسی اتصال

بعد از راه‌اندازی سرور، می‌توانید اتصال را بررسی کنید:

```bash
cd backend
python -c "import asyncio; from app.runtime_registry import runtime_registry; asyncio.run(runtime_registry.get('avalai').get_info())"
```

---

## 🚀 استفاده در پروژه‌ها

### روش 1: استفاده به عنوان Provider پیش‌فرض

در فایل پیکربندی پروژه:

```json
{
  "ai_settings": {
    "default_provider": "avalai",
    "default_model": "gpt-6.1-terra"
  }
}
```

### روش 2: استفاده برای مراحل خاص

```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "qwen3:4b",
    
    "stage_providers": {
      "analysis": {
        "provider": "avalai",
        "model": "gpt-6.1-terra",
        "inherit_from_project": false
      }
    }
  }
}
```

### روش 3: استفاده از Execution Profile

```python
# در کد Python
from app.execution_profiles import profile_manager

# استفاده از پروفایل AVALAI از پیش تعریف شده
profile = profile_manager.get("avalai")
```

---

## 🔄 ترکیب با مدل‌های دیگر

یکی از قدرتمندترین ویژگی‌های TaskLoom، توانایی ترکیب چندین مدل در یک پروژه است:

### سناریو 1: تحلیل با Codex، توسعه با AVALAI

```json
{
  "ai_settings": {
    "stage_providers": {
      "analysis": {
        "provider": "codex",
        "model": "codex"
      },
      "backend": {
        "provider": "avalai",
        "model": "gpt-6.1-terra"
      },
      "frontend": {
        "provider": "avalai",
        "model": "gpt-4"
      }
    }
  }
}
```

### سناریو 2: مدل‌های محلی برای توسعه، AVALAI برای پروداکشن

```json
{
  "ai_settings": {
    "default_provider": "ollama",
    "default_model": "opencode-hermes",
    
    "stage_providers": {
      "qa": {
        "provider": "avalai",
        "model": "gpt-6.1-terra",
        "description": "استفاده از AVALAI برای تست نهایی"
      }
    }
  }
}
```

### سناریو 3: ترکیب کامل (Recommended)

```json
{
  "ai_settings": {
    "stage_providers": {
      "analysis": {
        "provider": "codex",
        "model": "codex",
        "description": "تحلیل دقیق با Codex"
      },
      "backend": {
        "provider": "claude",
        "model": "claude-sonnet-4-5",
        "description": "کدنویسی با کیفیت بالا با Claude"
      },
      "frontend": {
        "provider": "ollama",
        "model": "opencode-hermes",
        "description": "توسعه سریع محلی"
      },
      "n8n": {
        "provider": "avalai",
        "model": "gpt-6.1-terra",
        "description": "اتوماسیون با AVALAI"
      },
      "qa": {
        "provider": "ollama",
        "model": "qwen3.5:0.8b",
        "description": "تست سریع محلی"
      }
    }
  }
}
```

---

## 🎨 مدل‌های موجود در AVALAI

AVALAI دسترسی به مدل‌های مختلفی را فراهم می‌کند:

| مدل | توضیحات | کاربرد توصیه شده |
|-----|---------|-------------------|
| `gpt-6.1-terra` | مدل پیش‌فرض AVALAI | عمومی، متعادل |
| `gpt-4` | GPT-4 اصلی | تحلیل پیچیده |
| `gpt-4-turbo` | GPT-4 سریع‌تر | توسعه سریع |
| `gpt-3.5-turbo` | سریع و ارزان | تست، پیش‌نویس |

**نکته**: لیست کامل مدل‌ها را از داشبورد AVALAI دریافت کنید.

---

## 🔧 تنظیمات پیشرفته

### تنظیم Timeout

```json
{
  "agents": {
    "backend": {
      "enabled": true,
      "provider_override": "avalai",
      "model_override": "gpt-6.1-terra",
      "cli_timeout_seconds": 3600,
      "max_retries": 2
    }
  }
}
```

### استفاده از Base URL سفارشی

اگر از proxy یا endpoint خاصی استفاده می‌کنید:

```env
AVALAI_BASE_URL=https://your-custom-endpoint.com/v1
```

---

## 🐛 عیب‌یابی

### مشکل: "AVALAI_API_KEY not configured"

**راه‌حل**:
1. فایل `.env` را بررسی کنید
2. مطمئن شوید که `AVALAI_API_KEY` تنظیم شده است
3. سرور را مجدد راه‌اندازی کنید

### مشکل: "Cannot connect to AVALAI"

**راه‌حل**:
1. اتصال اینترنت خود را بررسی کنید
2. `AVALAI_BASE_URL` را بررسی کنید (باید `https://api.avalai.ir/v1` باشد)
3. از وضعیت سرویس AVALAI اطمینان حاصل کنید

### مشکل: "HTTP error 401: Unauthorized"

**راه‌حل**:
1. API Key را بررسی کنید
2. مطمئن شوید که API Key معتبر و فعال است
3. از داشبورد AVALAI وضعیت حساب خود را بررسی کنید

### مشکل: "HTTP error 429: Too Many Requests"

**راه‌حل**:
1. درخواست‌های خود را کاهش دهید
2. از Rate Limiting آگاه باشید
3. در صورت نیاز، پلن خود را ارتقا دهید

---

## 📊 مقایسه Providers

| ویژگی | AVALAI | Codex | Claude | Ollama |
|-------|--------|-------|--------|--------|
| نیاز به API Key | ✅ | ✅ | ✅ | ❌ |
| اجرای محلی | ❌ | ❌ | ❌ | ✅ |
| سرعت | ⚡⚡⚡ | ⚡⚡ | ⚡⚡⚡ | ⚡⚡⚡⚡ |
| کیفیت کد | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| هزینه | 💰💰 | 💰💰💰 | 💰💰💰 | رایگان |
| Streaming | ✅ | ✅ | ✅ | ✅ |
| Tool Calling | ✅ | ✅ | ✅ | ✅ |

---

## 💡 نکات و توصیه‌ها

### 1. استفاده بهینه از AVALAI

- از AVALAI برای مراحلی استفاده کنید که نیاز به کیفیت بالا دارند
- برای توسعه و تست محلی، از Ollama استفاده کنید
- مدل مناسب را برای هر کار انتخاب کنید (GPT-4 برای تحلیل، GPT-3.5 برای تست)

### 2. مدیریت هزینه

- مدل‌های سبک‌تر (GPT-3.5) برای کارهای ساده
- مدل‌های قدرتمند (GPT-4) فقط برای کارهای حیاتی
- از cache و retry logic استفاده کنید

### 3. امنیت

- API Key را هرگز در کد commit نکنید
- از `.env` برای تنظیمات استفاده کنید
- API Key را به صورت دوره‌ای تغییر دهید

### 4. بهره‌وری

- از Execution Profiles برای تنظیمات مختلف استفاده کنید
- پیکربندی stage-specific را برای بهینه‌سازی به کار ببرید
- Timeout‌ها را متناسب با پیچیدگی کار تنظیم کنید

---

## 📚 منابع بیشتر

- [مستندات AVALAI](https://avalai.ir/docs)
- [مستندات OpenAI API](https://platform.openai.com/docs)
- [راهنمای TaskLoom](../../AGENT-GUIDE.md)
- [نمونه پیکربندی چند مدلی](../examples/example-multi-model-config.json)

---

## 🆘 پشتیبانی

اگر مشکلی دارید:
1. این راهنما را مطالعه کنید
2. بخش عیب‌یابی را بررسی کنید
3. به مستندات AVALAI مراجعه کنید
4. Issue در GitHub ایجاد کنید

---

**نکته نهایی**: AVALAI یکی از گزینه‌های قدرتمند برای دسترسی به مدل‌های GPT است. با ترکیب آن با Codex، Claude و Ollama، می‌توانید بهترین تجربه توسعه را داشته باشید! 🚀
