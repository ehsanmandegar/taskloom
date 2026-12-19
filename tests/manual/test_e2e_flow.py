"""
End-to-end test for complete project creation flow
"""

import sys
import asyncio
import tempfile
import json
from pathlib import Path

# Add app to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.project_conversation import ConversationService
from app.project_orchestration import ProjectOrchestrationService
from app.project_creation_models import (
    ProjectCreationConfig,
    ProjectSpecification,
    AIConfiguration
)


async def test_complete_flow():
    """Test complete flow from conversation to scaffolding"""
    
    print("=" * 60)
    print("END-TO-END PROJECT CREATION FLOW TEST")
    print("=" * 60)
    
    with tempfile.TemporaryDirectory() as tmpdir:
        conversations_dir = Path(tmpdir) / "conversations"
        orchestrations_dir = Path(tmpdir) / "orchestrations"
        projects_dir = Path(tmpdir) / "projects"
        
        # Step 1: Start Conversation
        print("\n1️⃣  Starting Conversation...")
        conv_service = ConversationService(conversations_dir)
        conversation = conv_service.create_conversation(
            initial_idea="I want to build a task management web app with React frontend and FastAPI backend",
            language="en"
        )
        print(f"   ✓ Conversation created: {conversation.session_id}")
        print(f"   ✓ Initial state: {conversation.state}")
        
        # Step 2: Simulate Conversation Progress
        print("\n2️⃣  Simulating Conversation...")
        # Manually update specification (simulating AI extraction)
        conversation.specification.project_name = "Task Manager"
        conversation.specification.project_id = "task-manager"
        conversation.specification.description = "A web-based task management application"
        conversation.specification.enabled_stages = ["frontend", "backend", "testing"]
        conversation.specification.stage_technologies = {
            "frontend": ["react"],
            "backend": ["fastapi"],
            "testing": ["pytest"]
        }
        conversation.specification.repository_strategy = "monorepo"
        conversation.state = "ready_to_finalize"
        conv_service._save_conversation(conversation)
        print(f"   ✓ Specification extracted")
        print(f"   ✓ Enabled stages: {conversation.specification.enabled_stages}")
        print(f"   ✓ Technologies: {conversation.specification.stage_technologies}")
        print(f"   ✓ Repository: {conversation.specification.repository_strategy}")
        
        # Step 3: Create Configuration
        print("\n3️⃣  Creating Configuration...")
        config = ProjectCreationConfig(
            specification=conversation.specification,
            base_directory=str(projects_dir),
            use_ai_discovery=False,  # Skip AI for test
            discovery_ai=AIConfiguration(
                role="discovery",
                provider_id="ollama",
                model_name="qwen3.5:0.8b"
            ),
            initialization_ai=AIConfiguration(
                role="initialization",
                provider_id="ollama",
                model_name="qwen3.5:0.8b"
            )
        )
        print(f"   ✓ Configuration created")
        print(f"   ✓ Base directory: {config.base_directory}")
        print(f"   ✓ AI discovery: {config.use_ai_discovery}")
        
        # Step 4: Create Orchestration
        print("\n4️⃣  Creating Orchestration...")
        orch_service = ProjectOrchestrationService(orchestrations_dir)
        orchestration = orch_service.create_orchestration(config)
        print(f"   ✓ Orchestration created: {orchestration.session_id}")
        print(f"   ✓ Total steps: {len(orchestration.steps)}")
        print(f"   ✓ Initial status: {orchestration.status}")
        
        # Print planned steps
        print("\n   Planned steps:")
        for i, step in enumerate(orchestration.steps, 1):
            print(f"     {i}. {step.description} ({step.step_type.value})")
        
        # Step 5: Execute Orchestration
        print("\n5️⃣  Executing Orchestration...")
        await orch_service.execute_orchestration(orchestration.session_id)
        
        # Reload to get final state
        orchestration = orch_service.get_orchestration(orchestration.session_id)
        print(f"   ✓ Orchestration completed")
        print(f"   ✓ Final status: {orchestration.status}")
        
        # Print step results
        print("\n   Step results:")
        for i, step in enumerate(orchestration.steps, 1):
            status_icon = "✓" if step.status == "completed" else "⊗" if step.status == "failed" else "○"
            print(f"     {status_icon} {step.description}: {step.status}")
            if step.error:
                print(f"       Error: {step.error}")
        
        # Step 6: Verify Project Structure
        print("\n6️⃣  Verifying Project Structure...")
        project_dir = projects_dir / "task-manager"
        
        expected_structure = {
            "Root": [
                "knowledge",
                "frontend",
                "backend",
                "testing",
                "README.md",
                ".gitignore"
            ],
            "Frontend": [
                "package.json",
                "vite.config.js",
                "index.html",
                "src/main.jsx",
                "src/App.jsx",
                ".gitignore",
                "README.md"
            ],
            "Backend": [
                "requirements.txt",
                "main.py",
                "config.py",
                ".env.example",
                ".gitignore",
                "README.md"
            ],
            "Testing": [
                "requirements.txt",
                "pytest.ini",
                "tests/test_example.py",
                ".gitignore",
                "README.md"
            ]
        }
        
        all_verified = True
        
        # Check root
        print(f"\n   Root directory ({project_dir}):")
        for item in expected_structure["Root"]:
            path = project_dir / item
            exists = path.exists()
            status = "✓" if exists else "✗"
            print(f"     {status} {item}")
            if not exists:
                all_verified = False
        
        # Check frontend
        frontend_dir = project_dir / "frontend"
        print(f"\n   Frontend directory ({frontend_dir}):")
        for item in expected_structure["Frontend"]:
            path = frontend_dir / item
            exists = path.exists()
            status = "✓" if exists else "✗"
            print(f"     {status} {item}")
            if not exists:
                all_verified = False
        
        # Check backend
        backend_dir = project_dir / "backend"
        print(f"\n   Backend directory ({backend_dir}):")
        for item in expected_structure["Backend"]:
            path = backend_dir / item
            exists = path.exists()
            status = "✓" if exists else "✗"
            print(f"     {status} {item}")
            if not exists:
                all_verified = False
        
        # Check testing
        testing_dir = project_dir / "testing"
        print(f"\n   Testing directory ({testing_dir}):")
        for item in expected_structure["Testing"]:
            path = testing_dir / item
            exists = path.exists()
            status = "✓" if exists else "✗"
            print(f"     {status} {item}")
            if not exists:
                all_verified = False
        
        # Step 7: Verify Content Interpolation
        print("\n7️⃣  Verifying Content Interpolation...")
        
        # Check React package.json
        frontend_package = frontend_dir / "package.json"
        if frontend_package.exists():
            content = frontend_package.read_text()
            package_data = json.loads(content)
            
            # Package name uses project_id (task-manager), not project_name (Task Manager)
            # Because package.json names should not have spaces
            expected_name = f"{conversation.specification.project_id}-frontend"
            has_correct_name = package_data.get("name") == expected_name
            status = "✓" if has_correct_name else "✗"
            print(f"   {status} Frontend package.json name: {package_data.get('name')} (expected: {expected_name})")
            if not has_correct_name:
                all_verified = False
        
        # Check FastAPI main.py
        backend_main = backend_dir / "main.py"
        if backend_main.exists():
            content = backend_main.read_text()
            has_project_name = "Task Manager" in content
            status = "✓" if has_project_name else "✗"
            print(f"   {status} Backend main.py contains project name")
            if not has_project_name:
                all_verified = False
        
        # Check React App.jsx
        react_app = frontend_dir / "src" / "App.jsx"
        if react_app.exists():
            content = react_app.read_text()
            has_welcome = "Task Manager" in content
            status = "✓" if has_welcome else "✗"
            print(f"   {status} React App.jsx contains welcome message")
            if not has_welcome:
                all_verified = False
        
        # Step 8: Summary
        print("\n" + "=" * 60)
        if all_verified and orchestration.status == "completed":
            print("✅ END-TO-END TEST PASSED!")
            print(f"   • Conversation: {conversation.session_id}")
            print(f"   • Orchestration: {orchestration.session_id}")
            print(f"   • Project: {project_dir}")
            print(f"   • Stages: {len(orchestration.config.specification.enabled_stages)}")
            print(f"   • Steps completed: {len([s for s in orchestration.steps if s.status == 'completed'])}/{len(orchestration.steps)}")
            return True
        else:
            print("❌ END-TO-END TEST FAILED!")
            if orchestration.status != "completed":
                print(f"   • Orchestration status: {orchestration.status}")
            if not all_verified:
                print(f"   • Structure verification failed")
            return False


if __name__ == "__main__":
    try:
        result = asyncio.run(test_complete_flow())
        sys.exit(0 if result else 1)
    except Exception as exc:
        print(f"\n❌ Test failed with exception: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
