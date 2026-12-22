# 🔌 Per-Stage MCP Configuration Guide
## راهنمای کامل تنظیمات MCP برای هر Stage

---

## 📋 فهرست مطالب

1. [مفهوم Per-Stage MCP](#مفهوم)
2. [MCP Serverهای موجود](#mcp-serverهای-موجود)
3. [نحوه پیکربندی](#نحوه-پیکربندی)
4. [API Endpoints](#api-endpoints)
5. [مثال‌های کاربردی](#مثالهای-کاربردی)
6. [Triggers](#triggers)
7. [Custom MCP Development](#custom-mcp-development)

---

## 🎯 مفهوم

### چیه Per-Stage MCP؟

با این feature می‌تونید برای **هر stage** از SDLC workflow، MCP serverهای خاصی تعریف کنید که:

- ✅ قبل از شروع stage اجرا بشن (`on_start`)
- ✅ بعد از اتمام موفق stage اجرا بشن (`on_completion`)
- ✅ وقتی stage fail شد اجرا بشن (`on_failure`)
- ✅ در هر دو حالت اجرا بشن (`on_both`)

### چرا مفیده؟

🔹 **Backend Stage:** بعد از تکمیل، SMS بفرسته یا CI/CD رو trigger کنه  
🔹 **Frontend Stage:** با Figma یا Design System sync بشه  
🔹 **N8N Stage:** یه workflow automation اجرا بشه  
🔹 **QA Stage:** اگه تست fail شد، Jira ticket بسازه  

---

## 🛠️ MCP Serverهای موجود

### 1. SMS Notifier
**نام:** `sms-notifier`  
**توضیح:** ارسال پیامک در رویدادهای stage

**پارامترها:**
```json
{
  "recipients": ["+989123456789"],
  "message_template": "Stage {stage} completed for task {task_id}"
}
```

**مثال استفاده:**
```json
{
  "enabled": true,
  "trigger": "on_completion",
  "timeout": 30,
  "custom_params": {
    "recipients": ["+989123456789", "+989987654321"]
  }
}
```

---

### 2. N8N Workflow
**نام:** `n8n-api`  
**توضیح:** Trigger کردن N8N workflows

**پارامترها:**
```json
{
  "workflow_url": "https://your-n8n.com/webhook/abc123",
  "auth_token": "optional_token"
}
```

**مثال استفاده:**
```json
{
  "enabled": true,
  "trigger": "on_completion",
  "timeout": 60,
  "custom_params": {
    "workflow_url": "https://n8n.example.com/webhook/deploy-backend"
  }
}
```

**Use Case:** بعد از Backend stage، یه N8N workflow برای deploy کردن trigger بشه

---

### 3. Figma Integration
**نام:** `figma-integration`  
**توضیح:** همگام‌سازی با طراحی‌های Figma

**پارامترها:**
```json
{
  "file_id": "figma_file_id",
  "access_token": "figma_token"
}
```

**مثال استفاده:**
```json
{
  "enabled": true,
  "trigger": "on_start",
  "timeout": 45,
  "custom_params": {
    "file_id": "ABC123XYZ",
    "access_token": "figd_..."
  }
}
```

**Use Case:** قبل شروع Frontend stage، آخرین طراحی‌های Figma رو بگیره

---

### 4. Slack Webhook
**نام:** `slack-webhook`  
**توضیح:** ارسال اعلان به Slack

**پارامترها:**
```json
{
  "webhook_url": "https://hooks.slack.com/services/...",
  "channel": "#dev-notifications"
}
```

---

### 5. GitHub Actions
**نام:** `github-actions`  
**توضیح:** Trigger کردن GitHub workflows

**پارامترها:**
```json
{
  "repository": "owner/repo",
  "workflow_id": "deploy.yml",
  "token": "github_token"
}
```

---

### 6. Email Notifier
**نام:** `email-notifier`  
**توضیح:** ارسال ایمیل

**پارامترها:**
```json
{
  "recipients": ["dev@example.com"],
  "smtp_server": "smtp.gmail.com",
  "smtp_port": 587
}
```

---

### 7. Jira Integration
**نام:** `jira-integration`  
**توضیح:** ایجاد/آپدیت تیکت‌های Jira

**پارامترها:**
```json
{
  "jira_url": "https://your-domain.atlassian.net",
  "project_key": "PROJ",
  "api_token": "token"
}
```

**Use Case:** اگه QA stage fail شد، به صورت خودکار bug ticket بسازه

---

### 8. Testing MCP
**نام:** `testing-mcp`  
**توضیح:** اجرای تست‌های خودکار

**پارامترها:**
```json
{
  "test_suite": "integration",
  "test_command": "npm run test:integration"
}
```

---

## ⚙️ نحوه پیکربندی

### روش 1: از طریق API (پیشنهادی)

#### مرحله 1: لیست MCP های موجود
```bash
GET /api/mcp/servers
```

**Response:**
```json
{
  "servers": [
    {
      "name": "sms-notifier",
      "description": "Send SMS notifications",
      "default_trigger": "on_completion",
      "params": {...}
    },
    ...
  ]
}
```

#### مرحله 2: اضافه کردن MCP به یک stage
```bash
POST /api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}

Body:
{
  "enabled": true,
  "trigger": "on_completion",
  "timeout": 30,
  "retry_count": 3,
  "custom_params": {
    "recipients": ["+989123456789"]
  }
}
```

**مثال با curl:**
```bash
curl -X POST http://localhost:8000/api/sdlc/projects/my-project/stages/backend/mcp/sms-notifier \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "trigger": "on_completion",
    "custom_params": {
      "recipients": ["+989123456789"]
    }
  }'
```

#### مرحله 3: مشاهده تنظیمات
```bash
GET /api/sdlc/projects/{project_id}/stages/{stage}/mcp
```

**Response:**
```json
{
  "stage": "backend",
  "mcp_servers": ["sms-notifier", "slack-webhook"],
  "mcp_failure_mode": "warning",
  "mcp_config": {
    "sms-notifier": {
      "enabled": true,
      "trigger": "on_completion",
      "timeout": 30,
      "retry_count": 3,
      "custom_params": {
        "recipients": ["+989123456789"]
      }
    }
  }
}
```

---

### روش 2: مستقیم در Project Config

در فایل پروژه، تنظیمات AgentConfig رو اینطوری set کنید:

```json
{
  "id": "my-project",
  "name": "My Project",
  "agents": {
    "backend": {
      "enabled": true,
      "mcp_servers": ["sms-notifier", "n8n-api"],
      "mcp_failure_mode": "warning",
      "mcp_config": {
        "sms-notifier": {
          "enabled": true,
          "trigger": "on_completion",
          "timeout": 30,
          "retry_count": 3,
          "custom_params": {
            "recipients": ["+989123456789"]
          }
        },
        "n8n-api": {
          "enabled": true,
          "trigger": "on_completion",
          "timeout": 60,
          "custom_params": {
            "workflow_url": "https://n8n.example.com/webhook/deploy"
          }
        }
      }
    },
    "frontend": {
      "enabled": true,
      "mcp_servers": ["figma-integration"],
      "mcp_config": {
        "figma-integration": {
          "enabled": true,
          "trigger": "on_start",
          "custom_params": {
            "file_id": "ABC123",
            "access_token": "figd_..."
          }
        }
      }
    }
  }
}
```

---

## 📡 API Endpoints

### 1. لیست همه MCP Serverها
```http
GET /api/mcp/servers
```

### 2. اطلاعات یک MCP Server
```http
GET /api/mcp/servers/{server_name}
```

### 3. دریافت تنظیمات MCP یک Stage
```http
GET /api/sdlc/projects/{project_id}/stages/{stage}/mcp
```

### 4. آپدیت تنظیمات MCP یک Stage
```http
PUT /api/sdlc/projects/{project_id}/stages/{stage}/mcp

Body:
{
  "mcp_servers": ["server1", "server2"],
  "mcp_failure_mode": "warning",
  "mcp_config": {...}
}
```

### 5. اضافه کردن MCP Server به Stage
```http
POST /api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}

Body: {config}
```

### 6. حذف MCP Server از Stage
```http
DELETE /api/sdlc/projects/{project_id}/stages/{stage}/mcp/{server_name}
```

---

## 🎯 مثال‌های کاربردی

### مثال 1: Backend با SMS و N8N

```json
{
  "backend": {
    "mcp_servers": ["sms-notifier", "n8n-api"],
    "mcp_config": {
      "sms-notifier": {
        "enabled": true,
        "trigger": "on_completion",
        "custom_params": {
          "recipients": ["+989123456789"]
        }
      },
      "n8n-api": {
        "enabled": true,
        "trigger": "on_completion",
        "custom_params": {
          "workflow_url": "https://n8n.example.com/webhook/deploy-backend"
        }
      }
    }
  }
}
```

**نتیجه:**
- وقتی Backend stage تکمیل بشه:
  1. یه SMS به +989123456789 فرستاده میشه
  2. N8N workflow برای deploy trigger میشه

---

### مثال 2: QA با Jira و Email

```json
{
  "qa": {
    "mcp_servers": ["jira-integration", "email-notifier"],
    "mcp_config": {
      "jira-integration": {
        "enabled": true,
        "trigger": "on_failure",
        "custom_params": {
          "jira_url": "https://company.atlassian.net",
          "project_key": "BUG",
          "api_token": "token123"
        }
      },
      "email-notifier": {
        "enabled": true,
        "trigger": "on_both",
        "custom_params": {
          "recipients": ["qa-team@company.com"]
        }
      }
    }
  }
}
```

**نتیجه:**
- اگه QA fail بشه: یه Jira ticket ساخته میشه
- در هر حالت (موفق یا ناموفق): یه email به QA team فرستاده میشه

---

### مثال 3: Frontend با Figma

```json
{
  "frontend": {
    "mcp_servers": ["figma-integration", "slack-webhook"],
    "mcp_config": {
      "figma-integration": {
        "enabled": true,
        "trigger": "on_start",
        "custom_params": {
          "file_id": "FIGMA123",
          "access_token": "token"
        }
      },
      "slack-webhook": {
        "enabled": true,
        "trigger": "on_completion",
        "custom_params": {
          "webhook_url": "https://hooks.slack.com/...",
          "channel": "#frontend-updates"
        }
      }
    }
  }
}
```

**نتیجه:**
- قبل شروع Frontend: آخرین designs از Figma دانلود میشه
- بعد اتمام: یه پیام به Slack channel فرستاده میشه

---

## ⏰ Triggers

### 1. `on_start`
قبل از شروع stage اجرا میشه

**کاربرد:**
- دریافت اطلاعات قبل از شروع
- Sync با سیستم‌های خارجی
- Preparing environment

---

### 2. `on_completion`
بعد از اتمام موفق stage اجرا میشه

**کاربرد:**
- ارسال notification
- Trigger کردن CI/CD
- Update کردن ticketها

---

### 3. `on_failure`
وقتی stage fail میشه اجرا میشه

**کاربرد:**
- ایجاد bug tickets
- Alert کردن team
- Rollback actions

---

### 4. `on_both`
در هر دو حالت (موفق و ناموفق) اجرا میشه

**کاربرد:**
- Logging
- Metrics
- Audit trail

---

## 🛠️ Custom MCP Development

می‌تونید MCP serverهای خودتون رو بسازید!

### قدم 1: تعریف Server Info

در `stage_mcp_manager.py` → `MCPRegistry.load_available_servers()`:

```python
"my-custom-mcp": {
    "name": "My Custom MCP",
    "description": "Does something awesome",
    "default_trigger": "on_completion",
    "params": {
        "api_key": {"type": "string", "required": True},
        "endpoint": {"type": "string", "required": True}
    }
}
```

### قدم 2: پیاده‌سازی Logic

در `StageMCPManager._execute_mcp_call()`:

```python
elif server.name == "my-custom-mcp":
    return await self._my_custom_logic(server, context)
```

```python
async def _my_custom_logic(self, server: MCPServerConfig, context: dict) -> dict:
    api_key = server.custom_params.get('api_key')
    endpoint = server.custom_params.get('endpoint')
    
    # Your custom logic here
    async with aiohttp.ClientSession() as session:
        async with session.post(
            endpoint,
            headers={'Authorization': f'Bearer {api_key}'},
            json=context
        ) as response:
            return await response.json()
```

---

## 📊 Failure Modes

### `warning` (پیش‌فرض)
اگه MCP fail بشه، فقط یه warning لاگ میشه ولی stage ادامه می‌ده

### `blocked`
اگه MCP fail بشه، کل stage متوقف میشه

**تنظیم:**
```json
{
  "mcp_failure_mode": "blocked"
}
```

---

## 🎓 نتیجه‌گیری

با Per-Stage MCP Configuration شما می‌تونید:

✅ هر stage رو به سیستم‌های خارجی وصل کنید  
✅ Workflow automation داشته باشید  
✅ Real-time notifications بگیرید  
✅ با API های خارجی integrate بشید  
✅ Custom logic برای هر stage داشته باشید  

---

## 📚 منابع

- **API Documentation:** `/docs` (Swagger UI)
- **MCP Registry:** `/api/mcp/servers`
- **Example Projects:** `examples/mcp-configs/`

---

**Version:** 1.0  
**Date:** December 7, 2026  
**Author:** TaskLoom Team
