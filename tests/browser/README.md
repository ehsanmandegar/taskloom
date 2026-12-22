# TaskLoom Test Suite

Comprehensive end-to-end testing for the TaskLoom application using Playwright.

## Overview

This test suite validates the functionality, performance, and user experience of TaskLoom across multiple aspects:

- **Application Tests** - Core functionality, loading, accessibility
- **API Tests** - Backend endpoints, response times, data handling
- **UI Interaction Tests** - User interactions, state management, navigation
- **Performance Tests** - Load times, resource optimization, responsiveness

## Prerequisites

- Node.js (v18 or higher)
- Python 3.8+ (for backend)
- Microsoft Edge browser (used as fallback for Chromium)
- TaskLoom application (backend and frontend)

## Installation

```bash
cd tests/browser
npm install
```

## Configuration

The tests are configured to:
- Run against `http://127.0.0.1:8003`
- Automatically start the backend server before tests
- Use Microsoft Edge as the browser (circumventing Playwright download restrictions)
- Generate HTML reports for test results

## Running Tests

### Run all tests
```bash
npm test
```

### Run specific test suites
```bash
npm run test:app           # Application functionality tests
npm run test:api           # API and backend tests
npm run test:interaction   # UI interaction tests
npm run test:performance   # Performance tests
```

### Interactive mode
```bash
npm run test:ui            # Open Playwright UI mode
```

### Debug mode
```bash
npm run test:debug         # Run in debug mode with inspector
```

### View test report
```bash
npm run test:report        # Open HTML test report
```

### Run with visible browser
```bash
npm run test:headed        # See the browser during tests
```

## Test Structure

```
taskloomtest/
├── tests/
│   ├── app.spec.js           # Core application tests
│   ├── api.spec.js           # API endpoint tests
│   ├── ui-interaction.spec.js # User interaction tests
│   └── performance.spec.js    # Performance benchmarks
├── playwright.config.js       # Playwright configuration
├── package.json              # Dependencies and scripts
└── README.md                 # This file
```

## Test Coverage

### Application Tests (app.spec.js)
- Homepage loading and rendering
- Main navigation and interface
- Responsive design across viewports
- Console error detection
- RTL/Persian language support
- Font loading
- Navigation without crashes
- Accessibility structure
- Theme loading
- State persistence on reload

### API Tests (api.spec.js)
- Backend connectivity
- Health check endpoints
- JSON response validation
- CORS handling
- HTTP status codes
- Request/response handling
- Static asset loading
- Response time benchmarks

### UI Interaction Tests (ui-interaction.spec.js)
- Button clicking
- Keyboard navigation
- Text input handling
- UI consistency on interactions
- Window resize handling
- Scrolling behavior
- Rapid click handling
- State management during navigation
- Focus and blur events
- Icon rendering (SVG elements)

### Performance Tests (performance.spec.js)
- Page load time measurement
- First Contentful Paint (FCP)
- Multiple rapid navigations
- Memory leak detection
- Static asset efficiency
- User interaction response time
- Network throttling scenarios
- Main thread blocking analysis
- Asset caching verification
- Concurrent operations handling

## CI/CD Integration

The test suite is designed to work in CI environments:

```yaml
# Example GitHub Actions workflow
- name: Run Playwright tests
  run: |
    cd tests/browser
    npm test
```

## Troubleshooting

### Browser download issues
If you encounter browser download restrictions, the config uses Microsoft Edge as a fallback.

### Backend not starting
Ensure the backend dependencies are installed:
```bash
pip install -r requirements.txt
```

### Port conflicts
If port 8003 is in use, modify `playwright.config.js` to use a different port.

### Test failures
Run with debug mode to investigate:
```bash
npm run test:debug
```

## Writing New Tests

Add new test files in the `tests/` directory:

```javascript
import { test, expect } from '@playwright/test';

test.describe('My Test Suite', () => {
  test('should do something', async ({ page }) => {
    await page.goto('/');
    // Your test logic here
  });
});
```

## Best Practices

1. **Wait for elements** - Always use `waitForSelector` before interacting
2. **Use data-testid** - Add test IDs to critical elements in the application
3. **Handle async operations** - Use proper waits for network requests
4. **Clean up** - Use beforeEach/afterEach for setup and teardown
5. **Meaningful assertions** - Test behavior, not implementation

## Reports

After running tests, view the HTML report:
```bash
npm run test:report
```

The report includes:
- Test pass/fail status
- Screenshots of failures
- Traces for debugging
- Performance metrics
- Error messages and stack traces

## Contributing

When adding new features to TaskLoom:
1. Write tests first (TDD approach)
2. Ensure all existing tests pass
3. Add new test cases for new functionality
4. Update this README if needed

## License

ISC
