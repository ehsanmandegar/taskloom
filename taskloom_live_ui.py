"""
TaskLoom Live Workflow Viewer - Terminal Browser-like UI
نمایش زنده workflow در ترمینال مثل بروزر
"""

from textual.app import App, ComposeResult
from textual.containers import Container, Horizontal, Vertical, ScrollableContainer
from textual.widgets import Header, Footer, Static, Button, Input, Label, DataTable, ProgressBar, Log
from textual.binding import Binding
from rich.text import Text
from rich.panel import Panel
from rich.table import Table as RichTable
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn
import requests
import asyncio
from datetime import datetime
import json

BACKEND_URL = "http://localhost:8000"

class StatusBadge(Static):
    """Colored status badge"""
    
    STATUS_STYLES = {
        'done': 'green',
        'completed': 'green',
        'running': 'cyan',
        'analyzing': 'cyan',
        'developing': 'cyan',
        'testing': 'cyan',
        'queued': 'yellow',
        'pending': 'yellow',
        'failed': 'red',
        'unknown': 'grey',
    }
    
    def __init__(self, status: str, **kwargs):
        super().__init__(**kwargs)
        self.status = status
        
    def render(self) -> Text:
        style = self.STATUS_STYLES.get(self.status.lower(), 'white')
        emoji = {
            'done': '✅',
            'completed': '✅',
            'running': '🔄',
            'analyzing': '🔍',
            'developing': '⚙️',
            'testing': '🧪',
            'queued': '⏳',
            'pending': '⏸️',
            'failed': '❌',
        }.get(self.status.lower(), '❓')
        return Text(f"{emoji} {self.status.upper()}", style=style)


class ProjectCard(Static):
    """Project card display"""
    
    def __init__(self, project_data: dict, **kwargs):
        super().__init__(**kwargs)
        self.project_data = project_data
        
    def render(self) -> Panel:
        project_id = self.project_data.get('id', 'Unknown')
        name = self.project_data.get('name', 'Unknown')
        provider = self.project_data.get('ai_settings', {}).get('default_provider', 'Unknown')
        model = self.project_data.get('ai_settings', {}).get('default_model', 'Unknown')
        
        content = f"""[bold cyan]Project:[/bold cyan] {project_id}
[bold]Name:[/bold] {name}
[bold]Provider:[/bold] {provider}
[bold]Model:[/bold] {model}
"""
        return Panel(content, title="📁 Current Project", border_style="cyan")


class TaskCard(Static):
    """Task card with live updates"""
    
    def __init__(self, task_data: dict = None, **kwargs):
        super().__init__(**kwargs)
        self.task_data = task_data or {}
        
    def update_task(self, task_data: dict):
        self.task_data = task_data
        self.refresh()
        
    def render(self) -> Panel:
        if not self.task_data:
            return Panel("[dim]No task selected[/dim]", title="📋 Task", border_style="grey")
            
        task_id = self.task_data.get('base_task', {}).get('task_id', 'Unknown')
        title = self.task_data.get('title', 'Unknown')
        status = self.task_data.get('sdlc_status', 'unknown')
        current_stage = self.task_data.get('current_stage', 'unknown')
        
        # Status emoji
        status_emoji = {
            'done': '✅',
            'running': '🔄',
            'failed': '❌',
            'queued': '⏳',
        }.get(status, '❓')
        
        # Status color
        status_color = {
            'done': 'green',
            'running': 'cyan',
            'failed': 'red',
            'queued': 'yellow',
        }.get(status, 'white')
        
        content = f"""[bold cyan]Task ID:[/bold cyan] {task_id}
[bold]Title:[/bold] {title}
[bold]Status:[/bold] [{status_color}]{status_emoji} {status.upper()}[/{status_color}]
[bold]Current Stage:[/bold] {current_stage}
"""
        
        # Add agent results
        agent_results = self.task_data.get('agent_results', {})
        if agent_results:
            content += "\n[bold yellow]Stages:[/bold yellow]\n"
            for stage, result in agent_results.items():
                stage_status = result.get('status', 'unknown') if isinstance(result, dict) else ('completed' if result else 'unknown')
                stage_emoji = '✅' if stage_status == 'completed' else '🔄' if stage_status == 'running' else '⏸️'
                content += f"  {stage_emoji} {stage}: {stage_status}\n"
        
        return Panel(content, title=f"📋 Task {task_id}", border_style="cyan")


class TaskLoomLiveUI(App):
    """TaskLoom Live Workflow Viewer"""
    
    CSS = """
    Screen {
        background: $surface;
    }
    
    #project_section {
        height: 10;
        margin: 1 2;
    }
    
    #task_section {
        height: 15;
        margin: 1 2;
    }
    
    #actions {
        height: 5;
        margin: 1 2;
        padding: 1;
        border: solid green;
    }
    
    #log_section {
        height: 1fr;
        margin: 1 2;
    }
    
    Button {
        margin: 0 1;
    }
    """
    
    BINDINGS = [
        Binding("q", "quit", "Quit"),
        Binding("r", "refresh", "Refresh"),
        ("c", "create_project", "Create Project"),
        ("t", "create_task", "Create Task"),
    ]
    
    def __init__(self):
        super().__init__()
        self.project_id = None
        self.task_id = None
        self._auto_refresh_enabled = True
        
    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        
        with Container(id="project_section"):
            yield ProjectCard({}, id="project_card")
            
        with Container(id="task_section"):
            yield TaskCard(id="task_card")
            
        with Horizontal(id="actions"):
            yield Button("🆕 Create Project (AI)", id="btn_create_ai", variant="success")
            yield Button("📝 Create Project (Manual)", id="btn_create_manual", variant="primary")
            yield Button("➕ Create Task", id="btn_create_task", variant="warning")
            yield Button("🔄 Refresh", id="btn_refresh")
            
        with ScrollableContainer(id="log_section"):
            yield Log(id="event_log", highlight=True, markup=True)
            
        yield Footer()
        
    def on_mount(self) -> None:
        """When app starts"""
        self.log_message("🚀 TaskLoom Live UI Started")
        self.log_message("Press 'c' to create a project, 't' to create a task")
        self.set_interval(5, self.auto_refresh_data)
        
    def log_message(self, message: str):
        """Add message to log"""
        log = self.query_one("#event_log", Log)
        timestamp = datetime.now().strftime("%H:%M:%S")
        log.write_line(f"[dim]{timestamp}[/dim] {message}")
        
    async def check_backend(self) -> bool:
        """Check if backend is running"""
        try:
            response = await asyncio.to_thread(
                requests.get, f"{BACKEND_URL}/health", timeout=3
            )
            return response.status_code == 200
        except:
            return False
            
    async def get_ollama_models(self) -> list:
        """Get available Ollama models"""
        try:
            response = await asyncio.to_thread(
                requests.get, f"{BACKEND_URL}/api/ollama/models", timeout=10
            )
            if response.status_code == 200:
                return response.json()
            return []
        except:
            return []
            
    async def create_project_ai(self) -> dict | None:
        """Create project with AI-based flow"""
        self.log_message("🤖 Creating project with AI flow...")
        
        # Get available models
        models = await self.get_ollama_models()
        if not models:
            self.log_message("❌ No Ollama models available")
            return None
            
        model_name = models[0]['name']
        self.log_message(f"📋 Using model: {model_name}")
        
        # Create project
        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        project_data = {
            "id": f"live-test-{timestamp}",
            "name": f"live-test-{timestamp}",
            "description": "Live UI test project",
            "enabled": True,
            "sdlc_enabled": True,
            "ai_settings": {
                "default_provider": "ollama",
                "default_model": model_name,
                "stage_overrides": {}
            }
        }
        
        try:
            response = await asyncio.to_thread(
                requests.post,
                f"{BACKEND_URL}/api/sdlc/projects",
                json=project_data,
                timeout=15
            )
            
            if response.status_code == 200:
                result = response.json()
                self.project_id = result['id']
                self.log_message(f"✅ Project created: {self.project_id}")
                await self.refresh_project()
                return result
            else:
                self.log_message(f"❌ Failed to create project: {response.status_code}")
                return None
        except Exception as e:
            self.log_message(f"❌ Error: {str(e)}")
            return None
            
    async def create_task(self) -> dict | None:
        """Create SDLC task"""
        if not self.project_id:
            self.log_message("⚠️ Please create a project first")
            return None
            
        self.log_message("📝 Creating SDLC task...")
        
        task_data = {
            "title": "Build User Management API",
            "description": "Create a REST API for user management with authentication",
            "project_id": self.project_id,
        }
        
        try:
            response = await asyncio.to_thread(
                requests.post,
                f"{BACKEND_URL}/api/sdlc/tasks",
                json=task_data,
                timeout=15
            )
            
            if response.status_code in [200, 201, 202]:
                result = response.json()
                self.task_id = result.get('base_task', {}).get('id')
                self.log_message(f"✅ Task created: {self.task_id}")
                await self.refresh_task()
                return result
            else:
                self.log_message(f"❌ Failed to create task: {response.status_code}")
                return None
        except Exception as e:
            self.log_message(f"❌ Error: {str(e)}")
            return None
            
    async def refresh_project(self):
        """Refresh project display"""
        if not self.project_id:
            return
            
        try:
            response = await asyncio.to_thread(
                requests.get,
                f"{BACKEND_URL}/api/sdlc/projects/{self.project_id}",
                timeout=5
            )
            
            if response.status_code == 200:
                project_data = response.json()
                project_card = self.query_one("#project_card", ProjectCard)
                project_card.project_data = project_data
                project_card.refresh()
        except:
            pass
            
    async def refresh_task(self):
        """Refresh task display"""
        if not self.task_id:
            return
            
        try:
            # Get all tasks and find ours
            response = await asyncio.to_thread(
                requests.get,
                f"{BACKEND_URL}/api/sdlc/tasks",
                timeout=5
            )
            
            if response.status_code == 200:
                all_tasks = response.json()
                for task in all_tasks:
                    if task.get('base_task', {}).get('id') == self.task_id:
                        task_card = self.query_one("#task_card", TaskCard)
                        task_card.update_task(task)
                        
                        # Log status changes
                        status = task.get('sdlc_status', 'unknown')
                        stage = task.get('current_stage', 'unknown')
                        self.log_message(f"🔄 Task status: {status} | Stage: {stage}")
                        break
        except:
            pass
            
    async def auto_refresh_data(self):
        """Auto-refresh data every 5 seconds"""
        if self._auto_refresh_enabled:
            await self.refresh_project()
            await self.refresh_task()
            
    async def on_button_pressed(self, event: Button.Pressed) -> None:
        """Handle button clicks"""
        button_id = event.button.id
        
        if button_id == "btn_create_ai":
            await self.create_project_ai()
        elif button_id == "btn_create_manual":
            self.log_message("📝 Manual project creation not yet implemented")
        elif button_id == "btn_create_task":
            await self.create_task()
        elif button_id == "btn_refresh":
            self.log_message("🔄 Refreshing...")
            await self.refresh_project()
            await self.refresh_task()
            
    def action_quit(self) -> None:
        """Quit the app"""
        self.exit()
        
    def action_refresh(self) -> None:
        """Manual refresh"""
        self.log_message("🔄 Manual refresh triggered")
        asyncio.create_task(self.refresh_project())
        asyncio.create_task(self.refresh_task())
        
    def action_create_project(self) -> None:
        """Create project action"""
        asyncio.create_task(self.create_project_ai())
        
    def action_create_task(self) -> None:
        """Create task action"""
        asyncio.create_task(self.create_task())


if __name__ == "__main__":
    app = TaskLoomLiveUI()
    app.run()
