# Documentation

[گزارش بازبینی پروژه](review.md) · [آزمون‌ها](../tests/README.md)

[کتاب دانش فارسی](knowledge/README.md) · [درخت پروژه](knowledge/tree.md)

[اجرای هم‌زمان و تقسیم تسک‌های SDLC](guides/sdlc-task-parts.md)

> **Note**: Most documentation has been moved to Stage-specific directories as part of TaskLoom's Monorepo architecture.

## Finding Documentation

TaskLoom uses a **Logical Repository per Stage** model. Each Stage owns its documentation:

### Stage Documentation

- **[Analysis](analysis/README.md)** - Overall architecture, requirements, specifications
  - [Architecture](analysis/docs/architecture/)
  - [Requirements](knowledge/analysis/README.md)
  - [Specifications](analysis/docs/specifications/)
  - [Workflows](analysis/docs/workflows/)
  - [Decisions](analysis/docs/decisions/)

- **[Backend](../backend/README.md)** - Server implementation, API, Git operations
  - [Development Guide](../backend/docs/development-guide.md)
  - [Architecture](../backend/docs/architecture.md)
  - [Testing Guide](../backend/docs/testing-guide.md)

- **[Frontend](../frontend/README.md)** - UI implementation, React components
  - [Development Guide](../frontend/docs/development-guide.md)
  - [UI Map](../frontend/docs/ui-map.md)

- **[N8N](n8n/README.md)** - Workflow automation, integrations
  - [Workflow Guide](knowledge/n8n/README.md)

- **[QA](qa/README.md)** - Independent testing, validation
  - [Testing Strategy](qa/docs/testing-strategy.md)
  - [Execution Guide](knowledge/qa/README.md)

## Quick Links

### Getting Started
- [Root README](../README.md) - Project introduction and quick start
- [Shared PostgreSQL storage](shared-postgresql.md) - See the same projects, tasks and stages from every machine
- [Accounts and RBAC](accounts-and-rbac.md) - Users, teams, roles and project/stage scopes
- [TASKLOOM.bat](../TASKLOOM.bat) - Startup script

### Architecture
- [System Architecture](analysis/docs/architecture/architecture.md) - Complete system design
- [Backend Architecture](../backend/docs/architecture.md) - Backend specifics
- [API Specifications](analysis/docs/specifications/api.md) - API contracts

### Development
- [Backend Development](../backend/docs/development-guide.md) - Backend coding standards
- [Frontend Development](../frontend/docs/development-guide.md) - Frontend coding standards
- [Backend Testing](../backend/docs/testing-guide.md) - Backend test strategy
- [QA Testing](qa/docs/testing-strategy.md) - QA test strategy

### Workflows
- [Git & Release Flow](analysis/docs/workflows/git-release-flow.md) - Branching and release strategy
- [Design & Automation](analysis/docs/workflows/design-and-automation.md) - SDLC automation

### Specifications
- [Multi-Model AI Guide](analysis/docs/specifications/multi-model-ai-guide.md) - AI system guide
- [API Documentation](analysis/docs/specifications/api.md) - Endpoint specifications

## Documentation Principles

1. **Stage Ownership**: Each Stage owns its documentation
2. **Single Source of Truth**: No duplication across Stages
3. **Clear Boundaries**: Implementation details stay with implementers
4. **Cross-References**: Link to other Stage docs when needed
5. **Living Documentation**: Update as system evolves

## For Agents

When working on a task:

1. **Start with your Stage README**: Read your Stage's README first
2. **Read Stage documentation**: Review relevant docs in your Stage's `docs/` directory
3. **Consult Analysis**: Read Analysis specs for contracts and requirements
4. **Stay in your Stage**: Focus on your Stage's responsibilities

**Don't guess - read the documentation first.**

