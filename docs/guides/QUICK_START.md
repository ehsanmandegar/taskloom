# TaskLoom Enhanced Project Creation - Quick Start

Get up and running with the enhanced project creation system in minutes.

---

## 🚀 For Users

### Create Your First Project

1. **Start the backend**:
```bash
cd backend
uvicorn app.main:app --reload
```

2. **Start the frontend**:
```bash
cd frontend
npm install  # First time only
npm run dev
```

3. **Open TaskLoom**: http://localhost:3000

4. **Navigate to Project Builder**:
   - Click "New Project" or similar
   - Choose "AI-Assisted" mode

5. **Describe your project**:
```
"I want to build a task management web app with React frontend and FastAPI backend"
```

6. **Follow the wizard**:
   - Review extracted specification
   - Select technologies
   - Choose repository strategy
   - Configure AI (optional)
   - Review and create

7. **Watch progress**:
   - Real-time updates via SSE
   - See each step complete
   - Get notified when done

8. **Your project is ready**!
```bash
cd ~/taskloom-projects/task-manager
cd frontend && npm install && npm run dev
# Frontend runs on http://localhost:3000

cd backend && pip install -r requirements.txt && uvicorn main:app --reload
# Backend runs on http://localhost:8000
```

---

## 🧪 For Testers

### Run All Tests

```bash
# Backend tests
cd backend

# Unit tests (scaffolding)
python test_scaffolding.py

# End-to-end test
python test_e2e_flow.py

# Live demo
python demo_create_project.py
```

### Expected Results
```
✅ Template registry test passed
✅ React scaffolding test passed
✅ FastAPI scaffolding test passed
✅ Monorepo scaffolding test passed
✅ END-TO-END TEST PASSED!
✅ Demo project created in <1s
```

---

## 🔧 For Developers

### Add a New Technology Template

1. **Open template registry**:
```bash
backend/app/scaffolding/template_registry.py
```

2. **Add template method**:
```python
def _register_svelte_template(self):
    """Register Svelte template"""
    template = Template(
        technology="svelte",
        stage="frontend",
        files={
            "package.json": """{
  "name": "{{project_id}}-frontend",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  },
  "devDependencies": {
    "svelte": "^4.0.0",
    "vite": "^5.0.0",
    "@sveltejs/vite-plugin-svelte": "^3.0.0"
  }
}""",
            "vite.config.js": """import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  server: { port: 3000 }
})
""",
            "src/App.svelte": """<script>
  export let name = '{{project_name}}';
</script>

<main>
  <h1>Welcome to {name}</h1>
</main>
""",
            "src/main.js": """import App from './App.svelte'

const app = new App({
  target: document.getElementById('app')
})

export default app
""",
            "index.html": """<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>{{project_name}}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
""",
            ".gitignore": """node_modules
dist
.DS_Store
""",
            "README.md": """# {{project_name}} Frontend

Svelte application.

## Setup
```bash
npm install
```

## Development
```bash
npm run dev
```
"""
        },
        commands=["npm install"],
        dependencies={"npm": ["svelte", "vite"]},
        metadata={"package_manager": "npm", "dev_port": 3000}
    )
    self.register_template(template)
```

3. **Register in constructor**:
```python
def _register_all_templates(self):
    # Existing templates...
    self._register_svelte_template()  # Add this line
```

4. **Test it**:
```python
# backend/test_svelte.py
from app.scaffolding import Scaffolder
import tempfile
from pathlib import Path

scaffolder = Scaffolder()
with tempfile.TemporaryDirectory() as tmpdir:
    result = scaffolder.scaffold_stage(
        project_dir=Path(tmpdir),
        stage="frontend",
        technologies=["svelte"],
        variables={"project_name": "Test", "project_id": "test"},
        create_subdirs=True
    )
    print(f"Created {result['file_count']} files")
    # Verify files exist
```

5. **Update technology registry** (optional):
```python
# backend/app/technology_registry.py
Technology(
    id="svelte",
    name="Svelte",
    category=TechnologyCategory.frontend_framework,
    compatible_stages=["frontend"],
    description="Cybernetically enhanced web apps",
    icon="svelte",
    documentation_url="https://svelte.dev"
)
```

Done! Your new template is ready to use.

---

## 📡 API Usage

### Via HTTP

```bash
# Get all templates
curl http://localhost:8000/api/project-creation/templates

# Get template details
curl http://localhost:8000/api/project-creation/templates/react/frontend

# Start conversation
curl -X POST http://localhost:8000/api/project-creation/conversations \
  -H "Content-Type: application/json" \
  -d '{"initial_idea": "Task management app", "language": "en"}'

# Create project
curl -X POST http://localhost:8000/api/project-creation/create \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "specification": {
        "project_name": "My App",
        "project_id": "my-app",
        "enabled_stages": ["frontend", "backend"],
        "stage_technologies": {
          "frontend": ["react"],
          "backend": ["fastapi"]
        },
        "repository_strategy": "monorepo"
      }
    }
  }'

# Stream progress
curl -N http://localhost:8000/api/project-creation/progress/{session_id}/stream
```

### Via Python

```python
from app.project_orchestration import ProjectOrchestrationService
from app.project_creation_models import (
    ProjectCreationConfig,
    ProjectSpecification,
    AIConfiguration
)
from pathlib import Path

# Create specification
spec = ProjectSpecification(
    project_name="My App",
    project_id="my-app",
    enabled_stages=["frontend", "backend"],
    stage_technologies={
        "frontend": ["react"],
        "backend": ["fastapi"]
    },
    repository_strategy="monorepo"
)

# Create configuration
config = ProjectCreationConfig(
    specification=spec,
    base_directory="./projects",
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

# Create orchestration
service = ProjectOrchestrationService(Path("data/orchestrations"))
orchestration = service.create_orchestration(config)

# Execute
import asyncio
asyncio.run(service.execute_orchestration(orchestration.session_id))

# Get result
final = service.get_orchestration(orchestration.session_id)
print(f"Status: {final.status}")
print(f"Project: {config.base_directory}/{spec.project_id}")
```

---

## 🐛 Troubleshooting

### "Template not found"
**Problem**: `No template found for {technology} in {stage}`

**Solution**: 
- Check technology name is lowercase
- Verify technology is registered in template_registry.py
- Check stage compatibility

### "Directory already exists"
**Problem**: `FileExistsError` when creating project

**Solution**:
- Delete existing directory
- Use different project_id
- Check base_directory path

### "npm install failed"
**Problem**: Setup commands fail during scaffolding

**Solution**:
- Check network connectivity
- Verify npm/pip is installed
- Run commands manually to see detailed error
- Increase timeout in `execute_setup_commands()`

### "Orchestration stuck"
**Problem**: Progress shows "running" but nothing happens

**Solution**:
- Check backend logs for errors
- Verify asyncio event loop is running
- Cancel orchestration and try again
- Check file permissions in target directory

### "SSE stream not working"
**Problem**: No progress updates in UI

**Solution**:
- Check CORS configuration
- Verify endpoint returns `text/event-stream`
- Check browser network tab for stream
- Try direct curl to test endpoint

---

## 📁 Project Structure

```
backend/app/
├── scaffolding/
│   ├── __init__.py
│   ├── template_registry.py    # 11 templates here
│   └── scaffolder.py            # Scaffolding logic
├── project_conversation.py      # Conversation service
├── project_orchestration.py     # Orchestration engine
├── project_creation_models.py   # Data models
├── technology_registry.py       # 40+ technologies
└── main.py                      # API endpoints

frontend/src/
├── project_conversation.jsx     # Chat UI
├── technology_selector.jsx      # Tech dropdowns
├── repository_strategy.jsx      # Repo strategy cards
├── ai_configuration.jsx         # AI config panel
├── project_creation_review.jsx  # Review screen
├── project_creation_progress.jsx # Progress visualization
└── project_builder.jsx          # Main wizard

tests/
├── test_scaffolding.py          # Unit tests
├── test_e2e_flow.py             # E2E test
└── demo_create_project.py       # Live demo
```

---

## 🔗 Key Files

| File | Purpose | Lines |
|------|---------|-------|
| `template_registry.py` | Technology templates | 650 |
| `scaffolder.py` | Scaffolding logic | 350 |
| `project_orchestration.py` | Orchestration engine | 500 |
| `project_conversation.py` | Conversation service | 300 |
| `project_creation_models.py` | Data models | 380 |
| `technology_registry.py` | Technology catalog | 350 |
| `project_creation_progress.jsx` | Progress UI | 450 |

---

## 📚 Documentation

- **SYSTEM_ARCHITECTURE.md** - Complete system design
- **SCAFFOLDING_SYSTEM.md** - Scaffolding details
- **COMPLETE_SYSTEM_SUMMARY.md** - Master overview
- **FINAL_ACHIEVEMENTS.md** - Accomplishments
- **QUICK_START.md** - This document

---

## 💡 Tips

### Performance
- Scaffolding is fast (<1s), setup commands are slow (npm install)
- Use `execute_setup_commands()` separately to avoid blocking
- Background tasks run via asyncio, don't block main thread

### Templates
- Use `{{project_id}}` for package names (no spaces)
- Use `{{project_name}}` for display text
- Keep templates minimal, users can extend later
- Test templates with different variable values

### Debugging
- Check `data/orchestrations/{session_id}.json` for state
- Backend logs show step execution details
- Frontend network tab shows SSE stream
- Use demo script to test without UI

### Extension
- Add templates in one place (template_registry.py)
- Register in `_register_all_templates()`
- Update technology_registry.py for UI integration
- Test with unit test before integration

---

## 🎓 Learn More

### Concepts
- **Orchestration**: Step-by-step project creation with progress tracking
- **Scaffolding**: Template-based file generation
- **SSE**: Server-Sent Events for real-time updates
- **Template Variables**: Dynamic content interpolation

### Architecture
- **Service-oriented**: Separate services for conversation, orchestration, scaffolding
- **Event-driven**: SSE for async updates
- **State machine**: Conversation flow management
- **Template pattern**: Reusable project structures

### Technologies
- **Backend**: FastAPI, Pydantic, asyncio
- **Frontend**: React, SSE
- **Storage**: File-based JSON
- **Testing**: pytest, asyncio

---

## 🤝 Contributing

### Adding Templates
1. Create template in `template_registry.py`
2. Add registration call
3. Write unit test
4. Update documentation
5. Submit PR

### Fixing Bugs
1. Write failing test
2. Fix bug
3. Verify test passes
4. Update changelog
5. Submit PR

### Documentation
1. Keep docs in sync with code
2. Add examples for new features
3. Update API docs
4. Add screenshots when possible

---

## 📞 Support

### Questions?
- Check documentation first
- Review test files for examples
- Inspect generated projects
- Check backend logs

### Issues?
- Run tests to verify system health
- Check troubleshooting section
- Review error messages
- Create detailed bug report

---

## ✅ Checklist

### For Users
- [ ] Backend running
- [ ] Frontend running
- [ ] Can start conversation
- [ ] Can select technologies
- [ ] Can create project
- [ ] Can see progress
- [ ] Generated project works

### For Developers
- [ ] Code is documented
- [ ] Tests are passing
- [ ] Templates are tested
- [ ] API is documented
- [ ] Changes are logged

### For Deployment
- [ ] All tests pass
- [ ] UI is polished
- [ ] Documentation complete
- [ ] Performance tested
- [ ] Security reviewed

---

**You're ready to create amazing projects with TaskLoom!** 🚀

*Last Updated: December 4, 2026*
