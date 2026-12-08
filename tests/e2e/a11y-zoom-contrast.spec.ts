import axe from 'axe-core';
import { test, expect } from './fixtures';

test('A1 forced-colors, reduced-motion, and 200% zoom pass without overflow or axe violations', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 640, height: 480 }); // 1280px at 200% zoom equivalent
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('#load-demo').click();
  await expect(page.locator('#results')).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);

  await page.route('**/__qa-axe.js', route => route.fulfill({ contentType: 'application/javascript', body: axe.source }));
  await page.addScriptTag({ url: '/__qa-axe.js' });
  const results = await page.evaluate(async () => (window as unknown as { axe: { run: (opts?: unknown) => Promise<{ violations: Array<{ id: string }> }> } }).axe.run({ rules: { 'color-contrast': { enabled: false } } }));
  expect(results.violations).toEqual([]);
});

test('A2 390px mobile touch emulator supports full core workflow', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('#load-demo').tap();
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#tab-questions').tap();
  await expect(page.locator('#panel-questions')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await context.close();
});
