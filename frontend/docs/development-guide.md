# Frontend Development Guide

## Setup

### Prerequisites
- Node.js 18 or higher
- npm

### Installation

```powershell
cd frontend
npm install
```

### Development Server

```powershell
# Start dev server with hot reload
npm run dev

# Backend must be running on :8003
# Frontend will be on http://localhost:5173
```

### Build

```powershell
# Production build
npm run build

# Output in dist/
```

## Project Structure

```
src/
├── main.jsx                 # Entry point
├── dashboard.jsx            # Classic task UI
├── sdlc_dashboard.jsx       # SDLC pipeline UI
├── project_builder.jsx      # Project creation
├── sdlc_*.jsx              # SDLC components
├── ui.jsx                  # Shared components
├── styles.css              # Global styles
└── ...
```

## Coding Standards

### Component Structure

```jsx
import React, { useState, useEffect } from 'react';
import { Button, Dialog } from '@radix-ui/themes';

export function MyComponent({ prop1, prop2 }) {
  // 1. State declarations
  const [state, setState] = useState(initialValue);
  
  // 2. Effects
  useEffect(() => {
    // Effect logic
  }, [dependencies]);
  
  // 3. Event handlers
  const handleClick = () => {
    setState(newValue);
  };
  
  // 4. Render
  return (
    <div>
      <Button onClick={handleClick}>
        {prop1}
      </Button>
    </div>
  );
}
```

### Naming Conventions

- **Components**: `PascalCase` - `MyComponent`
- **Functions**: `camelCase` - `handleClick`
- **Files**: `snake_case.jsx` - `my_component.jsx`
- **CSS Classes**: `kebab-case` - `my-component`

### State Management

```jsx
// Local state with useState
const [value, setValue] = useState(initial);

// Derived state
const derived = useMemo(() => computeValue(value), [value]);

// Side effects with useEffect
useEffect(() => {
  fetchData().then(setValue);
}, []);
```

### API Calls

```jsx
async function fetchData() {
  try {
    const response = await fetch('/api/endpoint');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('API error:', error);
    throw error;
  }
}
```

### Event Streaming

```jsx
useEffect(() => {
  const eventSource = new EventSource('/api/stream');
  
  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    updateState(data);
  };
  
  eventSource.onerror = () => {
    console.error('SSE error');
    eventSource.close();
  };
  
  return () => eventSource.close();
}, []);
```

## Styling

### Radix Themes

Use Radix UI components:

```jsx
import { Button, Dialog, Flex, Text } from '@radix-ui/themes';

<Flex direction="column" gap="3">
  <Text size="3">Content</Text>
  <Button>Action</Button>
</Flex>
```

### Custom Styles

```jsx
// styles.css
.my-component {
  padding: 1rem;
  background: var(--color-background);
}

// Component
<div className="my-component">
  Content
</div>
```

### Design Tokens

Use CSS variables from Radix:

```css
color: var(--accent-9);
background: var(--gray-2);
border: 1px solid var(--gray-6);
```

## Internationalization

### Using Translations

```jsx
import { useTranslation } from './translation_context';

function Component() {
  const { t, language } = useTranslation();
  
  return (
    <div>
      <h1>{t('title', 'Default Title')}</h1>
      <p dir={language === 'fa' ? 'rtl' : 'ltr'}>
        {t('description', 'Default description')}
      </p>
    </div>
  );
}
```

### Adding Translations

In `i18n.ts`:

```typescript
export const translations = {
  en: {
    'my.key': 'English text',
  },
  fa: {
    'my.key': 'متن فارسی',
  }
};
```

## Common Patterns

### Form Handling

```jsx
function MyForm() {
  const [form, setForm] = useState({ name: '', value: '' });
  
  const handleChange = (field) => (e) => {
    setForm({ ...form, [field]: e.target.value });
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitForm(form);
  };
  
  return (
    <form onSubmit={handleSubmit}>
      <input value={form.name} onChange={handleChange('name')} />
      <button type="submit">Submit</button>
    </form>
  );
}
```

### Loading States

```jsx
function DataComponent() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  useEffect(() => {
    fetchData()
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);
  
  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  return <div>Data: {JSON.stringify(data)}</div>;
}
```

### Modal Dialogs

```jsx
import { Dialog, Button } from '@radix-ui/themes';

function MyDialog() {
  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button>Open</Button>
      </Dialog.Trigger>
      
      <Dialog.Content>
        <Dialog.Title>Title</Dialog.Title>
        <Dialog.Description>
          Description
        </Dialog.Description>
        
        <Flex gap="3" justify="end">
          <Dialog.Close>
            <Button variant="soft">Cancel</Button>
          </Dialog.Close>
          <Button>Confirm</Button>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
```

## Testing

```javascript
// Coming soon: Component tests with Vitest + React Testing Library
```

## Debugging

### React DevTools

Install React DevTools browser extension for component inspection.

### Console Logging

```javascript
console.log('Debug:', value);
console.error('Error:', error);
console.table(arrayData);
```

### Network Tab

Use browser DevTools Network tab to inspect API calls and responses.

## Performance

### Code Splitting

```jsx
import { lazy, Suspense } from 'react';

const HeavyComponent = lazy(() => import('./HeavyComponent'));

function App() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <HeavyComponent />
    </Suspense>
  );
}
```

### Memoization

```jsx
import { useMemo, useCallback } from 'react';

// Memoize expensive computations
const result = useMemo(() => expensiveComputation(data), [data]);

// Memoize callbacks
const handleClick = useCallback(() => {
  doSomething(value);
}, [value]);
```

## Build Optimization

```powershell
# Analyze bundle size
npm run build
# Check dist/ size

# Preview production build
npm run preview
```

## Resources

- **React Docs**: https://react.dev/
- **Vite Docs**: https://vitejs.dev/
- **Radix UI**: https://www.radix-ui.com/themes/docs/overview/getting-started
- **MDN Web Docs**: https://developer.mozilla.org/

