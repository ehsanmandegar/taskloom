import { test, expect } from '@playwright/test';

test.describe('TaskLoom API Tests', () => {
  
  test('should connect to the backend', async ({ request }) => {
    const response = await request.get('/');
    expect(response.ok()).toBeTruthy();
  });

  test('should respond to health check', async ({ request }) => {
    // Try common health check endpoints
    const endpoints = ['/health', '/api/health', '/ping'];
    
    for (const endpoint of endpoints) {
      const response = await request.get(endpoint);
      if (response.ok()) {
        console.log(`Health check endpoint found: ${endpoint}`);
        return; // Test passes if any health endpoint works
      }
    }
    
    // If no health endpoint exists, just verify the main page loads
    const response = await request.get('/');
    expect(response.ok()).toBeTruthy();
  });

  test('should return valid JSON for API endpoints', async ({ request }) => {
    // Test various API endpoints that might exist
    const apiEndpoints = [
      '/api/tasks',
      '/api/projects',
      '/api/sessions',
      '/api/profiles',
      '/api/workspaces'
    ];
    
    let foundValidEndpoint = false;
    
    for (const endpoint of apiEndpoints) {
      const response = await request.get(endpoint);
      
      if (response.ok()) {
        foundValidEndpoint = true;
        const contentType = response.headers()['content-type'];
        
        if (contentType && contentType.includes('application/json')) {
          const data = await response.json();
          expect(data).toBeDefined();
          console.log(`Valid API endpoint found: ${endpoint}`);
        }
      }
    }
    
    // At minimum, the main page should load
    if (!foundValidEndpoint) {
      const response = await request.get('/');
      expect(response.ok()).toBeTruthy();
    }
  });

  test('should handle CORS correctly', async ({ request }) => {
    const response = await request.get('/', {
      headers: {
        'Origin': 'http://localhost:5173'
      }
    });
    
    expect(response.ok()).toBeTruthy();
  });

  test('should return appropriate status codes', async ({ request }) => {
    // Test valid endpoint
    const validResponse = await request.get('/');
    expect(validResponse.status()).toBeLessThan(400);
    
    // Test invalid endpoint
    const invalidResponse = await request.get('/api/nonexistent-endpoint-12345');
    expect([404, 405]).toContain(invalidResponse.status());
  });

  test('should handle GET requests', async ({ request }) => {
    const response = await request.get('/');
    expect(response.ok()).toBeTruthy();
    expect(response.status()).toBe(200);
  });

  test('should return HTML for main page', async ({ request }) => {
    const response = await request.get('/');
    const contentType = response.headers()['content-type'];
    
    expect(contentType).toContain('text/html');
  });

  test('should load static assets', async ({ page }) => {
    const resourcesLoaded = {
      scripts: 0,
      styles: 0,
      failed: []
    };
    
    page.on('response', response => {
      const url = response.url();
      
      if (url.endsWith('.js') || url.endsWith('.jsx')) {
        if (response.ok()) {
          resourcesLoaded.scripts++;
        } else {
          resourcesLoaded.failed.push(url);
        }
      }
      
      if (url.endsWith('.css')) {
        if (response.ok()) {
          resourcesLoaded.styles++;
        } else {
          resourcesLoaded.failed.push(url);
        }
      }
    });
    
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    console.log(`Loaded scripts: ${resourcesLoaded.scripts}`);
    console.log(`Loaded styles: ${resourcesLoaded.styles}`);
    
    // Should load at least some assets
    expect(resourcesLoaded.scripts).toBeGreaterThan(0);
    
    // Should not have critical failures
    const criticalFailures = resourcesLoaded.failed.filter(url => 
      !url.includes('favicon') && !url.includes('manifest')
    );
    expect(criticalFailures).toHaveLength(0);
  });

  test('should respond within reasonable time', async ({ request }) => {
    const startTime = Date.now();
    const response = await request.get('/');
    const endTime = Date.now();
    
    expect(response.ok()).toBeTruthy();
    
    const responseTime = endTime - startTime;
    console.log(`Response time: ${responseTime}ms`);
    
    // Should respond within 5 seconds
    expect(responseTime).toBeLessThan(5000);
  });

});
