import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

test('separate request and reviewed attachment conflict, retain the choice, and export its source', async ({ page }) => {
  const request = 'Build a website. 5 pages.';
  await page.goto('/workspace');
  await page.locator('.cm-content').fill(request);
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#request-file').setInputFiles({
    name: 'client-attachment.txt', mimeType: 'text/plain', buffer: Buffer.from('8 pages.'),
  });
  const attach = page.getByRole('button', { name: 'Add reviewed attachment' });
  await expect(attach).toBeDisabled();
  await page.locator('#inbox-1-reviewed').check();
  await attach.click();
  await expect(page.locator('.cm-content')).toHaveText(request);
  await page.locator('#analyze').click();
  await page.locator('#tab-ledger').click();

  const claims = page.locator('#panel-ledger .claim-card');
  await expect(claims).toHaveCount(2);
  const fromFile = claims.filter({ hasText: 'client-attachment.txt' });
  await expect(fromFile).toContainText('8 pages');
  await expect(fromFile.getByRole('radio')).not.toBeChecked();
  await fromFile.getByRole('radio').check();
  await page.getByRole('button', { name: 'Record reviewed choice' }).click();
  await expect(page.locator('#ledger-status')).toContainText('0 unresolved');
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#tab-brief').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download-json').click()]);
  const json = JSON.parse(await readFile((await download.path())!, 'utf8'));
  const selected = json.decisionHistory[0];
  const attachment = json.sources.find((source: { filename?: string }) => source.filename === 'client-attachment.txt');
  expect(selected.sourceId).toBe(attachment.id);
  expect(attachment.text.slice(selected.quote.start, selected.quote.end)).toBe('8 pages');
  expect(json.brief.fields.find((field: { slot: string }) => field.slot === 'pages').value).toBe('8 pages');

  await page.locator('#client-reply').fill('Need by 20 Dec.');
  await page.locator('#reply-client').check();
  await page.locator('#apply-reply').click();
  await expect(page.locator('#patch-summary')).toContainText('Need by 20 Dec');
  await expect(page.locator('#patch-summary')).toContainText('2 → 3 of 7 settled');
  await expect(page.locator('#brief-field-pages')).toHaveValue('8 pages');
});

test('editing then reloading blocks the outdated brief until reanalysis', async ({ page }) => {
  await page.goto('/workspace');
  await page.locator('.cm-content').fill('Build a website. 5 pages.');
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('.cm-content').fill('Build a website. 8 pages.');
  await expect(page.locator('#stale-note')).toBeVisible();
  await page.reload();
  await expect(page.locator('#results')).toBeHidden();
  await expect(page.locator('.cm-content')).not.toContainText('8 pages');
  await page.locator('.cm-content').fill('Build a website. 8 pages.');
  await page.locator('#analyze').click();
  await page.locator('#tab-brief').click();
  await expect(page.locator('#brief-field-pages')).toHaveValue('8 pages');
});
