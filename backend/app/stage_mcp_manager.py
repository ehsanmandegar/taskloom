"""
Stage-specific MCP (Model Context Protocol) Manager
مدیریت MCP serverهای اختصاصی هر stage
"""

import asyncio
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional
from dataclasses import dataclass
from enum import Enum

logger = logging.getLogger(__name__)


class MCPTrigger(str, Enum):
    """When to trigger MCP"""
    ON_START = "on_start"           # قبل شروع stage
    ON_COMPLETION = "on_completion"  # بعد اتمام موفق stage
    ON_FAILURE = "on_failure"        # بعد شکست stage
    ON_BOTH = "on_both"             # در هر دو حالت
    MANUAL = "manual"               # فقط manual


@dataclass
class MCPServerConfig:
    """Configuration for a single MCP server"""
    name: str
    enabled: bool = True
    timeout: int = 30
    retry_count: int = 3
    trigger: MCPTrigger = MCPTrigger.ON_COMPLETION
    custom_params: Dict[str, Any] = None
    
    def __post_init__(self):
        if self.custom_params is None:
            self.custom_params = {}


class StageMCPManager:
    """Manager for stage-specific MCP servers"""
    
    def __init__(self, stage_name: str, agent_config: dict):
        self.stage_name = stage_name
        self.agent_config = agent_config
        self.mcp_servers: List[MCPServerConfig] = []
        self.load_mcp_config()
        
    def load_mcp_config(self):
        """Load MCP configuration from agent config"""
        # Get MCP server names
        mcp_server_names = self.agent_config.get('mcp_servers', [])
        mcp_config = self.agent_config.get('mcp_config', {})
        
        for server_name in mcp_server_names:
            server_cfg = mcp_config.get(server_name, {})
            
            self.mcp_servers.append(MCPServerConfig(
                name=server_name,
                enabled=server_cfg.get('enabled', True),
                timeout=server_cfg.get('timeout', 30),
                retry_count=server_cfg.get('retry_count', 3),
                trigger=MCPTrigger(server_cfg.get('trigger', 'on_completion')),
                custom_params=server_cfg.get('custom_params', {})
            ))
            
    def get_servers_for_trigger(self, trigger: MCPTrigger) -> List[MCPServerConfig]:
        """Get MCP servers that should fire on this trigger"""
        result = []
        for server in self.mcp_servers:
            if not server.enabled:
                continue
                
            if server.trigger == trigger or server.trigger == MCPTrigger.ON_BOTH:
                result.append(server)
                
        return result
        
    async def trigger_on_start(self, task_data: dict) -> List[dict]:
        """Trigger MCP servers at stage start"""
        servers = self.get_servers_for_trigger(MCPTrigger.ON_START)
        return await self._execute_servers(servers, task_data, 'start')
        
    async def trigger_on_completion(self, task_data: dict, result: dict) -> List[dict]:
        """Trigger MCP servers on successful completion"""
        servers = self.get_servers_for_trigger(MCPTrigger.ON_COMPLETION)
        context = {**task_data, 'result': result}
        return await self._execute_servers(servers, context, 'completion')
        
    async def trigger_on_failure(self, task_data: dict, error: str) -> List[dict]:
        """Trigger MCP servers on failure"""
        servers = self.get_servers_for_trigger(MCPTrigger.ON_FAILURE)
        context = {**task_data, 'error': error}
        return await self._execute_servers(servers, context, 'failure')
        
    async def _execute_servers(
        self, 
        servers: List[MCPServerConfig], 
        context: dict,
        trigger_type: str
    ) -> List[dict]:
        """Execute MCP servers"""
        results = []
        
        for server in servers:
            logger.info(f"[MCP] Triggering {server.name} on {trigger_type} for stage {self.stage_name}")
            
            try:
                result = await self._call_mcp_server(server, context)
                results.append({
                    'server': server.name,
                    'success': True,
                    'result': result,
                    'trigger': trigger_type
                })
                logger.info(f"[MCP] {server.name} executed successfully")
                
            except Exception as e:
                logger.error(f"[MCP] {server.name} failed: {e}")
                results.append({
                    'server': server.name,
                    'success': False,
                    'error': str(e),
                    'trigger': trigger_type
                })
                
        return results
        
    async def _call_mcp_server(self, server: MCPServerConfig, context: dict) -> dict:
        """Call a single MCP server with retry logic"""
        last_error = None
        
        for attempt in range(server.retry_count):
            try:
                # Try to execute with timeout
                result = await asyncio.wait_for(
                    self._execute_mcp_call(server, context),
                    timeout=server.timeout
                )
                return result
                
            except asyncio.TimeoutError:
                last_error = f"Timeout after {server.timeout}s"
                logger.warning(f"[MCP] {server.name} attempt {attempt+1} timed out")
                
            except Exception as e:
                last_error = str(e)
                logger.warning(f"[MCP] {server.name} attempt {attempt+1} failed: {e}")
                
            # Wait before retry
            if attempt < server.retry_count - 1:
                await asyncio.sleep(1)
                
        raise Exception(f"MCP call failed after {server.retry_count} attempts: {last_error}")
        
    async def _execute_mcp_call(self, server: MCPServerConfig, context: dict) -> dict:
        """Execute the actual MCP server call"""
        # این قسمت باید با MCP protocol واقعی کار کنه
        # فعلاً یه implementation ساده می‌ذاریم
        
        logger.info(f"[MCP] Executing {server.name} with context keys: {list(context.keys())}")
        
        # TODO: Implement actual MCP protocol call
        # برای الان فقط یه mock response برمی‌گردونیم
        
        # مثال: اگه SMS notifier باشه
        if server.name == "sms-notifier":
            return await self._send_sms_notification(server, context)
            
        # مثال: اگه N8N API باشه  
        elif server.name == "n8n-api":
            return await self._trigger_n8n_workflow(server, context)
            
        # مثال: اگه Figma integration باشه
        elif server.name == "figma-integration":
            return await self._sync_figma_designs(server, context)
            
        # Default: Return context info
        return {
            'server': server.name,
            'stage': self.stage_name,
            'triggered_at': context.get('updated_at', 'unknown'),
            'custom_params': server.custom_params
        }
        
    async def _send_sms_notification(self, server: MCPServerConfig, context: dict) -> dict:
        """Send SMS notification"""
        recipients = server.custom_params.get('recipients', [])
        task_id = context.get('base_task', {}).get('task_id', 'unknown')
        status = context.get('sdlc_status', 'unknown')
        
        message = f"TaskLoom: Stage {self.stage_name} for task {task_id} - Status: {status}"
        
        logger.info(f"[MCP SMS] Would send to {len(recipients)} recipients: {message}")
        
        # TODO: Implement actual SMS sending
        # مثلاً با Twilio یا کاوه‌نگار یا ...
        
        return {
            'sent': True,
            'recipients': len(recipients),
            'message': message
        }
        
    async def _trigger_n8n_workflow(self, server: MCPServerConfig, context: dict) -> dict:
        """Trigger N8N workflow"""
        import aiohttp
        
        workflow_url = server.custom_params.get('workflow_url')
        if not workflow_url:
            raise ValueError("N8N workflow_url not configured")
            
        payload = {
            'stage': self.stage_name,
            'task': context.get('base_task', {}),
            'result': context.get('result', {}),
            'timestamp': context.get('updated_at', 'unknown')
        }
        
        logger.info(f"[MCP N8N] Triggering workflow: {workflow_url}")
        
        # TODO: Implement actual N8N webhook call
        async with aiohttp.ClientSession() as session:
            # async with session.post(workflow_url, json=payload) as response:
            #     return await response.json()
            pass
            
        return {
            'triggered': True,
            'workflow_url': workflow_url
        }
        
    async def _sync_figma_designs(self, server: MCPServerConfig, context: dict) -> dict:
        """Sync with Figma designs"""
        figma_file_id = server.custom_params.get('file_id')
        
        logger.info(f"[MCP Figma] Syncing designs from file: {figma_file_id}")
        
        # TODO: Implement actual Figma API integration
        
        return {
            'synced': True,
            'file_id': figma_file_id
        }


class MCPRegistry:
    """Global registry of available MCP servers"""
    
    def __init__(self):
        self.servers: Dict[str, dict] = {}
        self.load_available_servers()
        
    def load_available_servers(self):
        """Load list of available MCP servers"""
        # این می‌تونه از فایل config بخونه یا از MCP registry
        self.servers = {
            "sms-notifier": {
                "name": "SMS Notifier",
                "description": "Send SMS notifications on stage events",
                "default_trigger": "on_completion",
                "params": {
                    "recipients": {"type": "list", "required": True},
                    "message_template": {"type": "string", "required": False}
                }
            },
            "n8n-api": {
                "name": "N8N Workflow",
                "description": "Trigger N8N workflows",
                "default_trigger": "on_completion",
                "params": {
                    "workflow_url": {"type": "string", "required": True},
                    "auth_token": {"type": "string", "required": False}
                }
            },
            "figma-integration": {
                "name": "Figma Integration",
                "description": "Sync with Figma designs",
                "default_trigger": "on_start",
                "params": {
                    "file_id": {"type": "string", "required": True},
                    "access_token": {"type": "string", "required": True}
                }
            },
            "slack-webhook": {
                "name": "Slack Notifications",
                "description": "Send Slack messages",
                "default_trigger": "on_both",
                "params": {
                    "webhook_url": {"type": "string", "required": True},
                    "channel": {"type": "string", "required": False}
                }
            },
            "github-actions": {
                "name": "GitHub Actions",
                "description": "Trigger GitHub workflows",
                "default_trigger": "on_completion",
                "params": {
                    "repository": {"type": "string", "required": True},
                    "workflow_id": {"type": "string", "required": True},
                    "token": {"type": "string", "required": True}
                }
            },
            "email-notifier": {
                "name": "Email Notifications",
                "description": "Send email notifications",
                "default_trigger": "on_both",
                "params": {
                    "recipients": {"type": "list", "required": True},
                    "smtp_server": {"type": "string", "required": True},
                    "smtp_port": {"type": "integer", "required": True}
                }
            },
            "jira-integration": {
                "name": "Jira Integration",
                "description": "Create/update Jira tickets",
                "default_trigger": "on_completion",
                "params": {
                    "jira_url": {"type": "string", "required": True},
                    "project_key": {"type": "string", "required": True},
                    "api_token": {"type": "string", "required": True}
                }
            },
            "testing-mcp": {
                "name": "Automated Testing",
                "description": "Run automated tests",
                "default_trigger": "on_completion",
                "params": {
                    "test_suite": {"type": "string", "required": True},
                    "test_command": {"type": "string", "required": True}
                }
            }
        }
        
    def get_server_info(self, server_name: str) -> Optional[dict]:
        """Get information about a specific MCP server"""
        return self.servers.get(server_name)
        
    def list_servers(self) -> List[dict]:
        """List all available MCP servers"""
        return [
            {"name": name, **info}
            for name, info in self.servers.items()
        ]


# Global registry instance
mcp_registry = MCPRegistry()
