# Agent Guide - Working with TaskLoom's Monorepo Structure

## Quick Reference

TaskLoom uses a **Logical Repository per Stage** architecture. Each Stage is an independent unit with its own documentation and responsibilities.

## Finding Documentation

### For Analysis Tasks

**Start here**: [`analysis/README.md`](analysis/README.md)

**Read before working**:
- Overall system architecture: `analysis/docs/architecture/architecture.md`
- API specifications: `analysis/docs/specifications/api.md`
- Relevant requirements: `analysis/docs/requirements/`
- Architecture decisions: `analysis/docs/decisions/`

**Your working directory**: `analysis/`

**Your responsibility**: Requirements, architecture, specifications, cross-stage contracts

### For Backend Tasks

**Start here**: [`backend/README.md`](backend/README.md)

**Read before working**:
- Backend development guide: `backend/docs/development-guide.md`
- Backend architecture: `backend/docs/architecture.md`
- Backend testing guide: `backend/docs/testing-guide.md`
- API specifications (from Analysis): `analysis/docs/specifications/api.md`
- Overall architecture (from Analysis): `analysis/docs/architecture/architecture.md`

**Your working directory**: `backend/`

**Your responsibility**: Backend implementation, API, Git operations, backend tests

**Run tests**: `python -m pytest backend/tests/`

### For Frontend Tasks

**Start here**: [`frontend/README.md`](frontend/README.md)

**Read before working**:
- Frontend development guide: `frontend/docs/development-guide.md`
- UI map: `frontend/docs/ui-map.md`
- API specifications (from Analysis): `analysis/docs/specifications/api.md`
- Overall architecture (from Analysis): `analysis/docs/architecture/architecture.md`

**Your working directory**: `frontend/`

**Your responsibility**: UI implementation, React components, frontend tests

**Development**: `npm run dev`
**Build**: `npm run build`

### For N8N Tasks

**Start here**: [`n8n/README.md`](n8n/README.md)

**Read before working**:
- N8N development guide: `n8n/docs/development-guide.md` (to be created)
- Workflow specifications (from Analysis): `analysis/docs/workflows/`
- Overall architecture (from Analysis): `analysis/docs/architecture/architecture.md`

**Your working directory**: `n8n/`

**Your responsibility**: Workflow automation, integrations

### For QA Tasks

**Start here**: [`qa/README.md`](qa/README.md)

**Read before working**:
- QA testing strategy: `qa/docs/testing-strategy.md`
- Requirements (from Analysis): `analysis/docs/requirements/`
- Specifications (from Analysis): `analysis/docs/specifications/`
- **DO NOT read**: Backend or Frontend implementation code

**Your working directory**: `qa/`

**Your responsibility**: Independent testing, requirements validation, acceptance tests

**Important**: Derive test cases from requirements and specifications, NOT from implementation code.

## Common Workflows

### Starting a New Task

1. **Identify your Stage**: Which Stage owns this work?
2. **Read Stage README**: Go to `{stage}/README.md`
3. **Read required documentation**: Listed in Stage README
4. **Read Analysis specs**: For requirements and contracts
5. **Start working**: In your Stage's directory

### Finding Information

#### "Where is the API documentation?"
→ `analysis/docs/specifications/api.md`

#### "Where is the system architecture?"
→ `analysis/docs/architecture/architecture.md`

#### "Where are the backend development guidelines?"
→ `backend/docs/development-guide.md`

#### "Where do I write backend tests?"
→ `backend/tests/`

#### "Where do I write QA tests?"
→ `qa/backend/test-cases/` (for backend), `qa/frontend/test-cases/` (for frontend), `qa/integration/` (for integration)

#### "Where are the Git workflow rules?"
→ `analysis/docs/workflows/git-release-flow.md`

#### "Where are known issues documented?"
→ `analysis/docs/known-issues.md`

#### "Where do I find UI documentation?"
→ `frontend/docs/ui-map.md`

### Understanding Ownership

| Documentation Type | Owner | Location |
|-------------------|-------|----------|
| Overall architecture | Analysis | `analysis/docs/architecture/` |
| System requirements | Analysis | `analysis/docs/requirements/` |
| API contracts | Analysis | `analysis/docs/specifications/api.md` |
| Workflows | Analysis | `analysis/docs/workflows/` |
| Backend implementation details | Backend | `backend/docs/` |
| Backend tests | Backend | `backend/tests/` |
| Frontend implementation details | Frontend | `frontend/docs/` |
| Frontend tests | Frontend | `frontend/tests/` |
| N8N workflows | N8N | `n8n/workflows/` |
| QA test strategy | QA | `qa/docs/` |
| QA test cases | QA | `qa/*/test-cases/` |

### Cross-Stage References

When you need information from another Stage:

1. **Analysis Stage documentation**: Always safe to read (it's for everyone)
2. **Other Stage's README**: Safe to read for understanding their role
3. **Other Stage's implementation code**: Only if you're modifying that Stage
4. **Other Stage's tests**: Generally don't need to read (different concerns)

### Documentation Principles

1. **Read Stage docs first**: Don't guess, read the documentation
2. **Stay in your Stage**: Focus on your Stage's responsibilities
3. **Reference Analysis**: For requirements and contracts
4. **Don't duplicate**: Link to Analysis docs, don't copy them
5. **Update as you go**: Keep documentation current with changes

## Special Cases

### Backend and Frontend Both Need API Docs

**Solution**: API docs are in Analysis (`analysis/docs/specifications/api.md`). Both Backend and Frontend reference this single source of truth.

### QA Needs to Know Expected Behavior

**Solution**: QA reads requirements and specifications from Analysis, NOT from Backend/Frontend implementation code. This prevents implementation bias.

### N8N Needs Backend API Information

**Solution**: N8N reads API specifications from Analysis (`analysis/docs/specifications/api.md`), same as Backend and Frontend.

### I Need Overall Architecture

**Solution**: Overall system architecture is in Analysis (`analysis/docs/architecture/architecture.md`). Backend and Frontend also have their own architecture docs for implementation-specific details.

## Anti-Patterns (Don't Do This)

❌ **Reading Backend code to determine API behavior**: Read `analysis/docs/specifications/api.md` instead

❌ **Copying Analysis docs to your Stage**: Link to them instead

❌ **QA reading implementation code**: Derive tests from requirements, not code

❌ **Guessing requirements**: Read Analysis documentation first

❌ **Putting overall architecture in Backend/Frontend docs**: That belongs in Analysis

❌ **Mixing implementation tests with QA tests**: They have different purposes

## Quick Commands

### Backend

```powershell
# Run all backend tests
python -m pytest backend/tests/

# Run specific test file
python -m pytest backend/tests/test_api.py

# Run with coverage
python -m pytest --cov=backend/app --cov-report=html backend/tests/
```

### Frontend

```powershell
cd frontend

# Install dependencies
npm install

# Development server
npm run dev

# Production build
npm run build

# Run tests
npm test
```

### Project

```powershell
# Start TaskLoom (builds frontend + starts backend)
.\TASKLOOM.bat

# Start in dev mode (backend + Vite dev server)
.\TASKLOOM.bat dev
```

## Getting Help

1. **Check Stage README**: Most questions answered there
2. **Check Analysis docs**: For requirements and architecture
3. **Check this guide**: For navigation help
4. **Check RESTRUCTURING-REPORT.md**: For detailed structure information

## Summary

- **5 Stages**: analysis, backend, frontend, n8n, qa
- **Each Stage has**: README.md, docs/, and specific directories
- **Analysis owns**: Overall docs, requirements, architecture, specifications
- **Implementation Stages own**: Their implementation and implementation tests
- **QA owns**: Independent testing and validation
- **Always read first**: Your Stage's README and required documentation
- **Reference Analysis**: For cross-stage information and contracts

