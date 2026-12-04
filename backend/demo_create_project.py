"""
Demonstration: Create a real project using the system
"""

import sys
import asyncio
from pathlib import Path

# Add app to path
sys.path.insert(0, str(Path(__file__).parent))

from app.project_creation_models import (
    ProjectCreationConfig,
    ProjectSpecification,
    AIConfiguration
)
from app.project_orchestration import ProjectOrchestrationService


async def create_demo_project():
    """Create a demo project to showcase the system"""
    
    print("\n" + "="*60)
    print("TASKLOOM ENHANCED PROJECT CREATION - LIVE DEMO")
    print("="*60)
    
    # Configuration
    spec = ProjectSpecification(
        project_name="Blog Platform",
        project_id="blog-platform",
        description="A modern blogging platform with Next.js and Django",
        enabled_stages=["frontend", "backend", "testing"],
        stage_technologies={
            "frontend": ["nextjs"],
            "backend": ["django"],
            "testing": ["playwright"]
        },
        repository_strategy="monorepo"
    )
    
    config = ProjectCreationConfig(
        specification=spec,
        base_directory=str(Path.cwd().parent / "demo-projects"),
        use_ai_discovery=False,
        discovery_ai=AIConfiguration(
            role="discovery",
            provider_id="ollama",
            model_name="llama3.2"
        ),
        initialization_ai=AIConfiguration(
            role="initialization",
            provider_id="ollama",
            model_name="qwen3.5:0.8b"
        )
    )
    
    print("\n📋 PROJECT SPECIFICATION")
    print(f"   Name: {spec.project_name}")
    print(f"   ID: {spec.project_id}")
    print(f"   Description: {spec.description}")
    print(f"   Stages: {', '.join(spec.enabled_stages)}")
    print(f"   Technologies:")
    for stage, techs in spec.stage_technologies.items():
        print(f"     • {stage}: {', '.join(techs)}")
    print(f"   Repository: {spec.repository_strategy}")
    print(f"   Location: {config.base_directory}")
    
    # Create orchestration
    print("\n🎯 CREATING ORCHESTRATION...")
    storage_path = Path("data/demo-orchestrations")
    service = ProjectOrchestrationService(storage_path)
    orchestration = service.create_orchestration(config)
    
    print(f"   ✓ Orchestration ID: {orchestration.session_id}")
    print(f"   ✓ Total steps: {len(orchestration.steps)}")
    
    # Show planned steps
    print("\n📝 PLANNED STEPS:")
    for i, step in enumerate(orchestration.steps, 1):
        print(f"   {i}. {step.description}")
    
    # Execute
    print("\n⚙️  EXECUTING...")
    print("-" * 60)
    
    # Execute with progress updates
    start_time = asyncio.get_event_loop().time()
    
    async def show_progress():
        """Show progress updates"""
        last_step = None
        while True:
            orch = service.get_orchestration(orchestration.session_id)
            
            for step in orch.steps:
                if step.status == "running" and step.step_id != last_step:
                    print(f"   ⟳ {step.description}...")
                    last_step = step.step_id
                elif step.status == "completed" and step.step_id != last_step:
                    print(f"   ✓ {step.description}")
                    last_step = step.step_id
                elif step.status == "failed":
                    print(f"   ✗ {step.description}: {step.error}")
                    last_step = step.step_id
            
            if orch.status in ("completed", "failed", "cancelled"):
                break
            
            await asyncio.sleep(0.1)
    
    # Run both in parallel
    await asyncio.gather(
        service.execute_orchestration(orchestration.session_id),
        show_progress()
    )
    
    end_time = asyncio.get_event_loop().time()
    duration = end_time - start_time
    
    # Final status
    orchestration = service.get_orchestration(orchestration.session_id)
    
    print("-" * 60)
    print(f"\n{'✅ SUCCESS!' if orchestration.status == 'completed' else '❌ FAILED'}")
    print(f"   Duration: {duration:.2f}s")
    print(f"   Status: {orchestration.status}")
    
    if orchestration.status == "completed":
        project_dir = Path(config.base_directory) / spec.project_id
        
        print(f"\n📦 PROJECT CREATED")
        print(f"   Location: {project_dir}")
        
        # Count files
        file_count = sum(1 for _ in project_dir.rglob("*") if _.is_file())
        print(f"   Files: {file_count}")
        
        # Show structure
        print(f"\n📂 STRUCTURE:")
        
        def print_tree(path, prefix="", max_depth=2, current_depth=0):
            """Print directory tree"""
            if current_depth >= max_depth:
                return
            
            try:
                items = sorted(path.iterdir(), key=lambda x: (not x.is_dir(), x.name))
                for i, item in enumerate(items):
                    is_last = i == len(items) - 1
                    current_prefix = "└── " if is_last else "├── "
                    print(f"{prefix}{current_prefix}{item.name}")
                    
                    if item.is_dir() and item.name not in [".git", "node_modules", "__pycache__", "venv"]:
                        extension = "    " if is_last else "│   "
                        print_tree(item, prefix + extension, max_depth, current_depth + 1)
            except PermissionError:
                pass
        
        print_tree(project_dir)
        
        # Show README
        readme = project_dir / "README.md"
        if readme.exists():
            print(f"\n📄 ROOT README.md (first 10 lines):")
            lines = readme.read_text(encoding='utf-8').split('\n')[:10]
            for line in lines:
                print(f"   {line}")
        
        # Show frontend package.json
        frontend_package = project_dir / "frontend" / "package.json"
        if frontend_package.exists():
            print(f"\n📄 FRONTEND package.json:")
            import json
            data = json.loads(frontend_package.read_text())
            print(f"   Name: {data.get('name')}")
            print(f"   Scripts: {', '.join(data.get('scripts', {}).keys())}")
            print(f"   Dependencies: {len(data.get('dependencies', {}))} packages")
        
        # Show backend requirements
        backend_reqs = project_dir / "backend" / "requirements.txt"
        if backend_reqs.exists():
            print(f"\n📄 BACKEND requirements.txt:")
            reqs = backend_reqs.read_text().strip().split('\n')
            for req in reqs[:5]:
                print(f"   • {req}")
            if len(reqs) > 5:
                print(f"   ... and {len(reqs) - 5} more")
        
        print(f"\n🚀 NEXT STEPS:")
        print(f"   1. cd {project_dir}")
        print(f"   2. cd frontend && npm install && npm run dev")
        print(f"   3. cd backend && pip install -r requirements.txt && python manage.py runserver")
        print(f"   4. Open http://localhost:3000")
        
        print("\n" + "="*60)
        print("✨ Your production-ready project is ready to run!")
        print("="*60 + "\n")
        
        return True
    else:
        print(f"\n❌ Project creation failed: {orchestration.error}")
        return False


if __name__ == "__main__":
    try:
        result = asyncio.run(create_demo_project())
        sys.exit(0 if result else 1)
    except KeyboardInterrupt:
        print("\n\n⚠️  Interrupted by user")
        sys.exit(130)
    except Exception as exc:
        print(f"\n❌ Error: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
