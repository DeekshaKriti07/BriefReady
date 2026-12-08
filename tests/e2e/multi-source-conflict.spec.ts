import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

test('M1 multi-source import -> review -> accept -> conflict -> explicit decision -> JSON export', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  // Import attachment; starts pending_review and cannot be used until checked
  await page.locator('#request-file').setInputFiles({
    name: 'client-attachment.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Build a website. 5 pages. 8 pages.'),
  });
  await expect(page.locator('#inbox-1-status')).toContainText('Pending review');
  await expect(page.locator('#inbox-1-use')).toBeDisabled();

  // Review, accept, load, and analyze
  await page.locator('#inbox-1-reviewed').check();
  await expect(page.locator('#inbox-1-use')).toBeEnabled();
  await page.locator('#inbox-1-use').click();
  await page.locator('#analyze').click();

  // Conflict ledger starts with nothing preselected
  await page.locator('#tab-ledger').click();
  const radios = page.locator('input[name="decision-conflict:pages"]');
  await expect(radios.nth(0)).not.toBeChecked();
  await expect(radios.nth(1)).not.toBeChecked();

  // Explicit decision with rationale
  await page.locator('[id^="rationale-conflict:pages"]').fill('Confirmed 5 pages from accepted attachment.');
  await radios.nth(0).check();
  await page.locator('[id^="record-decision-conflict:pages"]').click();
  await expect(page.locator('#ledger-status')).toContainText('0 unresolved');

  // Export verified JSON and inspect decisionHistory + conflict evidence
  await page.locator('#tab-brief').click();
  const [jsonDl] = await Promise.all([page.waitForEvent('download'), page.locator('#download-json').click()]);
  const json = JSON.parse(await readFile((await jsonDl.path())!, 'utf8'));
  expect(json.schemaVersion).toBe('1.2.0');
  expect(json.conflicts[0].evidence).toHaveLength(2);
  expect(json.decisionHistory).toHaveLength(1);
  expect(json.decisionHistory[0].rationale).toBe('Confirmed 5 pages from accepted attachment.');
});
