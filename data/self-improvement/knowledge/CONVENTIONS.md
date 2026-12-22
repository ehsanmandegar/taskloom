# Conventions

## Git

- Task branches are named exactly like the task ID (`SDLC-1001`, `SDLC-1002`, …).
- Base branch for all tasks: `sandbox`. Never start from `main`, `develop`, or `master`.
- Commit messages: imperative English, `type(scope): what` format.
  Examples: `feat(backend): add project metrics endpoint`, `fix(frontend): correct RTL layout in task cards`
- Never commit directly to `sandbox`, `develop`, `main`, `master`, or `release/*`.
- One concern per commit. Keep commits small and reviewable.

## Python (Backend)

- Python 3.10+ syntax. Use `X | Y` unions, match statements, walrus operator where they improve clarity.
- Pydantic v2 for all data models. Use `model_validate()`, not `parse_obj()`.
- Type-annotate every function parameter and return type.
- Use `async def` and `await` for all I/O-bound operations; use `asyncio.to_thread()` for blocking calls.
- Tests with pytest. Test file names: `test_<module>.py`. Test function names: `test_<what>_<condition>`.
- Run tests: `python -m pytest -q` from the repo root.
- No new dependencies without explicit approval. Add to `requirements.txt` with pinned major version.
- Never put credentials, tokens, or secrets in code. Use environment variables or `secret_store.py`.
- Preserve backward compatibility: new Pydantic fields must have defaults so old JSON files load unchanged.

## JavaScript / React (Frontend)

- React 18 with functional components and hooks only. No class components.
- Radix Themes (`@radix-ui/themes`) for UI primitives. Use `ModalShell` from `ui.jsx` for modals.
- Lucide React for icons. Vazirmatn font is bundled (no Google Fonts).
- RTL/LTR text: use `dir="auto"` on user-visible text, `dir="rtl"` for the top-level `DirectionProvider`.
- Translations: add both Farsi and English keys to `i18n.ts`, use `useTranslation()` hook.
- Tests: `node --test` runner. Test files: `*.test.js` or `*.test.jsx`.
- Run tests: `npm test` from `frontend/`.
- No inline styles. Use Radix tokens (`--accent-9`, `--gray-6`, etc.) or classes from `design.css`.

## Documentation

- Update affected `docs/*.md` files in the same task as the code change.
- API changes: update `docs/api.md`.
- Architecture changes: update `docs/architecture.md` and `knowledge/ARCHITECTURE.md`.
- Each stage's README.md reflects the current commands (install, test, run).

## Workflow Config Flags

| Flag | Meaning |
|------|---------|
| `require_analysis_approval` | A human reviews the analysis before development starts |
| `auto_analysis_approval` | Skip the gate when analysis has no open issues/questions |
| `require_final_human_approval` | A human approves before merging into develop |
| `auto_final_approval` | Auto-approve + merge when risk ≤ `auto_approval_max_risk` |
| `auto_retry_failed_stages` | Re-run a failed stage N times before escalating |
| `auto_backend_review` | Auto-run Analyst review gate after backend stage |
| `auto_frontend_review` | Auto-run Analyst review gate after frontend stage |
| `auto_qa_review` | Auto-run Analyst review gate after QA stage |
| `require_po_approval` | PO must give final go/no-go before task is released |

## Definition of Done

A task is done when:
- All acceptance criteria from the analysis are met.
- Automated tests pass (backend pytest + frontend node --test).
- No unrelated files were changed.
- README and docs reflect the change.
- The task branch is merged into `develop`.
