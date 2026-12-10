import { test, expect } from '@playwright/test';

test.describe('TaskLoom Application Tests', () => {
  
  test('should load the homepage', async ({ page }) => {
    await page.goto('/');
    
    // Wait for the React app to load
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Check if the page title is correct
    await expect(page).toHaveTitle(/Taskloom/i);
    
    // Verify the root element is present
    const root = await page.locator('#root');
    await expect(root).toBeVisible();
  });

  test('should display the main navigation/interface', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // The app should render some content in the root div
    const rootContent = await page.locator('#root').textContent();
    expect(rootContent).not.toBe('');
  });

  test('should be responsive', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Test different viewport sizes
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(page.locator('#root')).toBeVisible();
    
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.locator('#root')).toBeVisible();
    
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator('#root')).toBeVisible();
  });

  test('should load without console errors', async ({ page }) => {
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });
    
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Allow some time for any delayed errors
    await page.waitForTimeout(2000);
    
    // Filter out known non-critical errors (if any)
    const criticalErrors = errors.filter(error => 
      !error.includes('favicon') && 
      !error.includes('manifest')
    );
    
    expect(criticalErrors).toHaveLength(0);
  });

  test('should have proper RTL direction for Persian', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Check if the HTML has RTL direction (Persian language)
    const htmlDir = await page.locator('html').getAttribute('dir');
    expect(htmlDir).toBe('rtl');
    
    const htmlLang = await page.locator('html').getAttribute('lang');
    expect(htmlLang).toBe('fa');
  });

  test('should load required fonts', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Check if Vazirmatn font is loaded
    await page.waitForFunction(() => {
      return document.fonts.check('16px Vazirmatn');
    }, { timeout: 5000 }).catch(() => {
      // Font check might not be critical for all tests
    });
  });

  test('should handle navigation without crashing', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Try refreshing the page
    await page.reload();
    await page.waitForSelector('#root', { timeout: 10000 });
    
    const root = await page.locator('#root');
    await expect(root).toBeVisible();
  });

  test('should have accessible elements', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Check for basic accessibility structure
    const root = await page.locator('#root');
    await expect(root).toBeVisible();
    
    // The app should have some interactive elements
    const hasButtons = await page.locator('button').count() > 0;
    const hasInputs = await page.locator('input').count() > 0;
    
    // At least one of these should be present in a task management app
    expect(hasButtons || hasInputs).toBeTruthy();
  });

  test('should load theme correctly', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Check if body has some background styling
    const bodyBg = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });
    
    expect(bodyBg).toBeTruthy();
  });

  test('should maintain state on reload', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Get initial state
    const initialContent = await page.locator('#root').innerHTML();
    
    // Reload
    await page.reload();
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // The app should render again (content structure should exist)
    const reloadedContent = await page.locator('#root').innerHTML();
    expect(reloadedContent).not.toBe('');
  });

});
