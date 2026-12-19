# Analysis Documentation

This directory contains all overall project documentation for TaskLoom.

## Directory Structure

### Architecture
Comprehensive system architecture and design documentation.

- [architecture.md](architecture/architecture.md) - Complete system architecture

### Requirements
Functional and non-functional requirements.

*(Currently empty - to be populated with requirements documents)*

### Specifications
Detailed technical specifications.

- [api.md](specifications/api.md) - API endpoint specifications
- [multi-model-ai-guide.md](specifications/multi-model-ai-guide.md) - Multi-model AI system guide
- [per-stage-model-configuration.md](specifications/per-stage-model-configuration.md) - Model configuration per stage

### Workflows
Cross-stage workflows and processes.

- [git-release-flow.md](workflows/git-release-flow.md) - Git branching and release workflow
- [design-and-automation.md](workflows/design-and-automation.md) - Design system and automation workflows

### Decisions
Architecture decision records (ADRs) and design decisions.

- [REPOSITORY-STRATEGY-SUMMARY.md](decisions/REPOSITORY-STRATEGY-SUMMARY.md) - Repository strategy implementation
- [ANALYSIS-REPOSITORY-STRATEGY.md](decisions/ANALYSIS-REPOSITORY-STRATEGY.md) - Repository strategy analysis
- [IMPLEMENTATION-STATUS-REPOSITORY-STRATEGY.md](decisions/IMPLEMENTATION-STATUS-REPOSITORY-STRATEGY.md) - Implementation status
- [REPOSITORY-STRATEGY-IMPLEMENTATION.md](decisions/REPOSITORY-STRATEGY-IMPLEMENTATION.md) - Implementation details
- [team-workflow-extension-implementation-summary.md](decisions/team-workflow-extension-implementation-summary.md) - Team workflow extension

### Code Knowledge
Interactive code graph and analysis.

- [graphify/](graphify/) - Code graph visualization
  - `graph.html` - Interactive graph (open in browser)
  - `GRAPH_REPORT.md` - Graph analysis report

### General Documentation

- [sdlc-platform-guide.md](sdlc-platform-guide.md) - Complete SDLC platform guide
- [known-issues.md](known-issues.md) - Known issues and improvement backlog

## Documentation Principles

1. **Single Source of Truth**: Analysis docs are the authoritative source for overall project understanding
2. **Stage-Specific Details Belong Elsewhere**: Backend implementation details → `backend/docs/`, Frontend implementation details → `frontend/docs/`
3. **Cross-Stage Contracts Here**: API contracts, data formats, integration points documented here
4. **Decision History**: All significant architectural decisions recorded in `decisions/`
5. **Living Documentation**: Update docs as system evolves

## For Other Stages

- **Backend Agents**: Read specifications before implementing features
- **Frontend Agents**: Read specifications and workflows before implementing UI
- **N8N Agents**: Read workflow documentation before creating workflows
- **QA Agents**: Read requirements and specifications to derive test cases

## Maintenance

- Keep documentation synchronized with implementation
- Record decisions when made, not retrospectively
- Update cross-references when moving or renaming documents
- Archive obsolete documents rather than deleting them

