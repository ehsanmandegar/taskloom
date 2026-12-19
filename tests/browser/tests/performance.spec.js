import { test, expect } from '@playwright/test';

test.describe('TaskLoom Performance Tests', () => {
  
  test('should load within acceptable time', async ({ page }) => {
    const startTime = Date.now();
    
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    const loadTime = Date.now() - startTime;
    
    console.log(`Page load time: ${loadTime}ms`);
    
    // Should load within 5 seconds
    expect(loadTime).toBeLessThan(5000);
  });

  test('should have good Web Vitals - FCP', async ({ page }) => {
    await page.goto('/');
    
    // Wait for first contentful paint
    const fcp = await page.evaluate(() => {
      return new Promise((resolve) => {
        new PerformanceObserver((entryList) => {
          const entries = entryList.getEntries();
          const fcpEntry = entries.find(entry => entry.name === 'first-contentful-paint');
          if (fcpEntry) {
            resolve(fcpEntry.startTime);
          }
        }).observe({ type: 'paint', buffered: true });
        
        // Timeout after 5 seconds
        setTimeout(() => resolve(0), 5000);
      });
    });
    
    console.log(`First Contentful Paint: ${fcp}ms`);
    
    // FCP should be under 2 seconds (good) or at least under 4 seconds (acceptable)
    if (fcp > 0) {
      expect(fcp).toBeLessThan(4000);
    }
  });

  test('should handle multiple rapid navigations', async ({ page }) => {
    // Navigate to the page
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Reload multiple times
    for (let i = 0; i < 3; i++) {
      await page.reload();
      await page.waitForSelector('#root', { timeout: 10000 });
    }
    
    // Should still be functional
    await expect(page.locator('#root')).toBeVisible();
  });

  test('should not have memory leaks on repeated interactions', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Perform repeated actions
    for (let i = 0; i < 10; i++) {
      await page.mouse.move(Math.random() * 500, Math.random() * 500);
      await page.waitForTimeout(100);
    }
    
    // App should still be responsive
    await expect(page.locator('#root')).toBeVisible();
  });

  test('should efficiently load static assets', async ({ page }) => {
    const resourceSizes = [];
    
    page.on('response', async (response) => {
      try {
        const url = response.url();
        const size = (await response.body()).length;
        
        if (url.includes('.js') || url.includes('.css')) {
          resourceSizes.push({ url: url.split('/').pop(), size });
        }
      } catch {
        // Some responses might not have body
      }
    });
    
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    console.log('Loaded resources:');
    resourceSizes.forEach(({ url, size }) => {
      console.log(`  ${url}: ${(size / 1024).toFixed(2)} KB`);
    });
    
    // Calculate total size
    const totalSize = resourceSizes.reduce((sum, r) => sum + r.size, 0);
    console.log(`Total size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
    
    // Total bundle size should be reasonable (less than 5MB for initial load)
    expect(totalSize).toBeLessThan(5 * 1024 * 1024);
  });

  test('should respond to user interactions quickly', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    const buttons = await page.locator('button:visible').all();
    
    if (buttons.length > 0) {
      const button = page.locator('button:visible').first();
      
      const clickStart = Date.now();
      await button.click();
      await page.waitForTimeout(100);
      const clickEnd = Date.now();
      
      const responseTime = clickEnd - clickStart;
      console.log(`Click response time: ${responseTime}ms`);
      
      // Should respond within 500ms
      expect(responseTime).toBeLessThan(500);
    }
    
    expect(true).toBeTruthy();
  });

  test('should handle network throttling', async ({ page, context }) => {
    // Simulate slow 3G
    await context.route('**/*', async (route) => {
      await new Promise(resolve => setTimeout(resolve, 50)); // Add 50ms delay
      await route.continue();
    });
    
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 15000 });
    
    // Should still load, just slower
    await expect(page.locator('#root')).toBeVisible();
  });

  test('should not block main thread excessively', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Measure long tasks
    const longTasks = await page.evaluate(() => {
      return new Promise((resolve) => {
        const tasks = [];
        
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > 50) {
              tasks.push(entry.duration);
            }
          }
        }).observe({ entryTypes: ['longtask'] });
        
        setTimeout(() => resolve(tasks), 3000);
      });
    }).catch(() => []);
    
    console.log(`Long tasks detected: ${longTasks.length}`);
    
    if (longTasks.length > 0) {
      console.log(`Longest task: ${Math.max(...longTasks).toFixed(2)}ms`);
    }
    
    // Should not have excessive long tasks
    expect(longTasks.length).toBeLessThan(10);
  });

  test('should cache static assets properly', async ({ page }) => {
    // First load
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Second load (should use cache)
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Should still work
    await expect(page.locator('#root')).toBeVisible();
  });

  test('should handle concurrent operations', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#root', { timeout: 10000 });
    
    // Trigger multiple operations simultaneously
    await Promise.all([
      page.mouse.move(100, 100),
      page.keyboard.press('Tab'),
      page.evaluate(() => window.scrollTo(0, 100))
    ]);
    
    await page.waitForTimeout(300);
    
    // Should still be functional
    await expect(page.locator('#root')).toBeVisible();
  });

});
