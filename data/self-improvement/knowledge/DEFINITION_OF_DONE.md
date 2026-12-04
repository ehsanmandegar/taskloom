# Definition of Done

A task is complete and ready to merge when ALL of the following are true:

## Code Quality
- [ ] The implementation matches the specification from the analysis stage.
- [ ] All acceptance criteria are explicitly verified (automated test or documented manual check).
- [ ] No dead code, commented-out blocks, or TODO comments left in the diff.
- [ ] Type annotations are present on all new functions.

## Tests
- [ ] `python -m pytest -q` passes with zero failures (backend).
- [ ] `npm test` passes with zero failures (frontend, if changed).
- [ ] New behavior has at least one automated test covering the happy path.
- [ ] Edge cases and error paths identified in the analysis have tests.

## Documentation
- [ ] `docs/api.md` updated if any API endpoint was added, changed, or removed.
- [ ] `docs/architecture.md` updated if any architectural decision changed.
- [ ] The affected stage's `README.md` reflects current install/test/run commands.
- [ ] `knowledge/ARCHITECTURE.md` updated if the system design changed.

## Safety
- [ ] No secrets, tokens, or passwords in any committed file.
- [ ] New Pydantic fields have defaults (backward compatibility with existing JSON files).
- [ ] No new dependency added without explicit task approval.
- [ ] No force-push, no deletion of protected branches.

## Review Gates
- [ ] Analyst review approved (backend_review or frontend_review gate passed).
- [ ] QA review passed (qa_review gate passed).
- [ ] Analyst final review completed.
- [ ] Product Owner approved (if `require_po_approval` is on).
