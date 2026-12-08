import axe from 'axe-core';
import { test, expect } from './fixtures';

async function runNormalAxe(page: import('@playwright/test').Page, label: string) {
  const results = await page.evaluate(async () =>
    (window as unknown as { axe: { run: (opts?: unknown) => Promise<{ violations: Array<{ id: string; nodes: unknown[] }> }> } }).axe.run(),
  );
  const contrastViolations = results.violations.filter(v => v.id === 'color-contrast');
  expect(contrastViolations, `WCAG AA color-contrast violations on ${label}`).toEqual([]);
  expect(results.violations, `Axe violations on ${label}`).toEqual([]);
}

test('C1 normal-mode WCAG AA color contrast passes across landing, start, workspace, BLOCKED, READY FOR REVIEW, tabs, inbox, and public pages', async ({ page }) => {
  test.setTimeout(120000);
  await page.route('**/__qa-axe.js', route => route.fulfill({ contentType: 'application/javascript', body: axe.source }));

  for (const path of ['/', '/start', '/about', '/privacy', '/terms', '/help']) {
    await page.goto(path);
    if (path === '/') await page.keyboard.press('Escape');
    await page.addScriptTag({ url: '/__qa-axe.js' });
    await runNormalAxe(page, path);
  }

  // Empty workspace + Evidence Inbox
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.addScriptTag({ url: '/__qa-axe.js' });
  await page.locator('#request-file').setInputFiles({
    name: 'inbox-sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Sample inbox text.'),
  });
  await runNormalAxe(page, 'empty workspace + inbox');

  // Analyzed BLOCKED state + all 5 tabs
  await page.locator('.cm-content').fill('Build a music player website. 5 pages. 8 pages.');
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  for (const tab of ['#tab-review', '#tab-brief', '#tab-questions', '#tab-ledger', '#tab-changes']) {
    await page.locator(tab).click();
    await runNormalAxe(page, `BLOCKED ${tab}`);
  }

  // READY FOR REVIEW state
  await page.locator('.cm-content').fill("website\n5 pages\nfeatures: shop + blog\nI'll send text\nNeed by 20 Dec\ndone when qaccepted\n25000 rupees");
  await page.locator('#declared-owner').check();
  await page.locator('#analyze').click();
  await expect(page.locator('.gate strong')).toHaveText('READY FOR REVIEW');
  await runNormalAxe(page, 'READY FOR REVIEW');
});
