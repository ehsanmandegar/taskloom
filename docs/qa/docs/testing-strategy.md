# QA Testing Strategy

## Overview

This document defines the testing strategy for TaskLoom's QA Stage. The core principle is:

**QA validates that the system meets requirements and behaves as specified, independent of how it's implemented.**

## Testing Principles

### 1. Black-Box Testing

QA tests treat the system as a black box:

- **Input**: Defined requests, user actions, API calls
- **Output**: Observable responses, UI state, system behavior
- **No Knowledge**: Internal implementation, code structure, algorithms

### 2. Requirements-Driven

Test cases are derived from:

✅ **Requirements Documents**: Functional and non-functional requirements
✅ **Specifications**: API contracts, UI specs, behavior definitions
✅ **User Stories**: User-centric feature descriptions
✅ **Acceptance Criteria**: Explicit success conditions
✅ **Business Rules**: Domain logic and constraints

❌ **NOT from Implementation Code**: Backend or Frontend source code

### 3. User-Centric

Tests validate from the user's perspective:

- Can users accomplish their goals?
- Do features work as users expect?
- Are error messages helpful?
- Is the system reliable and usable?

## Testing Layers

### Layer 1: Backend API Testing

**Purpose**: Validate backend API behavior without implementation knowledge.

**Approach**:
```
1. Read API specification
2. Derive test cases from contracts
3. Make API requests
4. Validate responses
5. Verify state changes through subsequent API calls
```

**Test Types**:
- **Contract Tests**: Request/response formats match specification
- **Behavior Tests**: API behaves according to business rules
- **Error Tests**: Errors are handled correctly and return appropriate codes
- **State Tests**: API calls affect system state as expected

**Example**:
```python
def test_create_sdlc_task_api():
    """Test that POST /api/sdlc/tasks creates a task correctly."""
    # Arrange: Prepare valid request data
    request = {
        "project_id": "test-project",
        "request": "Test task request",
        "task_id": "TEST-001"
    }
    
    # Act: Make API call
    response = requests.post(
        "http://localhost:8003/api/sdlc/tasks",
        json=request
    )
    
    # Assert: Validate response
    assert response.status_code == 200
    task = response.json()
    assert task["base_task"]["task_id"] == "TEST-001"
    assert task["base_task"]["status"] == "created"
    
    # Verify: Task is retrievable
    get_response = requests.get(
        f"http://localhost:8003/api/sdlc/tasks/{task['base_task']['task_id']}"
    )
    assert get_response.status_code == 200
```

### Layer 2: Frontend UI Testing

**Purpose**: Validate UI functionality and user interactions.

**Approach**:
```
1. Read UI specification and user stories
2. Derive test cases from user workflows
3. Automate UI interactions
4. Validate displayed information
5. Verify user experience
```

**Test Types**:
- **Functional Tests**: UI features work as specified
- **Workflow Tests**: User can complete tasks
- **Display Tests**: Information is shown correctly
- **Error Tests**: Errors are displayed helpfully
- **Accessibility Tests**: UI is accessible

**Example** (Playwright):
```javascript
test('create task from dashboard', async ({ page }) => {
  // Arrange: Navigate to dashboard
  await page.goto('http://localhost:8003');
  
  // Act: Fill form and submit
  await page.fill('[data-testid="task-id"]', 'TEST-001');
  await page.fill('[data-testid="task-request"]', 'Test request');
  await page.click('[data-testid="execute-button"]');
  
  // Assert: Task is created and displayed
  await expect(page.locator('[data-testid="task-status"]'))
    .toContainText('running');
  await expect(page.locator('[data-testid="task-list"]'))
    .toContainText('TEST-001');
});
```

### Layer 3: Integration Testing

**Purpose**: Validate complete workflows and cross-component interactions.

**Approach**:
```
1. Read workflow specifications
2. Design end-to-end test scenarios
3. Execute multi-step workflows
4. Validate final outcomes
5. Verify data consistency
```

**Test Types**:
- **End-to-End Tests**: Complete user journeys
- **Cross-Stage Tests**: Multi-stage SDLC workflows
- **Data Flow Tests**: Data consistency across components
- **Scenario Tests**: Realistic usage scenarios

**Example**:
```python
@pytest.mark.integration
def test_complete_sdlc_workflow():
    """Test complete SDLC workflow from creation to completion."""
    # 1. Create project
    project = create_project("monorepo")
    
    # 2. Create task
    task = create_task(project.id, "TEST-001", "Implement feature")
    assert task.status == "analyzing"
    
    # 3. Wait for analysis completion
    wait_for_stage_completion(task.id, "analysis")
    task = get_task(task.id)
    assert task.status == "analysis_approved"
    
    # 4. Approve and proceed through stages
    approve_analysis(task.id)
    wait_for_stage_completion(task.id, "backend")
    wait_for_stage_completion(task.id, "frontend")
    wait_for_stage_completion(task.id, "qa")
    
    # 5. Verify completion
    task = get_task(task.id)
    assert task.status == "done"
    assert all(stage.status == "completed" for stage in task.stages)
```

### Layer 4: Acceptance Testing

**Purpose**: Validate features meet acceptance criteria.

**Approach**:
```
1. Read acceptance criteria from user stories
2. Create tests that explicitly verify each criterion
3. Execute tests
4. Mark criteria as satisfied or not
```

**Test Types**:
- **Criteria Tests**: Each acceptance criterion is validated
- **Feature Tests**: Complete feature functionality
- **Value Tests**: Feature delivers expected value

**Example**:
```
Feature: Monorepo Support

Acceptance Criteria:
1. User can select "monorepo" strategy when creating project
2. Task branches follow {task-id}-{stage} naming pattern
3. Each stage works in isolated worktree
4. Stage changes merge into integration branch

Test Cases:
- AC1: test_project_creation_with_monorepo_strategy()
- AC2: test_monorepo_branch_naming_pattern()
- AC3: test_stage_worktree_isolation()
- AC4: test_stage_integration_branch_merge()
```

### Layer 5: Regression Testing

**Purpose**: Detect re-emergence of previously fixed issues.

**Approach**:
```
1. When bug is fixed, create regression test
2. Add test to regression suite
3. Run regression suite regularly
4. Fail if bug reappears
```

**Test Types**:
- **Bug Regression**: Previously fixed bugs
- **Feature Regression**: Features that must remain stable
- **Compatibility Regression**: Backward compatibility

**Example**:
```python
@pytest.mark.regression
def test_bug_1234_task_status_not_updated():
    """Regression test for bug #1234: Task status not updated after completion.
    
    Bug Description: Task status remained 'running' even after all stages completed.
    Fixed In: v1.2.3
    """
    task = create_and_complete_task("TEST-001")
    
    # This should NOT be 'running' (the bug)
    assert task.status == "done"
```

## Test Case Structure

### Standard Test Case Format

```markdown
# Test Case: TC-XXX-Description

## Objective
What this test validates

## Preconditions
- System state before test
- Required setup
- Dependencies

## Test Steps
1. Step 1
2. Step 2
3. Step 3

## Expected Results
- Expected outcome 1
- Expected outcome 2
- Expected outcome 3

## Actual Results
(Filled during execution)

## Status
[ ] Pass
[ ] Fail
[ ] Blocked

## Notes
Additional observations
```

## Test Data Strategy

### Test Data Sources

1. **Synthetic Data**: Generated test data for controlled scenarios
2. **Sample Data**: Realistic but anonymized sample data
3. **Edge Cases**: Boundary values, empty data, large data
4. **Invalid Data**: Malformed data to test error handling

### Test Environments

- **Local**: Developer machine, localhost
- **CI**: Continuous integration environment
- **Staging**: Pre-production environment
- **Production-like**: Environment matching production configuration

## Coverage Goals

### Functional Coverage

- **Critical Paths**: 100% coverage
- **Core Features**: 100% coverage
- **Secondary Features**: 80% coverage
- **Edge Cases**: Best effort

### Requirements Coverage

- Every requirement has at least one test
- Every acceptance criterion has at least one test
- Every user story has workflow test

## Test Execution Strategy

### When to Run Tests

1. **On Demand**: Manual test execution for specific features
2. **Pre-Release**: Full test suite before releases
3. **Regression**: After bug fixes
4. **Continuous**: Automated tests on every change (if automated)

### Test Prioritization

**P0 - Critical**: 
- Block release if failing
- Core functionality
- Security and data integrity

**P1 - High**:
- Should fix before release
- Important features
- Common user workflows

**P2 - Medium**:
- Fix in next release
- Secondary features
- Less common scenarios

**P3 - Low**:
- Fix eventually
- Nice-to-have features
- Rare edge cases

## Test Automation

### Automation Strategy

**Automate**:
- Regression tests
- API contract tests
- Smoke tests
- Repetitive tests

**Keep Manual**:
- Exploratory testing
- Usability testing
- Ad-hoc testing
- Tests requiring human judgment

### Automation Tools

- **API Testing**: pytest + requests
- **UI Testing**: Playwright, Selenium
- **Integration Testing**: pytest
- **Performance Testing**: Locust, k6

## Relationship to Implementation Tests

### QA Tests vs. Backend Tests

| Aspect | QA Tests | Backend Tests |
|--------|----------|---------------|
| **Goal** | Validate requirements | Validate implementation |
| **Knowledge** | Black-box | White-box |
| **Source** | Requirements docs | Source code |
| **Maintainer** | QA team | Backend developers |
| **Run** | Pre-release | Every commit |

**Example**:

**QA Test**:
```python
def test_task_creation_api():
    """Test that task creation works correctly."""
    response = api.post("/tasks", data=valid_task_data)
    assert response.status == 200
    assert response.json["task_id"] == "TEST-001"
```

**Backend Test**:
```python
def test_task_manager_create_task():
    """Test that TaskManager.create_task() sets initial state."""
    manager = SDLCTaskManager()
    task = manager.create_task(request, project)
    assert task.status == TaskStatus.created  # Internal state
    assert task.active_stage == "analysis"    # Internal state
```

### QA Tests vs. Frontend Tests

| Aspect | QA Tests | Frontend Tests |
|--------|----------|----------------|
| **Goal** | Validate user workflows | Validate component behavior |
| **Level** | User interactions | Component rendering |
| **Source** | User stories | Component specs |
| **Maintainer** | QA team | Frontend developers |

**Example**:

**QA Test**:
```javascript
test('user creates task', async ({ page }) => {
  await page.goto('/');
  await page.fill('[data-testid="task-id"]', 'TEST-001');
  await page.click('[data-testid="submit"]');
  await expect(page.locator('.task-list')).toContainText('TEST-001');
});
```

**Frontend Test**:
```javascript
test('TaskForm renders correctly', () => {
  render(<TaskForm onSubmit={mockSubmit} />);
  expect(screen.getByLabelText('Task ID')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
});
```

## Bug Reporting

### Bug Report Template

```markdown
# Bug: [Short Description]

## Severity
[ ] Critical  [ ] High  [ ] Medium  [ ] Low

## Environment
- OS: 
- Browser: 
- Version: 

## Steps to Reproduce
1. 
2. 
3. 

## Expected Behavior
What should happen

## Actual Behavior
What actually happens

## Screenshots/Logs
(Attach if applicable)

## Additional Context
Any other relevant information
```

## Continuous Improvement

### Test Maintenance

- Review and update tests regularly
- Remove obsolete tests
- Refactor flaky tests
- Improve test clarity and maintainability

### Metrics

- Test pass rate
- Test execution time
- Bug detection rate
- Requirements coverage
- Test maintenance effort

## Related Documentation

- **Test Case Guidelines**: `test-case-guidelines.md`
- **Execution Guide**: `execution-guide.md`
- **Requirements**: `../../analysis/docs/requirements/`
- **Specifications**: `../../analysis/docs/specifications/`

