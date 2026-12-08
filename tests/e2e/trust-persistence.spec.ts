import { test, expect } from './fixtures';

test('P1 session persistence survives reload without saving raw binary bytes, and Clear saved data wipes everything', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  // Upload a file to inbox, verify it stays pending_review and binary bytes are never persisted
  await page.locator('#request-file').setInputFiles({
    name: 'brief-attachment.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Attachment wording for review.'),
  });
  await expect(page.locator('#inbox-1-status')).toContainText('Pending review');

  // Enter request, analyze, and make a manual edit
  await page.locator('.cm-content').fill('Build a music player website with 5 pages.');
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#tab-brief').click();
  await page.locator('#brief-field-budget').fill('Manual budget note');
  await expect(page.locator('#field-status-budget')).toContainText('Filled by you');

  // Verify raw binary file bytes are not persisted in localStorage
  const rawStored = await page.evaluate(() => localStorage.getItem('briefready:session:v1'));
  expect(rawStored).toBeTruthy();
  expect(rawStored).toContain('Build a music player website with 5 pages.');
  expect(rawStored).not.toContain('Attachment wording for review.');

  // Reload and confirm documented persisted fields survive
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await expect(page.locator('.cm-content')).toContainText('Build a music player website with 5 pages.');

  // Clear saved data removes all app keys and clears restored request
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#clear-saved-data').click();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('briefready:')));
  expect(keys).toEqual([]);
  await expect(page.locator('#char-count')).toHaveText('0 / 50,000');
  await expect(page.locator('.cm-content')).not.toContainText('Build a music player');
});
