# QA Stage

[کتاب دانش فارسی](../knowledge/qa/README.md) · [درخت پروژه](../knowledge/tree.md)

## Overview

The QA Stage is an independent testing stage responsible for validating the observable behavior and requirements of TaskLoom. QA validates that the system works as specified, not how it's implemented.

**Critical Distinction:** QA tests validate requirements and user-visible behavior. Backend and Frontend tests validate implementation details. These are separate responsibilities with different purposes.

## Responsibility

QA owns:

- **Requirements Validation**: Verify system meets specified requirements
- **Behavior Testing**: Validate observable behavior matches expectations
- **API Black-Box Testing**: Test API contracts without implementation knowledge
- **UI Functional Testing**: Test user-visible functionality
- **Integration Testing**: Validate cross-component interactions
- **Acceptance Testing**: Verify acceptance criteria are met
- **Regression Testing**: Detect previously resolved issues
- **Test Case Management**: Maintain test case library and execution records

## Directory Structure

```
qa/
├── backend/
│   ├── test-cases/              # Backend behavior test cases
│   │   ├── api/                 # API contract tests
│   │   ├── workflows/           # Workflow behavior tests
│   │   └── ...
│   └── README.md
│
├── frontend/
│   ├── test-cases/              # Frontend behavior test cases
│   │   ├── ui/                  # UI functionality tests
│   │   ├── workflows/           # User workflow tests
│   │   └── ...
│   └── README.md
│
├── integration/
│   ├── end-to-end/              # Complete user journeys
│   ├── cross-stage/             # Multi-stage workflows
│   └── ...
│
├── acceptance/
│   ├── feature-acceptance/      # Feature acceptance tests
│   ├── user-stories/            # User story validation
│   └── ...
│
├── regression/
│   ├── bug-regression/          # Previously fixed bugs
│   ├── feature-regression/      # Feature stability tests
│   └── ...
│
├── docs/
│   ├── testing-strategy.md      # QA testing strategy
│   ├── test-case-guidelines.md  # Test case format and standards
│   └── execution-guide.md       # Test execution procedures
│
└── README.md                    # This file
```

## Testing Philosophy

### What QA Tests Should Validate

✅ **Observable Behavior**:
- API responses match specifications
- UI displays correct information
- User workflows complete successfully
- System state changes as expected

✅ **Requirements**:
- Functional requirements are met
- Non-functional requirements (performance, reliability) are met
- Acceptance criteria are satisfied
- Business rules are enforced

✅ **User Perspective**:
- Features work from user's point of view
- Error messages are helpful
- Edge cases are handled
- System is usable and reliable

### What QA Tests Should NOT Validate

❌ **Implementation Details**:
- Internal function logic (Backend's responsibility)
- Component rendering (Frontend's responsibility)
- Database queries (Backend's responsibility)
- State management internals (Frontend's responsibility)

❌ **Code Quality**:
- Code coverage (Developers' responsibility)
- Code style (Developers' responsibility)
- Architecture decisions (Analysis' responsibility)

## Test Organization by Target

### Backend Black-Box Tests (`backend/`)

**Purpose**: Validate backend API behavior without knowledge of implementation.

**Approach**:
- Treat backend as a black box
- Test API contracts (request/response formats)
- Validate business logic through API calls
- Test error handling and edge cases
- Verify state changes through observable effects

**Derive Tests From**:
- API specifications (`../analysis/docs/specifications/api.md`)
- Requirements documents
- Expected behavior descriptions
- Business rules

**Example Test Case**:
```
Test: Create SDLC Task
Given: Valid project ID and task request
When: POST /api/sdlc/tasks with valid data
Then: 
  - Response status is 200
  - Response contains task with correct ID
  - Task status is "created"
  - Task is retrievable via GET /api/sdlc/tasks/{id}
```

### Frontend Black-Box Tests (`frontend/`)

**Purpose**: Validate UI functionality and user-visible behavior.

**Approach**:
- Test through UI interactions (clicks, typing, navigation)
- Validate displayed information
- Test user workflows
- Verify error messages and feedback
- Test accessibility

**Derive Tests From**:
- UI specifications
- User stories
- Acceptance criteria
- Wireframes and mockups

**Example Test Case**:
```
Test: Create Task from Dashboard
Given: User is on dashboard
When: 
  - User fills task ID field with "TEST-001"
  - User fills request field with "Test request"
  - User clicks "Execute" button
Then:
  - Task creation is confirmed
  - Task appears in task list
  - Task details are displayed
  - Status shows "running" or "queued"
```

### Integration Tests (`integration/`)

**Purpose**: Validate interactions between components and complete workflows.

**Approach**:
- Test complete user journeys
- Validate data flow between components
- Test multi-stage workflows
- Verify system behavior under realistic conditions

**Example Test Case**:
```
Test: Complete SDLC Task Workflow
Given: New SDLC project with all stages enabled
When:
  1. Create task with valid request
  2. Wait for analysis stage completion
  3. Approve analysis
  4. Wait for backend stage completion
  5. Wait for frontend stage completion
  6. Wait for QA stage completion
Then:
  - All stages complete successfully
  - Task status becomes "done"
  - All expected artifacts are created
  - No errors in task logs
```

### Acceptance Tests (`acceptance/`)

**Purpose**: Validate that features meet acceptance criteria.

**Approach**:
- Test against specific acceptance criteria
- Validate feature completeness
- Verify business value delivery
- Test from product owner perspective

**Example Test Case**:
```
Feature: Monorepo Support
Acceptance Criteria:
  1. User can create project with monorepo strategy
  2. Task branches follow {task-id}-{stage} pattern
  3. Stages work in isolated worktrees
  4. Integration branch merges stage changes

Test: Verify Monorepo Task Execution
Given: Project configured with monorepo strategy
When: Execute multi-stage task
Then: All acceptance criteria are met
```

### Regression Tests (`regression/`)

**Purpose**: Detect re-emergence of previously fixed issues.

**Approach**:
- Test previously fixed bugs
- Verify features remain stable
- Test affected areas after changes
- Maintain regression test suite

## For QA Agents

When working on a QA task:

1. **Read Requirements First**:
   - Review `../analysis/docs/requirements/` for feature requirements
   - Review `../analysis/docs/specifications/` for behavior specifications
   - Review acceptance criteria from task description
   - Review `docs/testing-strategy.md` for QA approach

2. **Write Test Cases**:
   - Follow `docs/test-case-guidelines.md` format
   - Derive expected behavior from requirements, NOT from implementation
   - Test observable behavior, not internal state
   - Consider edge cases and error conditions

3. **Execute Tests**:
   - Follow `docs/execution-guide.md` procedures
   - Document test results
   - Report bugs with reproduction steps
   - Verify fixes with regression tests

4. **QA-Specific Concerns**:
   - Test from user's perspective
   - Validate requirements are met
   - Test realistic scenarios
   - Focus on value delivery, not code coverage

### Required Reading for QA Tasks

Before starting any QA task, read:
- `docs/testing-strategy.md` - Overall QA strategy and principles
- `docs/test-case-guidelines.md` - Test case format and standards
- `docs/execution-guide.md` - Test execution procedures
- `../analysis/docs/requirements/` - System requirements
- `../analysis/docs/specifications/` - Feature specifications
- Task-specific acceptance criteria

### DO NOT Read Implementation Code

**Important**: QA agents should NOT read Backend or Frontend implementation code to determine expected behavior. This introduces implementation bias.

**Instead**:
- Read requirements documents
- Read API specifications
- Read user stories and acceptance criteria
- Ask Analysis for clarification if behavior is ambiguous

### Test Execution

```powershell
# Backend API tests (example with pytest)
pytest qa/backend/test-cases/

# Frontend tests (example with Playwright)
playwright test qa/frontend/test-cases/

# Integration tests
pytest qa/integration/

# Full regression suite
pytest qa/regression/
```

## Dependencies

QA depends on:

- **Analysis**: For requirements, specifications, and acceptance criteria
- **Backend**: For deployed system to test against
- **Frontend**: For deployed UI to test against
- **N8N**: For workflows to test

QA is depended on by:

- **Stakeholders**: For quality assurance and release readiness

QA does NOT depend on:

- **Backend implementation code**
- **Frontend implementation code**
- **Internal technical details**

## Repository Strategy

This is a **logical repository** within TaskLoom's Monorepo structure.

- **Physical Repository**: TaskLoom (single Git repository)
- **Logical Repository Root**: `qa/`
- **Working Directory**: `qa/` for QA Agent tasks
- **Branch Pattern (Monorepo)**: `{task-id}-qa` (e.g., `STSC-1001-qa`)

In Multi-Repository mode, QA would be a separate physical Git repository.

## Test Artifacts

### Test Cases

Stored in appropriate subdirectory:
- Format: Markdown or structured format
- Include: Test ID, description, preconditions, steps, expected results
- Version controlled in Git

### Test Results

Stored in test execution reports:
- Execution date and environment
- Pass/fail status
- Actual results vs. expected results
- Screenshots or logs for failures

### Bug Reports

Linked to test cases:
- Reproduction steps
- Expected vs. actual behavior
- Environment details
- Severity and priority

## Testing Strategy

For detailed testing strategy, see: [`docs/testing-strategy.md`](docs/testing-strategy.md)

## Relationship to Implementation Tests

| Aspect | QA Tests | Backend/Frontend Tests |
|--------|----------|------------------------|
| **Purpose** | Validate requirements | Validate implementation |
| **Perspective** | Black-box, user-focused | White-box, developer-focused |
| **Input Source** | Requirements, specifications | Code, internal design |
| **Coverage** | Feature completeness | Code coverage |
| **Maintainer** | QA Stage | Backend/Frontend Stage |
| **Runs When** | Before release | On every commit |

Both are essential, but serve different purposes.

## Related Documentation

- **Testing Strategy**: `docs/testing-strategy.md`
- **Test Case Guidelines**: `docs/test-case-guidelines.md`
- **Execution Guide**: `docs/execution-guide.md`
- **Requirements**: `../analysis/docs/requirements/`
- **Specifications**: `../analysis/docs/specifications/`

