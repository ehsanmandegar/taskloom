# TaskLoom Project Creation Implementation Checklist

## Status Legend
- ✅ **Already implemented**: Reuse existing functionality
- 🔧 **Partially implemented**: Extend existing functionality
- ❌ **Missing**: New implementation required

---

## PHASE 1 – Existing Implementation Audit

### Project Creation Infrastructure
| Component | Status | Notes |
|-----------|--------|-------|
| Project Builder Backend | ✅ | `backend/app/project_builder.py` - Full implementation |
| Project Builder API | ✅ | `/api/sdlc/project-builder` endpoint exists |
| Project Builder Frontend | ✅ | `frontend/src/project_builder.jsx` - Basic UI |
| Blueprint Generation | ✅ | `plan()` function generates complete project structure |
| AI Enrichment | ✅ | AI refiner with Claude/Ollama fallback |
| Stage Templates | ✅ | Full stage scaffolding for all stages |
| Repository Initialization | ✅ | Git init + initial commit per stage |
| Knowledge Documents | ✅ | PROJECT.md, ARCHITECTURE.md, CONVENTIONS.md |

### Technology Selection
| Component | Status | Notes |
|-----------|--------|-------|
| Stack Detection | ✅ | Auto-detect python/node/web from description |
| Stage Detection | ✅ | Auto-detect which stages are needed |
| Technology Dropdown | ❌ | Currently only "stack" (python/node/web/auto) |
| Per-Stage Technology | ❌ | No per-stage technology configuration |
| Technology Registry | ❌ | No extensible technology catalog |

### AI Provider/Model/Agent Selection
| Component | Status | Notes |
|-----------|--------|-------|
| Provider Registry | ✅ | `backend/app/providers.py` - Ollama, Codex, Claude |
| Model Discovery | ✅ | Ollama `/api/tags`, Codex App Server |
| Runtime Status | 🔧 | Exists but needs project creation context |
| Provider Selection UI | 🔧 | Exists in model_settings.jsx, needs integration |
| Agent Availability Check | ✅ | `check_availability()` per provider |
| Execution Profiles | ✅ | `backend/app/execution_profiles.py` exists |
| ProfileSelector Component | ✅ | `frontend/src/profile_selector.jsx` exists |

### Repository Strategy
| Component | Status | Notes |
|-----------|--------|-------|
| Monorepo Support | ✅ | Current TaskLoom uses monorepo |
| Multi-Repo Support | ✅ | Per-stage repositories via `RepositoryConfig` |
| Repository Mode Selection | ❌ | No UI to choose monorepo vs multi-repo |
| GitHub Integration | ✅ | Repository creation on first push |
| GitLab Integration | ❌ | Not implemented |
| Repository Naming | ✅ | `<project-id>-<stage>` convention exists |

### Conversational Interface
| Component | Status | Notes |
|-----------|--------|-------|
| AI Conversation UI | ❌ | No chat interface for requirements gathering |
| Project Specification Schema | ❌ | No versioned structured spec |
| Conversation Persistence | ❌ | No conversation state management |
| Requirement Extraction | ❌ | No structured requirement extraction |
| Multi-turn Dialogue | ❌ | Only single AI refinement call |

### Project Creation Workflow
| Component | Status | Notes |
|-----------|--------|-------|
| Initial Project Form | ✅ | Basic form exists in project_builder.jsx |
| Final Review Screen | ❌ | No review before creation |
| Progress Tracking | ❌ | No observable orchestration |
| Partial Failure Recovery | ❌ | All-or-nothing (removes on error) |
| Cancellation Support | ❌ | No cancel during creation |

---

## PHASE 2 – Conversational Requirements Gathering

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design conversation state schema | 🔴 High | Medium | None |
| Create conversation API endpoints | 🔴 High | Medium | State schema |
| Build conversation UI component | 🔴 High | High | API endpoints |
| Implement requirement extraction | 🟡 Medium | High | Conversation API |
| Add conversation persistence | 🟡 Medium | Low | State schema |
| Multi-language support | 🟢 Low | Low | Existing i18n |

---

## PHASE 3 – Technology Selection Per Stage

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design technology registry schema | 🔴 High | Low | None |
| Create technology selection UI | 🔴 High | Medium | Registry schema |
| Implement per-stage tech config | 🔴 High | Medium | UI complete |
| Update blueprint generation | 🔴 High | Medium | Tech config |
| Generate stage-specific scaffolding | 🟡 Medium | High | Blueprint update |

---

## PHASE 4 – Repository Strategy

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Add repository strategy selector | 🔴 High | Low | None |
| Implement monorepo generation | 🟡 Medium | Low | Existing code |
| Implement multi-repo generation | 🟡 Medium | Medium | Existing code |
| Update Git initialization | 🟡 Medium | Low | Strategy selection |
| Add repository metadata | 🟢 Low | Low | Git init |

---

## PHASE 5 – AI Configuration

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Integrate RuntimeStatus component | 🔴 High | Low | Existing component |
| Integrate ProfileSelector | 🔴 High | Medium | Existing component |
| Add discovery AI selection | 🟡 Medium | Medium | Profile integration |
| Add initialization AI selection | 🟡 Medium | Medium | Profile integration |
| Implement intelligent defaults | 🟡 Medium | Medium | Provider registry |
| Persist AI selections | 🟢 Low | Low | Project config |

---

## PHASE 6 – Project Review Screen

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design review screen UI | 🔴 High | Medium | All previous phases |
| Show final configuration | 🔴 High | Low | UI design |
| Add edit navigation | 🟡 Medium | Low | UI design |
| Implement approval action | 🟡 Medium | Low | Orchestration |

---

## PHASE 7 – Project Initialization Orchestration

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design orchestration service | 🔴 High | High | Review screen |
| Implement progress streaming | 🔴 High | High | Orchestration service |
| Add cancellation support | 🟡 Medium | Medium | Progress streaming |
| Implement retry logic | 🟡 Medium | High | Orchestration service |
| Add partial failure recovery | 🟡 Medium | High | Orchestration service |

---

## PHASE 8 – SDLC Workflow Compatibility

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Validate stage responsibilities | 🔴 High | Low | None |
| Ensure QA independence | 🔴 High | Low | None |
| Test with existing workflow | 🔴 High | Medium | All previous |
| Update workflow documentation | 🟡 Medium | Low | Testing complete |

---

## PHASE 9 – UI/UX Implementation

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design conversation interface | 🔴 High | High | Phase 2 complete |
| Implement technology selector | 🔴 High | Medium | Phase 3 complete |
| Create repository strategy UI | 🟡 Medium | Low | Phase 4 complete |
| Build AI configuration panel | 🟡 Medium | Medium | Phase 5 complete |
| Implement review screen | 🟡 Medium | Medium | Phase 6 complete |
| Add progress visualization | 🟡 Medium | High | Phase 7 complete |
| RTL/LTR support | 🟢 Low | Low | Existing i18n |

---

## PHASE 10 – Data Model and API

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Design conversation models | 🔴 High | Medium | Phase 2 design |
| Design technology models | 🔴 High | Low | Phase 3 design |
| Design orchestration models | 🔴 High | Medium | Phase 7 design |
| Implement conversation API | 🔴 High | Medium | Models complete |
| Implement orchestration API | 🔴 High | High | Models complete |
| Add validation logic | 🟡 Medium | Medium | API complete |

---

## PHASE 11 – Testing

### Implementation Plan
| Task | Priority | Complexity | Dependencies |
|------|----------|------------|--------------|
| Write conversation lifecycle tests | 🔴 High | Medium | Phase 2 complete |
| Write technology selection tests | 🔴 High | Low | Phase 3 complete |
| Write repository strategy tests | 🔴 High | Medium | Phase 4 complete |
| Write orchestration tests | 🔴 High | High | Phase 7 complete |
| Write integration tests | 🔴 High | High | All phases complete |
| Mock external services | 🟡 Medium | Medium | Test infrastructure |

---

## Implementation Priority Order

1. **Foundation (Weeks 1-2)**
   - Phase 10: Data models and basic API structure
   - Phase 2: Conversation state management (backend)
   - Phase 3: Technology registry and selection (backend)

2. **Core Features (Weeks 3-4)**
   - Phase 2: Conversation UI and dialogue system
   - Phase 3: Technology selection UI
   - Phase 4: Repository strategy implementation
   - Phase 5: AI configuration integration

3. **User Experience (Week 5)**
   - Phase 6: Review screen implementation
   - Phase 9: Complete UI/UX polish
   - RTL/LTR refinement

4. **Orchestration (Week 6)**
   - Phase 7: Project creation orchestration
   - Progress streaming
   - Error handling and recovery

5. **Quality Assurance (Week 7)**
   - Phase 11: Comprehensive testing
   - Phase 8: SDLC compatibility validation
   - Documentation updates

6. **Polish and Release (Week 8)**
   - Bug fixes from testing
   - Performance optimization
   - Final documentation
   - User acceptance testing

---

## Key Findings

### What We Can Reuse
1. **Project Builder Core**: The existing `project_builder.py` is production-ready
2. **Provider System**: Complete multi-provider AI abstraction exists
3. **Execution Profiles**: Profile management already implemented
4. **Repository Management**: Per-stage Git initialization works
5. **UI Components**: Many components exist and can be integrated

### What We Need to Build
1. **Conversational Interface**: No chat-based requirements gathering
2. **Technology Registry**: No extensible technology catalog
3. **Review Screen**: No final approval before creation
4. **Progress Orchestration**: No observable creation process
5. **Multi-turn AI Dialogue**: Only single AI call currently

### Critical Dependencies
1. Existing SDLC workflow must not be disrupted
2. Backward compatibility with existing projects required
3. Provider/Model/Agent system must remain flexible
4. Git repository conventions must be preserved
5. QA independence must be maintained

---

## Estimated Effort

| Phase | Estimated Time | Risk Level |
|-------|---------------|------------|
| Phase 1 | Complete | None |
| Phase 2 | 2 weeks | Medium |
| Phase 3 | 1 week | Low |
| Phase 4 | 1 week | Low |
| Phase 5 | 1 week | Medium |
| Phase 6 | 3 days | Low |
| Phase 7 | 2 weeks | High |
| Phase 8 | 3 days | Low |
| Phase 9 | 1 week | Medium |
| Phase 10 | 1 week | Medium |
| Phase 11 | 1 week | High |
| **Total** | **~8 weeks** | **Medium-High** |

---

**Next Step**: Begin implementation with Phase 10 (Data Models) and Phase 2 (Conversation Backend)
