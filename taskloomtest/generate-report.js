#!/usr/bin/env node

/**
 * Generate a summary report from Playwright test results
 * Run after tests complete: node generate-report.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const testResultsDir = path.join(__dirname, 'test-results');
const reportFile = path.join(__dirname, 'TEST_SUMMARY.txt');

function generateReport() {
  console.log('📊 Generating test summary report...\n');
  
  if (!fs.existsSync(testResultsDir)) {
    console.log('❌ No test results found. Run tests first with: npm test');
    return;
  }

  const results = {
    total: 0,
    passed: 0,
    failed: 0,
    timedOut: 0,
  };

  const failedTests = [];
  const passedTests = [];

  // Read test result directories
  const dirs = fs.readdirSync(testResultsDir);
  
  dirs.forEach(dir => {
    const dirPath = path.join(testResultsDir, dir);
    if (fs.statSync(dirPath).isDirectory()) {
      results.total++;
      
      // Check for error files or failure indicators
      const files = fs.readdirSync(dirPath);
      const hasError = files.some(f => 
        f.includes('error') || 
        f.includes('failed') || 
        f.includes('timeout')
      );
      
      if (hasError) {
        results.failed++;
        failedTests.push(dir);
        
        if (dir.includes('timeout') || files.some(f => f.includes('timeout'))) {
          results.timedOut++;
        }
      } else {
        results.passed++;
        passedTests.push(dir);
      }
    }
  });

  // Generate report content
  const report = `
╔═══════════════════════════════════════════════════════════╗
║           TASKLOOM PLAYWRIGHT TEST SUMMARY                ║
╚═══════════════════════════════════════════════════════════╝

Generated: ${new Date().toLocaleString()}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 TEST STATISTICS

   Total Tests:    ${results.total}
   ✅ Passed:      ${results.passed} (${((results.passed / results.total) * 100).toFixed(1)}%)
   ❌ Failed:      ${results.failed} (${((results.failed / results.total) * 100).toFixed(1)}%)
   ⏱️  Timed Out:   ${results.timedOut}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${results.passed > 0 ? `
✅ PASSED TESTS (${results.passed})

${passedTests.map(t => `   • ${t.replace(/-chromium$/, '').replace(/[a-z0-9]{5,}/g, ' ').trim()}`).join('\n')}
` : ''}

${results.failed > 0 ? `
❌ FAILED TESTS (${results.failed})

${failedTests.map(t => `   • ${t.replace(/-chromium$/, '').replace(/[a-z0-9]{5,}/g, ' ').trim()}`).join('\n')}
` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📝 RECOMMENDATIONS

${results.failed > results.passed ? `
⚠️  High failure rate detected. Common causes:
   • Slow page load times
   • Network connectivity issues
   • WebSocket/long-polling connections
   • Application errors

🔧 Try these fixes:
   1. Run with headed mode: npm run test:headed
   2. Check backend logs for errors
   3. Increase timeout in playwright.config.js
   4. Run tests individually to isolate issues
` : `
✅ Good test coverage! Most tests passing.

${results.failed > 0 ? `
   Some tests need attention. Review failed tests above.
   Run: npm run test:report (for detailed HTML report)
` : `
   All tests passing! 🎉
`}
`}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📚 NEXT STEPS

   • View detailed report:  npm run test:report
   • Run specific tests:    npm run test:app
   • Debug failures:        npm run test:debug
   • Interactive mode:      npm run test:ui

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;

  // Write report to file
  fs.writeFileSync(reportFile, report);
  
  // Print to console
  console.log(report);
  
  console.log(`\n📄 Report saved to: ${reportFile}\n`);
}

generateReport();
