# Analysis Stage

[کتاب دانش فارسی](../knowledge/analysis/README.md) · [درخت پروژه](../knowledge/tree.md)

## Overview

The Analysis Stage is the owner of overall project understanding, requirements, architecture, and cross-stage documentation for TaskLoom.

This is the first stage in the SDLC workflow. All other Stages (Backend, Frontend, N8N, QA) must consult Analysis documentation before starting their work.

## Responsibility

Analysis owns:

- **Overall System Architecture**: Complete system design, component relationships, and technical decisions
- **Requirements**: Functional and non-functional requirements for the entire project
- **Specifications**: Detailed specifications for features, APIs, workflows, and integrations
- **Cross-Stage Contracts**: Interface definitions, data contracts, and dependencies between stages
- **Architecture Decisions**: History of technical decisions and their rationale
- **Task Analysis**: Task analysis documents and implementation instructions
- **Business Rules**: Domain logic, workflows, and business constraints
- **Technical Context**: Shared technical knowledge required by all implementation stages

## Directory Structure

```
analysis/
├── docs/
│   ├── architecture/
│   │   ├── architecture.md         # Overall system architecture
│   │   └── ...
│   │
│   ├── requirements/
│   │   └── ...                     # System requirements
│   │
│   ├── specifications/
│   │   ├── api.md                  # API specifications
│   │   ├── multi-model-ai-guide.md # AI system specifications
│   │   ├── per-stage-model-configuration.md
│   │   └── ...
│   │
│   ├── workflows/
│   │   ├── git-release-flow.md     # Git branching strategy
│   │   ├── design-and-automation.md # SDLC automation workflows
│   │   └── ...
│   │
│   ├── decisions/
│   │   ├── REPOSITORY-STRATEGY-*.md # Repository architecture decisions
│   │   ├── team-workflow-*.md
│   │   └── ...
│   │
│   ├── graphify/                   # Code knowledge graph
│   │   ├── graph.html
│   │   ├── GRAPH_REPORT.md
│   │   └── ...
│   │
│   ├── sdlc-platform-guide.md      # SDLC platform guide
│   ├── known-issues.md             # Known issues and improvement backlog
│   └── README.md                   # This file
│
├── tasks/                          # Task analysis templates and documents
├── reports/                        # Analysis reports and findings
└── README.md                       # Stage entry point (this file)
```

## Key Documentation

### Architecture
- **[architecture.md](docs/architecture/architecture.md)**: Complete system architecture including components, workflows, state machines, and multi-model AI system

### Specifications
- **[api.md](docs/specifications/api.md)**: API endpoint specifications and contracts
- **[multi-model-ai-guide.md](docs/specifications/multi-model-ai-guide.md)**: Complete guide to the multi-model AI system including Ollama integration
- **[per-stage-model-configuration.md](docs/specifications/per-stage-model-configuration.md)**: Model configuration per SDLC stage

### Workflows
- **[git-release-flow.md](docs/workflows/git-release-flow.md)**: Git branching strategy, branch naming, and release workflow
- **[design-and-automation.md](docs/workflows/design-and-automation.md)**: Design system and SDLC automation workflows including risk management and approval gates

### Decisions
- **[REPOSITORY-STRATEGY-SUMMARY.md](docs/decisions/REPOSITORY-STRATEGY-SUMMARY.md)**: Repository strategy implementation summary
- **Architecture Decision Records (ADRs)**: Various documents recording key architectural decisions

### Code Knowledge
- **[graphify/](docs/graphify/)**: Interactive code graph visualization and analysis
  - Open `graph.html` in browser for interactive exploration
  - See `GRAPH_REPORT.md` for analysis findings

### General
- **[sdlc-platform-guide.md](docs/sdlc-platform-guide.md)**: Complete SDLC platform usage guide
- **[known-issues.md](docs/known-issues.md)**: Known issues, bugs, and improvement opportunities

## For Analysis Agents

When working on an Analysis task:

1. **Read Existing Documentation First**: Review relevant architecture, requirements, and specifications before making changes
2. **Maintain Consistency**: Ensure new analysis aligns with existing architectural decisions
3. **Update Cross-References**: When adding or modifying documentation, update links in related documents
4. **Document Decisions**: Record significant architectural or design decisions in `docs/decisions/`
5. **Consider All Stages**: Analysis decisions affect Backend, Frontend, N8N, and QA - document impacts clearly

### Required Reading for Analysis Tasks

Before starting any Analysis task, read:
- Relevant section of `docs/architecture/architecture.md`
- Related specifications from `docs/specifications/`
- Applicable architecture decisions from `docs/decisions/`
- Any task-specific analysis documents

### Output Locations

- **New Features**: Document requirements in `docs/requirements/`, specifications in `docs/specifications/`
- **Architecture Changes**: Update `docs/architecture/architecture.md`, record decision in `docs/decisions/`
- **Task Analysis**: Create analysis document in `tasks/` with task ID
- **Analysis Reports**: Place findings and research reports in `reports/`

## Dependencies

Analysis Stage has no dependencies on other stages. All other stages depend on Analysis for:

- Requirements and specifications
- Architecture guidance
- Technical contracts and interfaces
- Workflow definitions

## Related Stages

- **Backend**: Implements backend specifications → reads `docs/specifications/api.md`
- **Frontend**: Implements UI specifications → reads `docs/specifications/`
- **N8N**: Implements workflow automation → reads `docs/workflows/`
- **QA**: Validates requirements → reads `docs/requirements/` and `docs/specifications/`

## Repository Strategy

This is a **logical repository** within TaskLoom's Monorepo structure.

- **Physical Repository**: TaskLoom (single Git repository)
- **Logical Repository Root**: `analysis/`
- **Working Directory**: `analysis/` for Analysis Agent tasks
- **Branch Pattern (Monorepo)**: `{task-id}-analysis` (e.g., `STSC-1001-analysis`)

In Multi-Repository mode, Analysis would be a separate physical Git repository.

## Testing

Analysis documentation should be:

- **Clear**: Understandable by all stages without ambiguity
- **Complete**: Sufficient for implementation without guessing
- **Consistent**: Aligned with existing architecture and decisions
- **Maintained**: Updated when implementation reveals issues or gaps

Analysis outputs are validated by:
- Implementation stage feasibility
- QA test coverage adequacy
- Architectural consistency review
- Cross-stage interface compatibility

