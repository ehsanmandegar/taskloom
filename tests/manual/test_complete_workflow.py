"""
TaskLoom Complete Workflow Test - Automated API Test
تست کامل خودکار TaskLoom با نمایش زنده
"""

import time
import requests
import json
from datetime import datetime
from pathlib import Path
import sys

# Configuration
BACKEND_URL = "http://localhost:8000"
CHECK_INTERVAL = 3  # seconds
MAX_WAIT_TIME = 300  # 5 minutes

class Colors:
    """ANSI color codes"""
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'

class TaskLoomWorkflowTest:
    def __init__(self):
        self.project_key = None
        self.task_id = None
        self.start_time = None
        self.stages_completed = set()
        
    def print_header(self, text):
        """Print colored header"""
        print(f"\n{Colors.HEADER}{Colors.BOLD}{'='*70}{Colors.ENDC}")
        print(f"{Colors.HEADER}{Colors.BOLD}{text:^70}{Colors.ENDC}")
        print(f"{Colors.HEADER}{Colors.BOLD}{'='*70}{Colors.ENDC}\n")
        
    def print_step(self, emoji, text, color=Colors.CYAN):
        """Print step with emoji and color"""
        print(f"{color}{emoji} {text}{Colors.ENDC}")
        
    def print_success(self, text):
        """Print success message"""
        print(f"{Colors.GREEN}✅ {text}{Colors.ENDC}")
        
    def print_error(self, text):
        """Print error message"""
        print(f"{Colors.RED}❌ {text}{Colors.ENDC}")
        
    def print_info(self, text):
        """Print info message"""
        print(f"{Colors.BLUE}ℹ️  {text}{Colors.ENDC}")
        
    def print_warning(self, text):
        """Print warning message"""
        print(f"{Colors.YELLOW}⚠️  {text}{Colors.ENDC}")
        
    def check_backend(self):
        """Check if backend is running"""
        self.print_step("🔍", "چک کردن Backend...")
        try:
            response = requests.get(f"{BACKEND_URL}/health", timeout=5)
            if response.status_code == 200:
                self.print_success("Backend در حال اجرا است")
                return True
            else:
                self.print_error(f"Backend پاسخ نامعتبر: {response.status_code}")
                return False
        except requests.exceptions.ConnectionError:
            self.print_error("Backend در دسترس نیست")
            self.print_info("لطفاً Backend را اجرا کنید:")
            print(f"{Colors.YELLOW}  cd backend && uvicorn app.main:app --reload{Colors.ENDC}")
            return False
        except Exception as e:
            self.print_error(f"خطا در اتصال به Backend: {e}")
            return False
            
    def get_available_models(self):
        """Get list of available Ollama models"""
        self.print_step("📋", "دریافت لیست مدل‌های موجود...")
        try:
            response = requests.get(f"{BACKEND_URL}/api/ollama/models", timeout=10)
            if response.status_code == 200:
                models = response.json()
                if models:
                    self.print_success(f"تعداد {len(models)} مدل پیدا شد:")
                    for model in models[:5]:  # Show first 5
                        name = model.get('name', 'unknown')
                        size = model.get('size', 0) / (1024**3)  # Convert to GB
                        print(f"  {Colors.CYAN}• {name}{Colors.ENDC} ({size:.1f} GB)")
                    return models[0]['name'] if models else None
                else:
                    self.print_warning("هیچ مدل Ollama پیدا نشد")
                    return None
            else:
                self.print_warning(f"خطا در دریافت مدل‌ها: {response.status_code}")
                return None
        except Exception as e:
            self.print_warning(f"خطا در دریافت مدل‌ها: {e}")
            return None
            
    def create_project(self, model_name="qwen2.5-coder:3b"):
        """Create a new SDLC project"""
        self.print_step("📁", "ایجاد پروژه جدید...")
        
        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        project_id = f"workflow-test-{timestamp}"
        project_data = {
            "id": project_id,
            "name": project_id,
            "description": "Automated workflow test project",
            "enabled": True,
            "sdlc_enabled": True,
            "ai_settings": {
                "default_provider": "ollama",
                "default_model": model_name,
                "stage_overrides": {}
            }
        }
        
        self.print_info(f"Project ID: {project_data['id']}")
        self.print_info(f"Provider: {project_data['ai_settings']['default_provider']}")
        self.print_info(f"Model: {project_data['ai_settings']['default_model']}")
        
        try:
            response = requests.post(
                f"{BACKEND_URL}/api/sdlc/projects",
                json=project_data,
                timeout=15
            )
            
            if response.status_code == 200:
                result = response.json()
                self.project_key = result.get('id')
                self.print_success(f"پروژه با موفقیت ایجاد شد: {self.project_key}")
                return True
            else:
                self.print_error(f"خطا در ایجاد پروژه: {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"{Colors.RED}  جزئیات: {error_detail}{Colors.ENDC}")
                except:
                    print(f"{Colors.RED}  Response: {response.text[:200]}{Colors.ENDC}")
                return False
                
        except Exception as e:
            self.print_error(f"خطا در ایجاد پروژه: {e}")
            return False
            
    def create_sdlc_task(self):
        """Create a new SDLC task"""
        self.print_step("✏️", "ایجاد تسک SDLC...")
        
        task_data = {
            "title": "Create Todo REST API",
            "description": "Build a simple REST API for todo management with CRUD operations",
            "project_id": self.project_key,
        }
        
        self.print_info(f"عنوان: {task_data['title']}")
        self.print_info(f"پروژه: {task_data['project_id']}")
        
        try:
            response = requests.post(
                f"{BACKEND_URL}/api/sdlc/tasks",
                json=task_data,
                timeout=15
            )
            
            if response.status_code in [200, 201, 202]:
                result = response.json()
                # Try different field names for task ID
                self.task_id = result.get('id') or result.get('task_id') or result.get('base_task', {}).get('id')
                self.print_success(f"تسک با موفقیت ایجاد شد: {self.task_id}")
                return True
            else:
                self.print_error(f"خطا در ایجاد تسک: {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"{Colors.RED}  جزئیات: {error_detail}{Colors.ENDC}")
                except:
                    print(f"{Colors.RED}  Response: {response.text[:200]}{Colors.ENDC}")
                return False
                
        except Exception as e:
            self.print_error(f"خطا در ایجاد تسک: {e}")
            return False
            
    def get_task_status(self):
        """Get current task status by fetching all tasks and finding ours"""
        try:
            # Get all tasks
            response = requests.get(
                f"{BACKEND_URL}/api/sdlc/tasks",
                timeout=10
            )
            
            if response.status_code == 200:
                all_tasks = response.json()
                # Find our task by ID
                for task in all_tasks:
                    task_id = task.get('base_task', {}).get('id')
                    if task_id == self.task_id:
                        return task
                return None
            else:
                return None
                
        except Exception as e:
            self.print_warning(f"خطا در دریافت وضعیت: {e}")
            return None
            
    def format_duration(self, seconds):
        """Format duration in seconds to readable string"""
        if seconds < 60:
            return f"{seconds:.0f}s"
        elif seconds < 3600:
            minutes = seconds / 60
            return f"{minutes:.1f}min"
        else:
            hours = seconds / 3600
            return f"{hours:.1f}h"
            
    def print_stage_status(self, stage_name, stage_data):
        """Print stage status with colors"""
        status = stage_data.get('status', 'unknown')
        
        status_emoji = {
            'pending': '⏸️',
            'running': '🔄',
            'completed': '✅',
            'failed': '❌',
            'unknown': '❓'
        }
        
        status_color = {
            'pending': Colors.YELLOW,
            'running': Colors.CYAN,
            'completed': Colors.GREEN,
            'failed': Colors.RED,
            'unknown': Colors.YELLOW
        }
        
        emoji = status_emoji.get(status, '❓')
        color = status_color.get(status, Colors.YELLOW)
        
        print(f"  {color}{emoji} {stage_name:12} → {status:12}{Colors.ENDC}", end="")
        
        # Show timing if available
        if 'started_at' in stage_data and stage_data['started_at']:
            started = stage_data['started_at']
            if 'completed_at' in stage_data and stage_data['completed_at']:
                # Stage completed
                duration = "completed"
                print(f" {Colors.GREEN}({duration}){Colors.ENDC}")
            else:
                # Stage running
                print(f" {Colors.CYAN}(در حال اجرا...){Colors.ENDC}")
        else:
            print()
            
    def monitor_execution(self):
        """Monitor task execution with live updates"""
        self.print_header("🎬 شروع اجرای خودکار تسک")
        
        self.start_time = time.time()
        check_count = 0
        last_status = None
        
        while True:
            check_count += 1
            elapsed = time.time() - self.start_time
            
            # Clear previous status (simple version)
            print(f"\n{Colors.BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}")
            print(f"{Colors.BOLD}📊 بررسی #{check_count} - زمان سپری شده: {self.format_duration(elapsed)}{Colors.ENDC}")
            print(f"{Colors.BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}")
            
            # Get task status
            task_data = self.get_task_status()
            
            if not task_data:
                self.print_warning("نتوانستیم وضعیت تسک را دریافت کنیم")
                time.sleep(CHECK_INTERVAL)
                continue
                
            # Overall status
            overall_status = task_data.get('status', task_data.get('sdlc_status', 'unknown'))
            current_stage = task_data.get('current_stage', 'unknown')
            
            print(f"\n{Colors.BOLD}وضعیت کلی: {Colors.ENDC}", end="")
            
            if overall_status in ['done', 'completed']:
                print(f"{Colors.GREEN}{Colors.BOLD}✅ تکمیل شد{Colors.ENDC}")
            elif overall_status == 'failed':
                print(f"{Colors.RED}{Colors.BOLD}❌ شکست خورد{Colors.ENDC}")
            elif overall_status in ['running', 'analyzing', 'developing', 'testing']:
                print(f"{Colors.CYAN}{Colors.BOLD}🔄 در حال اجرا ({current_stage}){Colors.ENDC}")
            else:
                print(f"{Colors.YELLOW}{overall_status}{Colors.ENDC}")
                
            # Print stages based on task structure
            print(f"\n{Colors.BOLD}مراحل اجرا:{Colors.ENDC}")
            
            # Check for agent_results structure
            agent_results = task_data.get('agent_results', {})
            if agent_results:
                for stage_name, result in agent_results.items():
                    stage_status = 'completed' if result else 'unknown'
                    stage_data = {'status': stage_status, 'result': result}
                    self.print_stage_status(stage_name, stage_data)
            else:
                # Fallback to stages structure if exists
                stages = task_data.get('stages', {})
                if stages:
                    for stage_name, stage_data in stages.items():
                        self.print_stage_status(stage_name, stage_data)
                else:
                    # Show current stage at minimum
                    if current_stage:
                        print(f"  {Colors.CYAN}🔄 {current_stage:12} → {'running':12}{Colors.ENDC}")
                    
            # Check if completed or failed
            if overall_status in ['done', 'completed']:
                elapsed_total = time.time() - self.start_time
                self.print_header(f"🎊 تسک با موفقیت تکمیل شد! ({self.format_duration(elapsed_total)})")
                
                # Print summary
                print(f"{Colors.GREEN}{Colors.BOLD}خلاصه اجرا:{Colors.ENDC}")
                print(f"  • تسک: {self.task_id}")
                print(f"  • پروژه: {self.project_key}")
                print(f"  • زمان کل: {self.format_duration(elapsed_total)}")
                print(f"  • تعداد مراحل: {len(self.stages_completed)}")
                print(f"  • وضعیت: موفق ✅")
                
                return True
                
            elif overall_status == 'failed':
                self.print_header("💥 تسک با خطا مواجه شد")
                
                # Show which stage failed
                for stage_name, stage_data in stages.items():
                    if stage_data.get('status') == 'failed':
                        print(f"{Colors.RED}مرحله شکست خورده: {stage_name}{Colors.ENDC}")
                        if 'error' in stage_data:
                            print(f"{Colors.RED}خطا: {stage_data['error']}{Colors.ENDC}")
                            
                return False
                
            # Check timeout
            if elapsed > MAX_WAIT_TIME:
                self.print_error(f"تایم‌اوت! تسک بیش از {MAX_WAIT_TIME/60:.0f} دقیقه طول کشید")
                return False
                
            # Wait before next check
            print(f"\n{Colors.YELLOW}⏳ صبر {CHECK_INTERVAL} ثانیه تا بررسی بعدی...{Colors.ENDC}")
            time.sleep(CHECK_INTERVAL)
            
    def run(self):
        """Run complete workflow test"""
        self.print_header("🚀 تست خودکار Workflow کامل TaskLoom")
        
        print(f"{Colors.CYAN}این تست به صورت خودکار:{Colors.ENDC}")
        print("  1️⃣  چک می‌کند که Backend در حال اجرا باشد")
        print("  2️⃣  لیست مدل‌های Ollama موجود را دریافت می‌کند")
        print("  3️⃣  یک پروژه جدید ایجاد می‌کند")
        print("  4️⃣  یک تسک SDLC ایجاد می‌کند")
        print("  5️⃣  اجرای تسک را به صورت زنده مانیتور می‌کند")
        print("  6️⃣  نتیجه نهایی را نمایش می‌دهد")
        
        # Auto-start after 2 seconds
        print(f"\n{Colors.YELLOW}🚀 شروع خودکار در 2 ثانیه...{Colors.ENDC}")
        time.sleep(2)
        
        try:
            # Step 1: Check backend
            if not self.check_backend():
                return False
                
            # Step 2: Get available models
            model_name = self.get_available_models()
            if not model_name:
                self.print_warning("از مدل پیش‌فرض استفاده می‌شود: qwen2.5-coder:3b")
                model_name = "qwen2.5-coder:3b"
                
            # Step 3: Create project
            if not self.create_project(model_name):
                return False
                
            # Step 4: Create task
            if not self.create_sdlc_task():
                return False
                
            # Step 5: Monitor execution
            success = self.monitor_execution()
            
            return success
            
        except KeyboardInterrupt:
            self.print_warning("\n⚠️  تست توسط کاربر متوقف شد")
            return False
            
        except Exception as e:
            self.print_error(f"خطای غیرمنتظره: {e}")
            import traceback
            traceback.print_exc()
            return False


if __name__ == "__main__":
    print(f"""
{Colors.HEADER}{Colors.BOLD}╔══════════════════════════════════════════════════════════════════╗
║                                                                  ║
║           TaskLoom Complete Workflow Test                        ║
║           تست کامل خودکار TaskLoom                               ║
║                                                                  ║
╚══════════════════════════════════════════════════════════════════╝{Colors.ENDC}

{Colors.CYAN}پیش‌نیاز:{Colors.ENDC}
  • Backend باید در حال اجرا باشد (port 8000)
  • Ollama باید نصب و در حال اجرا باشد
  • حداقل یک مدل Ollama باید دانلود شده باشد

{Colors.YELLOW}نکته: این تست می‌تواند 2-5 دقیقه طول بکشد{Colors.ENDC}
    """)
    
    tester = TaskLoomWorkflowTest()
    success = tester.run()
    
    if success:
        print(f"\n{Colors.GREEN}{Colors.BOLD}═══════════════════════════════════════════════════════════════════")
        print(f"                    🎉 تست موفق بود! 🎉                        ")
        print(f"═══════════════════════════════════════════════════════════════════{Colors.ENDC}\n")
        sys.exit(0)
    else:
        print(f"\n{Colors.RED}{Colors.BOLD}═══════════════════════════════════════════════════════════════════")
        print(f"                    ❌ تست ناموفق بود                          ")
        print(f"═══════════════════════════════════════════════════════════════════{Colors.ENDC}\n")
        sys.exit(1)
