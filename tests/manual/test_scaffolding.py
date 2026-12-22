"""
Quick test for scaffolding system
"""

import sys
import tempfile
from pathlib import Path

# Add app to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.scaffolding import Scaffolder


def test_react_scaffold():
    """Test React scaffolding"""
    scaffolder = Scaffolder()
    
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)
        
        result = scaffolder.scaffold_stage(
            project_dir=project_dir,
            stage="frontend",
            technologies=["react"],
            variables={
                "project_name": "test-app",
                "project_id": "test-app",
                "stage": "frontend"
            },
            create_subdirs=True
        )
        
        print("React Scaffolding Result:")
        print(f"Status: {result['status']}")
        print(f"Files created: {result['file_count']}")
        print(f"Files: {', '.join(result['files_created'][:5])}")
        
        # Verify key files exist
        frontend_dir = project_dir / "frontend"
        assert (frontend_dir / "package.json").exists()
        assert (frontend_dir / "src" / "App.jsx").exists()
        assert (frontend_dir / "vite.config.js").exists()
        
        # Check content interpolation
        package_json = (frontend_dir / "package.json").read_text()
        assert "test-app-frontend" in package_json
        
        print("✓ React scaffolding test passed")


def test_fastapi_scaffold():
    """Test FastAPI scaffolding"""
    scaffolder = Scaffolder()
    
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)
        
        result = scaffolder.scaffold_stage(
            project_dir=project_dir,
            stage="backend",
            technologies=["fastapi"],
            variables={
                "project_name": "test-api",
                "project_id": "test-api",
                "stage": "backend"
            },
            create_subdirs=True
        )
        
        print("\nFastAPI Scaffolding Result:")
        print(f"Status: {result['status']}")
        print(f"Files created: {result['file_count']}")
        
        # Verify key files exist
        backend_dir = project_dir / "backend"
        assert (backend_dir / "main.py").exists()
        assert (backend_dir / "requirements.txt").exists()
        
        # Check content interpolation
        main_py = (backend_dir / "main.py").read_text()
        assert "test-api" in main_py
        
        print("✓ FastAPI scaffolding test passed")


def test_monorepo_scaffold():
    """Test monorepo scaffolding"""
    scaffolder = Scaffolder()
    
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)
        
        result = scaffolder.scaffold_monorepo(
            project_dir=project_dir,
            stages={
                "frontend": ["react"],
                "backend": ["fastapi"],
                "testing": ["pytest"]
            },
            variables={
                "project_name": "full-stack-app",
                "project_id": "full-stack-app"
            }
        )
        
        print("\nMonorepo Scaffolding Result:")
        print(f"Strategy: {result['strategy']}")
        print(f"Success count: {result['success_count']}")
        print(f"Total files: {result['total_files']}")
        print(f"Stages: {', '.join(result['stages'].keys())}")
        
        # Verify structure
        assert (project_dir / "frontend").exists()
        assert (project_dir / "backend").exists()
        assert (project_dir / "testing").exists()
        assert (project_dir / "README.md").exists()
        
        print("✓ Monorepo scaffolding test passed")


def test_template_registry():
    """Test template registry"""
    scaffolder = Scaffolder()
    
    # Get frontend technologies
    frontend_techs = scaffolder.get_available_technologies("frontend")
    print("\nFrontend Technologies:")
    print(", ".join(frontend_techs))
    assert "react" in frontend_techs
    assert "vue" in frontend_techs
    assert "nextjs" in frontend_techs
    
    # Get backend technologies
    backend_techs = scaffolder.get_available_technologies("backend")
    print("\nBackend Technologies:")
    print(", ".join(backend_techs))
    assert "fastapi" in backend_techs
    assert "django" in backend_techs
    assert "express" in backend_techs
    
    # Get template info
    info = scaffolder.get_template_info("react", "frontend")
    print("\nReact Template Info:")
    print(f"Technology: {info['technology']}")
    print(f"Stage: {info['stage']}")
    print(f"File count: {info['file_count']}")
    print(f"Package manager: {info['metadata']['package_manager']}")
    
    print("✓ Template registry test passed")


if __name__ == "__main__":
    print("Testing Scaffolding System\n" + "="*50)
    
    try:
        test_template_registry()
        test_react_scaffold()
        test_fastapi_scaffold()
        test_monorepo_scaffold()
        
        print("\n" + "="*50)
        print("✓ All tests passed!")
        
    except Exception as exc:
        print(f"\n✗ Test failed: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
