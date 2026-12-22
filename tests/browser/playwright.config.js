import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false, // Run serially to avoid conflicts
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: 2, // Limit workers to reduce load
  reporter: [['html'], ['list']],
  timeout: 60 * 1000, // Increase timeout to 60 seconds
  
  use: {
    baseURL: 'http://127.0.0.1:8003',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15000, // 15 seconds for actions
    navigationTimeout: 30000, // 30 seconds for navigation
  },

  projects: [
    {
      name: 'chromium',
      use: { 
        ...devices['Desktop Chrome'],
        channel: 'msedge', // Use Microsoft Edge instead of downloading Chromium
      },
    },
  ],

  // Start TaskLoom using the bat file (like a real user!)
  webServer: {
    command: process.platform === 'win32' ? 'TASKLOOM.bat' : 'python main.py --no-browser',
    url: 'http://127.0.0.1:8003',
    reuseExistingServer: !process.env.CI,
    timeout: 180 * 1000, // بیشتر چون frontend رو هم build می‌کنه
    cwd: '../..',
  },
});
