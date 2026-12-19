# Frontend Stage

## راه‌اندازی رابط

از ریشه با `npm --prefix frontend ci` وابستگی‌ها را نصب کنید و با `npm --prefix frontend run dev` رابط را اجرا کنید. فایل [پیکربندی](vite.config.js) درخواست‌های /api را به سرور می‌فرستد. برای اجرای هم‌زمان هر دو بخش در ویندوز از `TASKLOOM.bat dev` استفاده کنید.

[نقشهٔ صفحه‌ها و جریان داده](../docs/knowledge/frontend/README.md) · [تست‌ها](../tests/README.md) · [سایت نمونه](examples/intro-website/README.md)

[کتاب دانش فارسی](../docs/knowledge/frontend/README.md) · [درخت پروژه](../docs/knowledge/tree.md)

## Overview

The Frontend Stage owns the TaskLoom user interface, implemented as a React application built with Vite. It provides dashboards for classic task management, SDLC workflows, project management, and system configuration.

## Responsibility

Frontend owns:

- **User Interface**: All UI components, layouts, and interactions
- **Dashboard Views**: Classic task dashboard, SDLC pipeline dashboard, project builder
- **State Management**: Client-side state, form handling, data synchronization
- **API Integration**: HTTP client for backend API communication
- **Real-time Updates**: Server-Sent Events (SSE) for live data streaming
- **Internationalization**: Multi-language support (Persian/English)
- **Design System**: Radix Themes integration, custom styling
- **Frontend Testing**: Component tests, UI behavior tests

## Directory Structure

```
frontend/
├── src/
│   ├── dashboard.jsx           # Classic task dashboard
│   ├── sdlc_dashboard.jsx      # SDLC workflow dashboard
│   ├── project_builder.jsx     # Project creation UI
│   ├── release_management.jsx  # Release management UI
│   ├── model_settings.jsx      # AI model configuration UI
│   ├── ai_provider_config.jsx  # Provider configuration UI
│   ├── git_tasks.jsx           # Git task management
│   ├── sdlc_*.jsx              # SDLC-specific components
│   ├── ui.jsx                  # Shared UI components
│   ├── markdown.jsx            # Markdown rendering
│   ├── language_selector.jsx   # Language switcher
│   ├── translation_context.jsx # i18n context
│   ├── theme.js                # Theme configuration
│   ├── styles.css              # Global styles
│   ├── design.css              # Design system styles
│   └── main.jsx                # Application entry point
│
├── tests/
│   └── ...                     # Frontend tests (to be added)
│
├── docs/
│   ├── ui-map.md               # UI structure and navigation
│   ├── development-guide.md    # Frontend development guide
│   ├── architecture.md         # Frontend architecture
│   └── testing-guide.md        # Frontend testing guide
│
├── dist/                       # Build output (generated)
├── node_modules/               # Dependencies (generated)
├── package.json                # Dependencies and scripts
├── vite.config.js              # Vite configuration
└── README.md                   # This file
```

## Key Components

### Dashboards

- **dashboard.jsx**: Classic task management interface with form, chat, diff viewer, test results
- **sdlc_dashboard.jsx**: SDLC pipeline interface with Kanban board, human inbox, project/task management
- **project_builder.jsx**: Project creation wizard with stack selection, autonomy levels, repository strategy
- **release_management.jsx**: Release planning and execution interface

### SDLC Components

- **sdlc_pipeline_view.jsx**: Visual pipeline representation
- **sdlc_automation.jsx**: Automation settings and controls
- **sdlc_stats_summary.jsx**: Statistics and analytics
- **sdlc_tabs.jsx**: Tab navigation system

### Configuration

- **model_settings.jsx**: Project and stage-specific model configuration
- **ai_provider_config.jsx**: Provider selection and settings
- **language_selector.jsx**: UI language switcher

### Shared Components

- **ui.jsx**: Reusable UI components (buttons, dialogs, forms)
- **markdown.jsx**: Markdown rendering with syntax highlighting
- **git_tasks.jsx**: Git operations UI components

## For Frontend Agents

When working on a Frontend task:

1. **Read Documentation First**:
   - Review `docs/development-guide.md` for coding standards and patterns
   - Review `docs/architecture.md` for frontend architecture
   - Review `docs/ui-map.md` for UI structure
   - Review relevant Analysis specifications from `../docs/analysis/docs/specifications/`

2. **Write Tests**:
   - Add component tests for new features
   - Add interaction tests for user workflows
   - Ensure tests pass with npm test

3. **Follow Existing Patterns**:
   - Use React hooks for state management
   - Use Radix UI components
   - Follow existing styling conventions
   - Maintain responsive design

4. **Frontend-Specific Concerns**:
   - Accessibility (WCAG compliance)
   - Performance (bundle size, render optimization)
   - Browser compatibility
   - Responsive design (mobile, tablet, desktop)

### Required Reading for Frontend Tasks

Before starting any Frontend task, read:
- `docs/development-guide.md` - Development practices
- `docs/architecture.md` - Frontend architecture
- `docs/ui-map.md` - UI structure and navigation
- `../docs/analysis/docs/specifications/api.md` - API contracts
- `../docs/analysis/docs/architecture/architecture.md` - Overall system architecture

### Development Setup

```powershell
# Install dependencies
npm install

# Run development server (hot reload)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run tests
npm test

# Run linter
npm run lint
```

### Development Server

```powershell
# Start Vite dev server on :5173
npm run dev

# Backend must be running on :8003
# Vite proxies /api requests to backend
```

## Dependencies

Frontend depends on:

- **Analysis**: For overall system understanding and API specifications
- **Backend**: API endpoints for all functionality
- **Node.js 18+**: Runtime environment
- **React**: UI framework
- **Vite**: Build tool and dev server
- **Radix UI**: Component library
- **Lucide React**: Icons

Frontend is depended on by:

- **End Users**: Primary interface for all TaskLoom functionality

## Repository Strategy

This is a **logical repository** within TaskLoom's Monorepo structure.

- **Physical Repository**: TaskLoom (single Git repository)
- **Logical Repository Root**: `frontend/`
- **Working Directory**: `frontend/` for Frontend Agent tasks
- **Branch Pattern (Monorepo)**: `{task-id}-frontend` (e.g., `STSC-1001-frontend`)

In Multi-Repository mode, Frontend would be a separate physical Git repository.

## Build and Deployment

### Production Build

```powershell
npm run build
```

Output: `dist/` directory with optimized static files

### Served by Backend

Backend serves the built frontend from `/` route:

```python
# In backend/app/main.py
app.mount("/", StaticFiles(directory="../frontend/dist", html=True))
```

### Environment-Specific Configuration

- **Development**: Vite dev server (:5173) proxies API to :8003
- **Production**: Backend serves static build and API from same port (:8003)

## API Integration

### HTTP Client

```javascript
// API calls use relative URLs
const response = await fetch('/api/sdlc/tasks', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data)
});
```

### Server-Sent Events

```javascript
// Live updates via SSE
const eventSource = new EventSource(`/api/tasks/${taskId}/stream`);
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  updateUI(data);
};
```

### Error Handling

```javascript
try {
  const response = await fetch('/api/endpoint');
  if (!response.ok) {
    const error = await response.json();
    showError(error.detail);
  }
  return await response.json();
} catch (error) {
  showError('Network error or server unavailable');
}
```

## Internationalization

### Translation System

```javascript
import { useTranslation } from './translation_context';

function Component() {
  const { t, language } = useTranslation();
  
  return <div>{t('key', 'Default text')}</div>;
}
```

### Language Files

Translations defined in `i18n.ts`:

```typescript
const translations = {
  en: { /* English translations */ },
  fa: { /* Persian translations */ }
};
```

### RTL Support

Persian UI uses RTL layout automatically based on selected language.

## Testing Strategy

Frontend tests validate:

- **Component Rendering**: Components render correctly with props
- **User Interactions**: Click, type, navigation work as expected
- **State Management**: State updates correctly on user actions
- **API Integration**: API calls made with correct parameters
- **Error States**: Errors displayed appropriately

Frontend tests do NOT validate:

- **Backend Behavior** (Backend's responsibility)
- **Business Requirements** (QA's responsibility)
- **End-to-End Workflows** (QA's responsibility)

## Related Documentation

- **UI Map**: `docs/ui-map.md`
- **Overall Architecture**: `../docs/analysis/docs/architecture/architecture.md`
- **API Specifications**: `../docs/analysis/docs/specifications/api.md`
- **Design System**: `../docs/analysis/docs/workflows/design-and-automation.md`

