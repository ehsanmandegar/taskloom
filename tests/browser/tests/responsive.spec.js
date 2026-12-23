import { test, expect } from '@playwright/test';

const sizes = [[320, 568], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]];

async function expectPageFits(page) {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  })).toBeLessThanOrEqual(1);
  for (const control of await page.locator('.app-topbar > button, .app-topbar-actions button:visible').all()) {
    await expect(control).toBeInViewport({ ratio: 0.99 });
  }
}

async function setup(page, language) {
  const session = {
    token: 'test-session',
    user: { id: 'tester', username: 'test-user-with-a-long-display-name' },
    memberships: [{ team_id: 'test', membership_role: 'team_admin', is_active: true }],
  };
  await page.addInitScript(({ language, session }) => {
    localStorage.setItem('taskloom.language', language);
    localStorage.setItem('taskloom.session.v1', JSON.stringify(session));
    localStorage.setItem('taskloom-admin-menu-collapsed', 'false');
  }, { language, session });
  await page.routeWebSocket('**/api/live', () => {});
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const fixtures = {
      '/api/auth/me': session,
      '/api/team': [{ id: 'test', name: 'Test team', slug: 'x'.repeat(65) }],
      '/api/defaults': {},
      '/api/sdlc/projects': [{ id: 'project', name: 'p'.repeat(80), enabled: true }],
    };
    return route.fulfill({ json: fixtures[path] ?? [] });
  });
  await page.goto('/');
  await expect(page.locator('.team-admin-page')).toBeVisible();
}

for (const language of ['fa', 'en']) {
  test(`navigation and workspaces fit in ${language}`, async ({ page }) => {
    test.setTimeout(120000);
    await setup(page, language);
    const trigger = page.locator('.app-topbar > .admin-menu-toggle');
    const drawer = page.locator('.mobile-menu');
    const items = page.locator('.admin-menu-item');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(items.first()).toBeVisible();
    const count = await items.count();
    expect(count).toBeGreaterThan(4);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const mobile = width <= 960;
      await expect(trigger).toBeVisible({ visible: mobile });
      if (mobile) {
        await trigger.click();
        await expect(drawer).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(drawer).toBeHidden();
        await expect(trigger).toBeFocused();
      }
      for (let i = 0; i < count; i++) {
        if (mobile) await trigger.click();
        const item = items.nth(i);
        await item.click();
        await expect(drawer).toBeHidden();
        await expect(page.locator('.app-breadcrumb-page')).toBeVisible();
        await expectPageFits(page);
        if (await page.locator('.tasks-shell').isVisible()) {
          await page.locator('.sidebar-activity button').first().click();
          await expect(page.locator('.sidebar-explorer')).toBeVisible();
          await expectPageFits(page);
          await page.locator('.sidebar-activity button').last().click();
          await page.locator('.todo-open').click();
          await expect(page.locator('.todo-modal')).toBeInViewport({ ratio: 0.98 });
          await page.keyboard.press('Escape');
        }
      }
    }
  });
}

for (const language of ['fa', 'en']) {
  test(`sign-in stays centered and scrolls inside the card in ${language}`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem('taskloom.language', lang), language);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    const login = page.locator('.login-gate-page > form');
    await expect(login).toBeVisible();
    await expect(login.locator('input').first()).not.toBeFocused();
    const submit = login.locator('.sdlc-btn-primary');
    for (const [width, height] of [...sizes, [360, 280]]) {
      await page.setViewportSize({ width, height });
      await expectPageFits(page);
      for (const role of await login.locator('.team-admin-login-role').all()) {
        await role.click();
        const bounds = await login.evaluate(form => {
          const rect = form.getBoundingClientRect();
          return {
            x: Math.abs(rect.left + rect.right - innerWidth),
            y: Math.abs(rect.top + rect.bottom - innerHeight),
            overflow: form.scrollWidth - form.clientWidth,
            margin: Math.min(rect.left, rect.top, innerWidth - rect.right, innerHeight - rect.bottom),
          };
        });
        expect(bounds.x).toBeLessThanOrEqual(2);
        expect(bounds.y).toBeLessThanOrEqual(2);
        expect(bounds.margin).toBeGreaterThanOrEqual(8);
        expect(bounds.overflow).toBeLessThanOrEqual(1);
      }
      await submit.scrollIntoViewIfNeeded();
      await expect(submit).toBeInViewport({ ratio: 0.99 });
    }
  });
}
