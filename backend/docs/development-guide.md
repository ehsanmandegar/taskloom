# Backend Development Guide

## Development Environment

### Prerequisites
- Python 3.10 or higher
- Git
- Virtual environment (`.venv`)

### Setup
```powershell
# Create and activate virtual environment
python -m venv .venv
.venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run tests to verify setup
cd backend
..\venv\Scripts\python.exe -m pytest tests/
```

## Project Structure

### Module Organization

```
backend/
└── app/
    ├── config.py          # Configuration
    ├── models.py          # Data models
    ├── main.py            # FastAPI app
    ├── services.py        # Business logic
    ├── sdlc_*.py          # SDLC subsystem
    ├── git_*.py           # Git subsystem
    └── ...
```

### Key Principles

1. **Separation of Concerns**:
   - `models.py` - Data structures only, no logic
   - `services.py` - Business logic, orchestration
   - `main.py` - HTTP layer, routing, middleware

2. **Async First**:
   - Use `async def` for I/O operations
   - Use `asyncio.create_task()` for background tasks
   - Use `concurrent.futures.ThreadPoolExecutor` for CPU-bound work

3. **Type Safety**:
   - Use Pydantic models for all data structures
   - Use type hints for all function signatures
   - Run mypy for type checking

## Coding Standards

### Code Style

- **Line Length**: 120 characters maximum
- **Imports**: Grouped (stdlib, third-party, local), sorted alphabetically
- **Naming**:
  - Functions: `snake_case`
  - Classes: `PascalCase`
  - Constants: `UPPER_SNAKE_CASE`
  - Private: Leading underscore `_private_method`

### Documentation

- **Docstrings**: Use for all public functions and classes
- **Format**: Google style docstrings
- **Comments**: Explain "why", not "what"

Example:
```python
async def prepare_task_branch(task: SDLCTask, workdir: Path, base_branch: str = SANDBOX,
                               token: str | None = None, auto_stash: bool = False,
                               strategy: str = "multi_repository", stage: str = "") -> TaskRepo | None:
    """Prepare task branch based on repository strategy.
    
    Monorepo: Creates stage branch ({task_id}-{stage}) from integration branch
    Multi-repo: Creates task branch ({task_id}) from sandbox
    
    Args:
        task: SDLC task being prepared
        workdir: Working directory for Git operations
        base_branch: Base branch to branch from
        token: Optional GitHub token
        auto_stash: Whether to auto-stash uncommitted changes
        strategy: Repository strategy ("monorepo" or "multi_repository")
        stage: Stage name for monorepo branch naming
        
    Returns:
        TaskRepo with branch information, or None if no repository
        
    Raises:
        GitFlowError: If Git operation fails
    """
```

### Error Handling

1. **Use Specific Exceptions**:
   ```python
   class GitFlowError(Exception):
       """Git operation failed."""
   
   class MergeConflictError(GitFlowError):
       """Merge resulted in conflicts."""
   ```

2. **Context in Error Messages**:
   ```python
   raise GitFlowError(f"Failed to create branch '{branch_name}' from '{base}': {error}")
   ```

3. **Propagate or Handle, Don't Silence**:
   ```python
   # Good
   try:
       result = await risky_operation()
   except SpecificError as e:
       log.error(f"Operation failed: {e}")
       raise  # Propagate if caller should handle
   
   # Bad
   try:
       result = await risky_operation()
   except Exception:
       pass  # Silent failure, never do this
   ```

## Testing

### Test Organization

- **Unit Tests**: Test individual functions in isolation
- **Integration Tests**: Test interactions between components
- **API Tests**: Test HTTP endpoints

### Writing Tests

```python
import pytest
from backend.app.models import SDLCTask, TaskStatus

def test_task_creation():
    """Test that task is created with correct defaults."""
    task = SDLCTask(
        base_task=BaseTask(task_id="TEST-001", request="Test request")
    )
    assert task.base_task.status == TaskStatus.created
    assert task.active_stage == "analysis"

@pytest.mark.asyncio
async def test_async_operation():
    """Test async operation."""
    result = await some_async_function()
    assert result.success
```

### Running Tests

```powershell
# All tests
..\venv\Scripts\python.exe -m pytest tests/

# Specific test file
..\venv\Scripts\python.exe -m pytest tests/test_api.py

# Specific test function
..\venv\Scripts\python.exe -m pytest tests/test_api.py::test_health_check

# With coverage
..\venv\Scripts\python.exe -m pytest --cov=app --cov-report=html tests/

# Verbose output
..\venv\Scripts\python.exe -m pytest -v tests/

# Stop on first failure
..\venv\Scripts\python.exe -m pytest -x tests/
```

## Common Patterns

### Async Context Managers

```python
from contextlib import asynccontextmanager

@asynccontextmanager
async def repo_lock(repo_path: Path):
    """Lock repository for exclusive access."""
    lock = await acquire_lock(repo_path)
    try:
        yield lock
    finally:
        await release_lock(lock)

# Usage
async with repo_lock(repo_path) as lock:
    # Safe to modify repository
    pass
```

### Background Tasks

```python
# Create background task
task = asyncio.create_task(long_running_operation())

# Store reference to avoid garbage collection
background_tasks.add(task)
task.add_done_callback(background_tasks.discard)
```

### Pydantic Models

```python
from pydantic import BaseModel, Field, field_validator

class TaskRequest(BaseModel):
    task_id: str = Field(min_length=2, max_length=80)
    request: str = Field(min_length=5)
    
    @field_validator("task_id")
    @classmethod
    def validate_task_id(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Task ID cannot be empty")
        return value
```

## Debugging

### Logging

```python
import logging

log = logging.getLogger(__name__)

log.debug("Detailed information for debugging")
log.info("General information")
log.warning("Warning message")
log.error("Error occurred", exc_info=True)  # Include traceback
```

### FastAPI Debug Mode

```python
# In main.py
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8003, reload=True)
```

### Interactive Debugging

```python
# Add breakpoint
import pdb; pdb.set_trace()

# Or with asyncio support
import ipdb; ipdb.set_trace()
```

## Performance Considerations

### Avoid Blocking Operations

```python
# Bad - blocks event loop
def blocking_operation():
    time.sleep(10)
    return result

# Good - run in executor
async def async_operation():
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(None, blocking_operation)
    return result
```

### Use Connection Pooling

```python
# Reuse HTTP sessions
session = aiohttp.ClientSession()
# Use session for multiple requests
# Close when done: await session.close()
```

### Batch Operations

```python
# Bad - N+1 queries
for item in items:
    result = await fetch_one(item)

# Good - single batch operation
results = await fetch_many(items)
```

## Security

### Input Validation

- **Always validate user input** with Pydantic models
- **Never trust file paths** - validate against workspace
- **Sanitize shell commands** - use subprocess safely

### Secret Management

```python
# Use secret store, never hardcode
from app.secret_store import get_github_token

token = get_github_token(user_id)
```

### Path Traversal Prevention

```python
def safe_path(base: Path, user_path: str) -> Path:
    """Resolve path safely within base directory."""
    resolved = (base / user_path).resolve()
    if not resolved.is_relative_to(base):
        raise ValueError("Path traversal attempt detected")
    return resolved
```

## Git Operations

### Always Use Context Managers

```python
from app.git_flow import GitRepo

async with GitRepo(repo_path, token) as repo:
    await repo.create_branch("feature-branch")
    await repo.commit("Add feature")
```

### Handle Conflicts Gracefully

```python
try:
    await repo.merge(source_branch)
except MergeConflictError as e:
    # Return conflict info to user
    return {"status": "conflict", "files": e.conflicted_files}
```

## Common Pitfalls

### Mutable Default Arguments

```python
# Bad
def process(items=[]):
    items.append(1)

# Good
def process(items=None):
    if items is None:
        items = []
    items.append(1)
```

### Async Generator Cleanup

```python
# Always use async with for async generators
async with stream_events() as events:
    async for event in events:
        yield event
```

### File Handle Leaks

```python
# Bad
f = open("file.txt")
content = f.read()
# f never closed

# Good
with open("file.txt") as f:
    content = f.read()
```

## Resources

- **FastAPI Docs**: https://fastapi.tiangolo.com/
- **Pydantic Docs**: https://docs.pydantic.dev/
- **Python Async**: https://docs.python.org/3/library/asyncio.html
- **pytest**: https://docs.pytest.org/

## Questions?

For architectural questions, see:
- `architecture.md` - Backend architecture
- `../../analysis/docs/architecture/architecture.md` - Overall system architecture

For testing questions, see:
- `testing-guide.md` - Testing strategy and guidelines

