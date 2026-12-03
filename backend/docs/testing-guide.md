# Backend Testing Guide

## Overview

Backend tests validate the implementation correctness of TaskLoom's backend components. These are white-box tests that have full access to implementation details.

## Testing Philosophy

### What Backend Tests Should Do

✅ **Validate Implementation**:
- Business logic correctness
- Algorithm behavior
- Data transformations
- Internal integrations

✅ **Test API Contracts**:
- Endpoint behavior
- Request validation
- Response formats
- Error responses

✅ **Verify Internal Operations**:
- Git operations
- File operations
- State transitions
- Background tasks

### What Backend Tests Should NOT Do

❌ **Validate User Requirements**: That's QA's responsibility
❌ **Test End-to-End Workflows**: That's QA's integration tests
❌ **Verify Business Value**: That's QA's acceptance tests

## Test Organization

```
backend/tests/
├── test_api.py                 # API endpoint tests
├── test_command_stdin.py       # Command execution tests
├── test_git_flow.py            # Git operations tests
├── test_multi_provider.py      # Agent provider tests
├── test_packaging.py           # Packaging tests
├── test_project_builder.py     # Project creation tests
├── test_project_delete.py      # Project deletion tests
├── test_project_repository.py  # Project repository tests
├── test_releases.py            # Release management tests
├── test_run_guides.py          # Guide execution tests
├── test_sdlc_*.py              # SDLC workflow tests
├── test_secret_store.py        # Secret management tests
└── gitflow_helpers.py          # Test utilities
```

## Running Tests

### All Tests

```powershell
# From backend/ directory
..\venv\Scripts\python.exe -m pytest tests/
```

### Specific Test File

```powershell
..\venv\Scripts\python.exe -m pytest tests/test_api.py
```

### Specific Test Function

```powershell
..\venv\Scripts\python.exe -m pytest tests/test_api.py::test_health_check
```

### With Coverage

```powershell
..\venv\Scripts\python.exe -m pytest --cov=app --cov-report=html tests/
```

Coverage report will be in `htmlcov/index.html`.

### Options

```powershell
# Verbose output
..\venv\Scripts\python.exe -m pytest -v tests/

# Stop on first failure
..\venv\Scripts\python.exe -m pytest -x tests/

# Run only failed tests from last run
..\venv\Scripts\python.exe -m pytest --lf tests/

# Show print statements
..\venv\Scripts\python.exe -m pytest -s tests/

# Parallel execution (requires pytest-xdist)
..\venv\Scripts\python.exe -m pytest -n auto tests/
```

## Writing Tests

### Test Structure

```python
import pytest
from backend.app.models import SDLCTask, TaskStatus

def test_task_creation():
    """Test that task is created with correct defaults.
    
    Arrange: Set up test data
    Act: Create task
    Assert: Verify results
    """
    # Arrange
    task_id = "TEST-001"
    request = "Test request"
    
    # Act
    task = SDLCTask(
        base_task=BaseTask(task_id=task_id, request=request)
    )
    
    # Assert
    assert task.base_task.task_id == task_id
    assert task.base_task.status == TaskStatus.created
    assert task.active_stage == "analysis"
```

### Async Tests

```python
@pytest.mark.asyncio
async def test_async_operation():
    """Test async operation."""
    # Arrange
    task_id = "TEST-001"
    
    # Act
    result = await prepare_task_branch(task_id)
    
    # Assert
    assert result.success
    assert result.branch_name == f"tasks/{task_id}"
```

### Fixtures

```python
@pytest.fixture
def sample_task():
    """Provide a sample task for testing."""
    return SDLCTask(
        base_task=BaseTask(
            task_id="TEST-001",
            request="Test request",
            status=TaskStatus.created
        ),
        active_stage="analysis"
    )

def test_with_fixture(sample_task):
    """Test using fixture."""
    assert sample_task.base_task.task_id == "TEST-001"
```

### Temporary Directories

```python
import tempfile
from pathlib import Path

def test_file_operations(tmp_path):
    """Test file operations in temp directory.
    
    pytest provides tmp_path fixture automatically.
    """
    # tmp_path is a Path object to a temporary directory
    test_file = tmp_path / "test.txt"
    test_file.write_text("content")
    
    assert test_file.read_text() == "content"
```

### Mocking

```python
from unittest.mock import Mock, patch, AsyncMock

def test_with_mock():
    """Test with mocked dependency."""
    # Mock object
    mock_repo = Mock()
    mock_repo.create_branch.return_value = "new-branch"
    
    # Use mock
    result = some_function(mock_repo)
    
    # Verify mock was called
    mock_repo.create_branch.assert_called_once_with("feature")
    assert result == "new-branch"

@pytest.mark.asyncio
async def test_async_mock():
    """Test with async mock."""
    mock_service = AsyncMock()
    mock_service.fetch_data.return_value = {"key": "value"}
    
    result = await fetch_and_process(mock_service)
    
    mock_service.fetch_data.assert_called_once()
    assert result["key"] == "value"

@patch('backend.app.services.ollama_request')
def test_with_patch(mock_ollama):
    """Test with patched function."""
    mock_ollama.return_value = {"response": "mocked"}
    
    result = call_ollama()
    
    assert result == {"response": "mocked"}
```

## Test Categories

### Unit Tests

**Purpose**: Test individual functions/methods in isolation.

**Characteristics**:
- No external dependencies (mocked)
- Fast execution (< 100ms)
- High coverage

**Example**:
```python
def test_branch_name_generation():
    """Test branch name is generated correctly."""
    task_id = "STSC-1001"
    stage = "backend"
    
    result = task_stage_branch_name(task_id, stage, "monorepo")
    
    assert result == "STSC-1001-backend"
```

### Integration Tests

**Purpose**: Test interactions between components.

**Characteristics**:
- Real dependencies where practical
- Moderate execution time (< 1s)
- Test realistic scenarios

**Example**:
```python
@pytest.mark.asyncio
async def test_git_branch_creation(tmp_path):
    """Test that Git branch is created and checked out."""
    # Real Git operations in temp directory
    repo = GitRepo(tmp_path, None)
    await repo.init()
    
    await repo.create_branch("feature-branch")
    
    current_branch = await repo.current_branch()
    assert current_branch == "feature-branch"
```

### API Tests

**Purpose**: Test HTTP endpoints.

**Characteristics**:
- Use TestClient
- Test request/response contracts
- Validate error handling

**Example**:
```python
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_health_check():
    """Test health check endpoint."""
    response = client.get("/api/health")
    
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}

def test_create_task():
    """Test task creation endpoint."""
    request_data = {
        "task_id": "TEST-001",
        "request": "Test request",
        "project_id": "test-project"
    }
    
    response = client.post("/api/sdlc/tasks", json=request_data)
    
    assert response.status_code == 200
    assert response.json()["base_task"]["task_id"] == "TEST-001"
```

## Testing Best Practices

### 1. Descriptive Test Names

```python
# Good
def test_task_creation_sets_initial_status_to_created():
    """Test that newly created task has status 'created'."""

# Bad
def test_task():
    """Test task."""
```

### 2. Clear Arrange-Act-Assert

```python
def test_example():
    # Arrange: Set up test conditions
    task = create_test_task()
    
    # Act: Perform the operation
    result = process_task(task)
    
    # Assert: Verify expectations
    assert result.success
```

### 3. One Assertion Per Concept

```python
# Good - testing one concept: task creation
def test_task_creation():
    task = create_task("TEST-001")
    assert task.task_id == "TEST-001"
    assert task.status == TaskStatus.created
    assert task.active_stage == "analysis"

# Bad - testing multiple unrelated concepts
def test_everything():
    task = create_task("TEST-001")
    assert task.task_id == "TEST-001"
    result = process_task(task)
    assert result.success
    cleanup()
    assert get_task("TEST-001") is None
```

### 4. Test Error Cases

```python
def test_invalid_task_id_raises_error():
    """Test that invalid task ID raises ValueError."""
    with pytest.raises(ValueError, match="Invalid task ID"):
        create_task("")

def test_duplicate_task_returns_conflict():
    """Test that duplicate task creation returns 409."""
    create_task("TEST-001")
    
    response = client.post("/api/sdlc/tasks", json={"task_id": "TEST-001"})
    
    assert response.status_code == 409
```

### 5. Use Fixtures for Setup

```python
@pytest.fixture
def clean_workspace(tmp_path):
    """Provide clean workspace for each test."""
    workspace = tmp_path / "workspace"
    workspace.mkdir()
    yield workspace
    # Cleanup happens automatically

def test_file_creation(clean_workspace):
    """Test file creation in workspace."""
    file = clean_workspace / "test.txt"
    file.write_text("content")
    assert file.exists()
```

### 6. Parametrize for Multiple Cases

```python
@pytest.mark.parametrize("task_id,stage,expected", [
    ("STSC-1001", "backend", "STSC-1001-backend"),
    ("STSC-1001", "frontend", "STSC-1001-frontend"),
    ("STSC-1001", None, "STSC-1001"),
])
def test_branch_naming(task_id, stage, expected):
    """Test branch naming for different stages."""
    result = task_stage_branch_name(task_id, stage, "monorepo")
    assert result == expected
```

## Common Testing Patterns

### Testing Async Functions

```python
@pytest.mark.asyncio
async def test_async_function():
    result = await async_operation()
    assert result.success
```

### Testing Exceptions

```python
def test_exception_raised():
    with pytest.raises(ValueError, match="Expected error message"):
        raise_error()
```

### Testing File Operations

```python
def test_file_writing(tmp_path):
    file = tmp_path / "test.txt"
    write_file(file, "content")
    assert file.read_text() == "content"
```

### Testing Git Operations

```python
@pytest.mark.asyncio
async def test_git_commit(tmp_path):
    repo = GitRepo(tmp_path, None)
    await repo.init()
    
    file = tmp_path / "test.txt"
    file.write_text("content")
    
    await repo.add([file])
    await repo.commit("Test commit")
    
    log = await repo.log()
    assert len(log) == 1
    assert log[0].message == "Test commit"
```

## Debugging Failed Tests

### Run with Verbose Output

```powershell
..\venv\Scripts\python.exe -m pytest -vv tests/test_api.py::test_failing_test
```

### Show Print Statements

```powershell
..\venv\Scripts\python.exe -m pytest -s tests/
```

### Use Debugger

```python
def test_with_debugger():
    result = function_to_debug()
    
    import pdb; pdb.set_trace()  # Add breakpoint
    
    assert result.success
```

### Check Test Logs

```python
import logging

def test_with_logging(caplog):
    """Test with log capture."""
    with caplog.at_level(logging.DEBUG):
        result = function_that_logs()
    
    assert "Expected log message" in caplog.text
```

## Continuous Integration

### Pre-commit Checks

```powershell
# Run before committing
..\venv\Scripts\python.exe -m pytest tests/
```

### CI Pipeline

```yaml
# GitHub Actions example
- name: Run tests
  run: |
    python -m pytest backend/tests/ --cov=backend/app --cov-report=xml
    
- name: Upload coverage
  uses: codecov/codecov-action@v3
  with:
    file: ./coverage.xml
```

## Coverage Goals

- **Overall**: 80%+ coverage
- **Critical Paths**: 100% coverage (Git operations, state transitions)
- **Business Logic**: 90%+ coverage
- **API Endpoints**: 100% coverage

## Related Documentation

- **Development Guide**: `development-guide.md`
- **Backend Architecture**: `architecture.md`
- **QA Testing Strategy**: `../../qa/docs/testing-strategy.md` (for comparison)

## Questions?

For questions about testing strategy or test implementation, review:
- This guide for backend testing practices
- `../../qa/docs/testing-strategy.md` for QA testing approach (different purpose)
- `development-guide.md` for general development practices

