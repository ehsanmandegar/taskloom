# Local Taskloom preview

After each round of application changes, rebuild the frontend if affected, restart this project's Taskloom instance on 127.0.0.1:8003, and verify http://localhost:8003/ before reporting completion. Keep the existing data configuration. If restarting is blocked, report that explicitly and keep the same port.

# TaskLoom UI/UX standards

Apply these defaults to every new design, screenshot, feature, page and redesign, including login, nested views and dialogs. Follow explicit user changes to these defaults. Translate supplied references into TaskLoom's shared visual language. Preserve functionality, real data, API contracts and permission checks. Avoid unnecessary backend changes and mock data in the product.

## Design workflow

- Inspect the frontend architecture, reachable views, shared components and existing workflows before editing. For a new full redesign, present an audit, design system, navigation map, main screen examples and phased plan for approval before implementation. The current plan in docs/taskloom-ux-review.html is already approved. Continue approved work without requesting approval again.
- Keep the engineering workspace focused. Use Linear for navigation and tasks, Vercel for execution diagnostics, Raycast for commands, Notion for knowledge and Attio for data views as inspiration. Keep TaskLoom's own identity. Avoid repetitive cards, duplicate headings, decorative metrics and duplicate navigation.
- Extend frontend/src/design_tokens.css, ui_kit.jsx, ui_kit.css and ui.jsx. Centralize color, typography, spacing, layout, controls, tables, cards, dialogs, drawers, dropdowns, tabs, badges, tooltips, notifications and loading states. Reuse shared components across pages.
- Use restrained orange accents, neutral surfaces, subtle borders and shadows, readable Vazirmatn typography, consistent Lucide icons, clear hierarchy and short purposeful motion. Respect reduced motion. Provide equal quality in light and dark themes.
- Localize all visible and accessible text. Support Persian RTL and English LTR using logical CSS properties. Isolate technical identifiers, logs and code in LTR. Ensure contrast, keyboard access, visible focus, focus restoration and touch-friendly controls.

## Product behavior

- Cover regular user, team admin and super admin login and authorized destinations. Keep membership distinct from project and stage assignments such as analyst, backend and frontend. Scope navigation, commands, results and actions to actual permissions. Never infer permissions from labels.
- Keep the collapsible sidebar and mobile drawer organized by workspace, work management, AI, engineering and administration where features exist. Keep breadcrumbs, search, commands, notifications and profile accessible in a compact header. Use a workspace selector only when relevant.
- Show actionable dashboard metrics, pipeline health, recent activity and errors. Support project list/grid, search, filters, status, members, repositories and activity. Keep tasks searchable and sortable with priority, status, owner, agent, project, history and a details drawer.
- Show SDLC stages with actors, timing, outputs, warnings, execution details and authorized return actions. Distinguish running, success, failure, stopped and awaiting approval with text and icons alongside color.
- Prioritize conversation history and output. Keep project, agent, runner, model and knowledge context accessible without crowding the transcript. Make execution steps, timing, inputs, outputs, logs, errors and available stack traces inspectable. Preserve reviews, Git, QA, releases, integrations and settings.
- Provide permission-aware global search, Ctrl/Cmd+K command palette, shortcuts, quick actions, context menus and saved filters where relevant. Include useful empty, loading, error and success states. Confirm sensitive actions.

## Verification

- Run relevant tests and the local preview procedure above. Check every affected destination and interaction in real browsers across authorized roles, both themes, RTL/LTR and mobile, tablet and desktop widths. For a full redesign cover every page, tab, drawer and login mode. Check clipping, overflow, focus, keyboard navigation, console errors and permission boundaries.
- Use available authorized sessions without disrupting user work. Verify current identity before relying on a browser port. Preserve data and avoid destructive test actions. Report tested coverage, missing sessions and unverified flows separately from source review.
