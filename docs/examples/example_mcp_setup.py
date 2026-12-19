"""
Example: Setup MCP Configuration for a Project
مثال: تنظیم MCP برای یک پروژه

این اسکریپت نشون میده چطوری برای یک پروژه، MCP های مختلف رو setup کنیم
"""

import requests
import json

BACKEND_URL = "http://localhost:8000"

def setup_backend_stage_mcps(project_id: str):
    """Setup MCP for Backend stage"""
    print("🔧 Setting up Backend stage MCPs...")
    
    # 1. SMS Notifier - بعد اتمام backend، SMS بفرسته
    sms_config = {
        "enabled": True,
        "trigger": "on_completion",
        "timeout": 30,
        "retry_count": 3,
        "custom_params": {
            "recipients": ["+989123456789"],
            "message_template": "Backend stage completed for task {task_id}"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/backend/mcp/sms-notifier",
        json=sms_config
    )
    
    if response.status_code == 200:
        print("  ✅ SMS Notifier configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")
    
    # 2. N8N Workflow - Deploy automation
    n8n_config = {
        "enabled": True,
        "trigger": "on_completion",
        "timeout": 60,
        "retry_count": 2,
        "custom_params": {
            "workflow_url": "https://n8n.example.com/webhook/deploy-backend",
            "auth_token": "your-webhook-token"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/backend/mcp/n8n-api",
        json=n8n_config
    )
    
    if response.status_code == 200:
        print("  ✅ N8N Workflow configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")


def setup_frontend_stage_mcps(project_id: str):
    """Setup MCP for Frontend stage"""
    print("\n🎨 Setting up Frontend stage MCPs...")
    
    # 1. Figma Integration - قبل شروع، designs رو بگیره
    figma_config = {
        "enabled": True,
        "trigger": "on_start",
        "timeout": 45,
        "retry_count": 3,
        "custom_params": {
            "file_id": "ABC123XYZ",
            "access_token": "figd_...",  # Replace with real token
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/frontend/mcp/figma-integration",
        json=figma_config
    )
    
    if response.status_code == 200:
        print("  ✅ Figma Integration configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")
    
    # 2. Slack Webhook - بعد اتمام، به Slack اطلاع بده
    slack_config = {
        "enabled": True,
        "trigger": "on_completion",
        "timeout": 30,
        "custom_params": {
            "webhook_url": "https://hooks.slack.com/services/YOUR/WEBHOOK/URL",
            "channel": "#frontend-updates"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/frontend/mcp/slack-webhook",
        json=slack_config
    )
    
    if response.status_code == 200:
        print("  ✅ Slack Webhook configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")


def setup_qa_stage_mcps(project_id: str):
    """Setup MCP for QA stage"""
    print("\n🧪 Setting up QA stage MCPs...")
    
    # 1. Jira Integration - اگه fail شد، ticket بسازه
    jira_config = {
        "enabled": True,
        "trigger": "on_failure",
        "timeout": 45,
        "retry_count": 3,
        "custom_params": {
            "jira_url": "https://your-domain.atlassian.net",
            "project_key": "BUG",
            "api_token": "your-jira-token",
            "issue_type": "Bug",
            "priority": "High"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/qa/mcp/jira-integration",
        json=jira_config
    )
    
    if response.status_code == 200:
        print("  ✅ Jira Integration configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")
    
    # 2. Email Notifier - در هر حالت email بفرسته
    email_config = {
        "enabled": True,
        "trigger": "on_both",
        "timeout": 30,
        "custom_params": {
            "recipients": ["qa-team@example.com", "dev-lead@example.com"],
            "smtp_server": "smtp.gmail.com",
            "smtp_port": 587,
            "smtp_username": "your-email@gmail.com",
            "smtp_password": "your-app-password"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/qa/mcp/email-notifier",
        json=email_config
    )
    
    if response.status_code == 200:
        print("  ✅ Email Notifier configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")


def setup_n8n_stage_mcps(project_id: str):
    """Setup MCP for N8N stage"""
    print("\n🔗 Setting up N8N stage MCPs...")
    
    # برای N8N stage، یه N8N workflow برای API integration
    n8n_config = {
        "enabled": True,
        "trigger": "on_completion",
        "timeout": 60,
        "custom_params": {
            "workflow_url": "https://n8n.example.com/webhook/api-integration-complete",
            "auth_token": "your-webhook-token"
        }
    }
    
    response = requests.post(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/n8n/mcp/n8n-api",
        json=n8n_config
    )
    
    if response.status_code == 200:
        print("  ✅ N8N Workflow configured")
    else:
        print(f"  ❌ Failed: {response.status_code}")


def view_stage_mcp_config(project_id: str, stage: str):
    """View current MCP configuration for a stage"""
    print(f"\n📋 Current MCP configuration for {stage}:")
    
    response = requests.get(
        f"{BACKEND_URL}/api/sdlc/projects/{project_id}/stages/{stage}/mcp"
    )
    
    if response.status_code == 200:
        config = response.json()
        print(json.dumps(config, indent=2))
    else:
        print(f"❌ Failed to get config: {response.status_code}")


def list_available_mcps():
    """List all available MCP servers"""
    print("\n📚 Available MCP Servers:")
    
    response = requests.get(f"{BACKEND_URL}/api/mcp/servers")
    
    if response.status_code == 200:
        servers = response.json()['servers']
        for server in servers:
            print(f"\n  • {server['name']}")
            print(f"    Description: {server['description']}")
            print(f"    Default Trigger: {server['default_trigger']}")
    else:
        print(f"❌ Failed: {response.status_code}")


def main():
    """Main function"""
    print("""
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║          TaskLoom MCP Configuration Example                  ║
║          مثال تنظیمات MCP برای پروژه                        ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
    """)
    
    # مرحله 1: لیست MCP های موجود
    list_available_mcps()
    
    # مرحله 2: یه project ID بده (یا از API بگیر)
    project_id = input("\n🔑 Enter Project ID (or press Enter for 'my-project'): ").strip()
    if not project_id:
        project_id = "my-project"
    
    print(f"\n✅ Using project: {project_id}")
    
    # مرحله 3: Setup MCPs برای هر stage
    stages = input("\n🎯 Which stages to setup? (all/backend/frontend/qa/n8n): ").strip().lower()
    
    if stages == "all" or stages == "":
        setup_backend_stage_mcps(project_id)
        setup_frontend_stage_mcps(project_id)
        setup_qa_stage_mcps(project_id)
        setup_n8n_stage_mcps(project_id)
    elif stages == "backend":
        setup_backend_stage_mcps(project_id)
    elif stages == "frontend":
        setup_frontend_stage_mcps(project_id)
    elif stages == "qa":
        setup_qa_stage_mcps(project_id)
    elif stages == "n8n":
        setup_n8n_stage_mcps(project_id)
    
    # مرحله 4: نمایش تنظیمات
    print("\n" + "="*60)
    print("📊 Configuration Summary")
    print("="*60)
    
    for stage in ["backend", "frontend", "qa", "n8n"]:
        view_stage_mcp_config(project_id, stage)
    
    print("\n" + "="*60)
    print("✅ MCP Configuration Complete!")
    print("="*60)
    print("\nحالا می‌تونید taskهای SDLC رو اجرا کنید و ببینید که")
    print("MCP ها در زمان مناسب trigger میشن! 🚀")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n\n👋 Interrupted by user")
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
