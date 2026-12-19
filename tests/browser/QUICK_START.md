# Quick Start Guide - TaskLoom Tests

## Setup (One-time)

```bash
cd tests/browser
npm install
```

## Running Tests

### Run All Tests
```bash
npm test
```

### Run Specific Test Suite
```bash
npm run test:app           # Application tests only
npm run test:api           # API tests only
npm run test:interaction   # UI interaction tests
npm run test:performance   # Performance tests
```

### Interactive Testing
```bash
npm run test:ui      # Open Playwright UI (best for debugging)
npm run test:headed  # See browser during tests
npm run test:debug   # Debug mode with inspector
```

### View Results
```bash
npm run test:report  # Open HTML test report in browser
```

## Common Issues

### Backend Not Starting
```bash
# In main project directory
pip install -r requirements.txt
python main.py --no-browser
```

### Tests Timing Out
- Some tests may timeout due to slow initial load (this is expected)
- Run with increased timeout or in debug mode
- Performance tests are most likely to timeout

### Port Already in Use
- Stop any existing TaskLoom instances running on port 8003
- Or modify `playwright.config.js` to use a different port

## Understanding Results

- ✅ **Green** = Test passed
- ❌ **Red** = Test failed
- ⏱️ **Yellow** = Test timed out

## Test Categories

1. **Application Tests** - Core app functionality
2. **API Tests** - Backend and API endpoints
3. **UI Interaction** - User interactions
4. **Performance** - Speed and optimization

## Tips

- Run `test:ui` first time to see what's happening
- Use `test:headed` to watch the browser
- Check `test-results/` folder for screenshots of failures
- Review `playwright-report/` for detailed HTML report

## Need Help?

See `README.md` for comprehensive documentation
See `TEST_RESULTS_SUMMARY.md` for initial test results
