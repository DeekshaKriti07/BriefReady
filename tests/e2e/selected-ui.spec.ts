import axe from 'axe-core';
import { test, expect } from './fixtures';

test('S1 workspace shows selected-design heading and omits old particle hero', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await expect(page.locator('#workspace-page-title')).toHaveText('A place for the actual words.');
  await expect(page.locator('#workspace-content .hero-stage')).toHaveCount(0);
  await expect(page.locator('.new-nav-host')).toBeVisible();
  await expect(page.locator('.workspace-breadcrumb')).toBeVisible();
});

test('S2 Feature Desk is present and keyboard accessible on workspace', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await expect(page.locator('#feature-desk')).toBeVisible();
  await expect(page.locator('.fd-workflow-nav')).toBeVisible();

  const compareTab = page.locator('#fd-tab-compare');
  await compareTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#fd-tab-voice')).toBeFocused();
  await expect(page.locator('#fd-panel-voice')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('#fd-tab-states')).toBeFocused();
  await expect(page.locator('#fd-panel-states')).toBeVisible();
});

test('S3 landing page, /start, and /workspace route cleanly with zero overflow and zero axe violations', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await expect(page.locator('#home-content')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#hero-title')).toBeVisible();

  await page.route('**/__qa-axe.js', route => route.fulfill({ contentType: 'application/javascript', body: axe.source }));
  await page.addScriptTag({ url: '/__qa-axe.js' });

  for (const routePath of ['/', '/start', '/workspace']) {
    await page.goto(routePath);
    if (routePath === '/') await page.keyboard.press('Escape');
    await page.addScriptTag({ url: '/__qa-axe.js' });
    for (const viewport of [
      { width: 360, height: 740 },
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow, `Overflow on ${routePath} at ${viewport.width}px`).toBe(false);
    }
    const results = await page.evaluate(async () => (window as unknown as { axe: { run: () => Promise<{ violations: Array<{ id: string }> }> } }).axe.run());
    expect(results.violations, `Axe violations on ${routePath}`).toEqual([]);
  }
});
