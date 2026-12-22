# TaskLoom Repository Restructuring - Migration Plan

## Current Structure Analysis

```
TaskLoom/
├── backend/          # Backend source code
│   └── app/         # Backend application modules
├── frontend/         # Frontend source code
│   └── src/         # React components
├── docs/            # Overall documentation (conflicting ownership)
├── tests/           # Backend implementation tests
├── data/            # Runtime data storage
├── scripts/         # (not found as directory, root scripts only)
├── TASKLOOM.bat     # Startup script
├── main.py          # Entry point
└── README.md        # Root README
```

## Target Structure (Monorepo Mode)

```
TaskLoom/
├── analysis/
│   ├── docs/
│   │   ├── architecture/        # Overall system architecture
│   │   ├── requirements/        # System requirements
│   │   ├── specifications/      # Functional specs
│   │   ├── workflows/           # Cross-stage workflows
│   │   ├── decisions/           # Architecture decisions
│   │   └── README.md
│   ├── tasks/                   # Task analysis templates
│   ├── reports/                 # Analysis reports
│   └── README.md                # Analysis Stage entry point
│
├── backend/
│   ├── app/                     # Backend source (unchanged)
│   ├── tests/                   # Backend tests (moved from root)
│   ├── docs/
│   │   ├── development-guide.md
│   │   ├── architecture.md      # Backend-specific architecture
│   │   └── testing-guide.md
│   └── README.md                # Backend Stage entry point
│
├── frontend/
│   ├── src/                     # Frontend source (unchanged)
│   ├── tests/                   # Frontend tests (if any)
│   ├── docs/
│   │   ├── development-guide.md
│   │   ├── architecture.md      # Frontend-specific architecture
│   │   └── testing-guide.md
│   └── README.md                # Frontend Stage entry point
│
├── n8n/
│   ├── workflows/               # N8N workflow definitions
│   ├── docs/
│   │   ├── development-guide.md
│   │   └── workflow-guide.md
│   └── README.md                # N8N Stage entry point
│
├── qa/
│   ├── backend/
│   │   ├── test-cases/          # Backend black-box tests
│   │   └── README.md
│   ├── frontend/
│   │   ├── test-cases/          # Frontend black-box tests
│   │   └── README.md
│   ├── integration/             # Cross-component tests
│   ├── acceptance/              # Acceptance tests
│   ├── regression/              # Regression tests
│   ├── docs/
│   │   ├── testing-strategy.md
│   │   ├── test-case-guidelines.md
│   │   └── execution-guide.md
│   └── README.md                # QA Stage entry point
│
├── data/                        # Runtime data (unchanged)
├── TASKLOOM.bat                 # Startup script
├── main.py                      # Entry point
└── README.md                    # Root README (project introduction only)
```

## Migration Steps

### Phase 1: Create Analysis Stage
- Create `analysis/` directory structure
- Move relevant docs from `docs/` to `analysis/docs/`
- Create Analysis Stage README
- Create subdirectories for architecture, requirements, specifications, workflows, decisions

### Phase 2: Restructure Backend Stage
- Move `tests/` to `backend/tests/`
- Create `backend/docs/` directory
- Create Backend Stage README
- Write backend development guide
- Write backend testing guide

### Phase 3: Restructure Frontend Stage
- Create `frontend/tests/` directory
- Create `frontend/docs/` directory
- Create Frontend Stage README
- Write frontend development guide
- Write frontend testing guide

### Phase 4: Create N8N Stage
- Create `n8n/` directory structure
- Create `n8n/workflows/` directory
- Create `n8n/docs/` directory
- Create N8N Stage README
- Write N8N development guide

### Phase 5: Create QA Stage
- Create `qa/` directory structure with subdirectories
- Create QA Stage README
- Write QA testing strategy
- Write test case guidelines
- Write execution guide

### Phase 6: Update Root Documentation
- Update root README to reference Stage documentation
- Keep root README minimal (introduction, quick start, links)
- Remove redundant overall documentation from root

### Phase 7: Update Configuration
- Update project configuration to reflect Monorepo structure
- Update Agent configurations for each Stage
- Update paths in TASKLOOM.bat if needed
- Update any hardcoded paths in backend/frontend

### Phase 8: Validation
- Test backend startup
- Test frontend startup and build
- Test TASKLOOM.bat
- Verify all Stage documentation is accessible
- Verify Agent working directory resolution

## Documentation Ownership Mapping

| Document | Current Location | Target Location | Owner |
|----------|-----------------|-----------------|-------|
| architecture.md | docs/ | analysis/docs/architecture/ | Analysis |
| api.md | docs/ | analysis/docs/specifications/ | Analysis |
| git-release-flow.md | docs/ | analysis/docs/workflows/ | Analysis |
| design-and-automation.md | docs/ | analysis/docs/workflows/ | Analysis |
| REPOSITORY-STRATEGY-*.md | docs/ | analysis/docs/decisions/ | Analysis |
| multi-model-ai-guide.md | docs/ | analysis/docs/specifications/ | Analysis |
| per-stage-model-configuration.md | docs/ | analysis/docs/specifications/ | Analysis |
| sdlc-platform-guide.md | docs/ | analysis/docs/ | Analysis |
| known-issues.md | docs/ | analysis/docs/ | Analysis |
| ui-map.md | docs/ | frontend/docs/ | Frontend |
| graphify/ | docs/graphify/ | analysis/docs/graphify/ | Analysis |

## Test Ownership Mapping

| Test File | Current Location | Target Location | Owner |
|-----------|-----------------|-----------------|-------|
| test_api.py | tests/ | backend/tests/ | Backend |
| test_command_stdin.py | tests/ | backend/tests/ | Backend |
| test_git_flow.py | tests/ | backend/tests/ | Backend |
| test_multi_provider.py | tests/ | backend/tests/ | Backend |
| test_packaging.py | tests/ | backend/tests/ | Backend |
| test_project_builder.py | tests/ | backend/tests/ | Backend |
| test_project_delete.py | tests/ | backend/tests/ | Backend |
| test_project_repository.py | tests/ | backend/tests/ | Backend |
| test_releases.py | tests/ | backend/tests/ | Backend |
| test_run_guides.py | tests/ | backend/tests/ | Backend |
| test_sdlc_*.py | tests/ | backend/tests/ | Backend |
| test_secret_store.py | tests/ | backend/tests/ | Backend |
| gitflow_helpers.py | tests/ | backend/tests/ | Backend |

## Files to Update

### Configuration Files
- None currently (TaskLoom uses internal configuration)
- Future: Add Stage repository configuration

### Scripts
- TASKLOOM.bat (verify paths, likely no changes needed)

### Code Files
- May need path updates if any hardcoded references exist
- Should use configuration-driven paths

## Validation Checklist

- [ ] Backend starts successfully
- [ ] Frontend builds successfully
- [ ] Frontend dev mode works
- [ ] TASKLOOM.bat works in normal mode
- [ ] TASKLOOM.bat works in dev mode
- [ ] All tests run successfully from new location
- [ ] pytest finds tests in backend/tests/
- [ ] All Stage READMEs exist and are complete
- [ ] All Stage documentation directories exist
- [ ] Root README updated to link to Stages
- [ ] No broken documentation links
- [ ] Git history preserved

## Risk Assessment

**Low Risk:**
- Moving documentation files (no code impact)
- Creating new directories (no breaking changes)
- Creating README files (additive only)

**Medium Risk:**
- Moving tests directory (must update test discovery)
- Updating TASKLOOM.bat paths (must verify)

**Mitigation:**
- Test after each phase
- Keep backup of original structure
- Use Git to track all changes
- Validate before committing

## Post-Migration Tasks

1. Update TaskLoom configuration to use Monorepo mode
2. Set repository strategy: `repository_strategy = monorepo`
3. Configure Stage mappings:
   - Analysis → `analysis/`
   - Backend → `backend/`
   - Frontend → `frontend/`
   - N8N → `n8n/`
   - QA → `qa/`
4. Update Agent working directory resolution
5. Test full workflow with Monorepo structure
6. Update any external documentation references

## Timeline Estimate

- Phase 1-6: 2-3 hours (directory creation, file moves, documentation)
- Phase 7: 1 hour (configuration updates)
- Phase 8: 1-2 hours (validation and testing)
- **Total: 4-6 hours**

## Success Criteria

✅ All five logical Stage repositories exist with proper structure
✅ Each Stage has its own README and documentation directory
✅ Backend tests moved to backend/tests/ and pass
✅ Root README links to Stage documentation
✅ No documentation duplication between root and Analysis
✅ TASKLOOM.bat works without modification
✅ Backend and frontend start successfully
✅ All existing functionality preserved
✅ Clear ownership boundaries established

