import { expect, test } from './fixtures';

test('D1 Delivery Verifier & Mirror View: zip upload, entry-point ambiguity, Pin/Map modes, Ledger upgrade, and URL guard', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  // Analyse a request with an online booking system feature
  await page.locator('.cm-content').fill('Build a website. Features: online booking system, contact form.');
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();

  // Delivery Verifier is active in #fd-tab-compare
  await expect(page.locator('#fd-tab-compare')).toContainText('Delivery Verifier');
  await expect(page.locator('#dv-readiness-strip')).toContainText('Delivery: 0 of');

  // Map mode and Sync scroll are visibly disabled when panes are not both Anchored (INV-16, INV-17)
  await expect(page.locator('#mv-mode-map')).toBeDisabled();
  await expect(page.locator('#mv-sync-scroll')).toBeDisabled();

  // Load nested-dist.zip into Reference pane -> becomes Anchored
  await page.locator('#mv-reference-file').setInputFiles('fixtures/delivery-verifier/nested-dist.zip');
  await expect(page.locator('#mv-reference-tier')).toHaveText('Anchored');

  // Load multiple-index.zip into Delivery pane -> asks user to choose entry point (INV-4)
  await page.locator('#mv-delivery-file').setInputFiles('fixtures/delivery-verifier/multiple-index.zip');
  await expect(page.locator('#mv-delivery-entry-chooser')).toBeVisible();
  await page.locator('#mv-delivery-entry-chooser button', { hasText: 'build/index.html' }).click();
  await expect(page.locator('#mv-delivery-tier')).toHaveText('Anchored');

  // Both panes Anchored -> Map mode and Sync scroll unlock
  await expect(page.locator('#mv-mode-map')).toBeEnabled();
  await expect(page.locator('#mv-sync-scroll')).toBeEnabled();
  await expect(page.locator('#mv-sync-scroll')).toBeChecked();

  // Load booking-renamed.zip into Delivery -> booking item is Partial, needs human check (INV-5)
  await page.locator('#mv-delivery-file').setInputFiles('fixtures/delivery-verifier/booking-renamed.zip');
  await expect(page.locator('#mv-delivery-status')).toContainText('Anchored');
  await page.locator('#dv-view-checklist').click();
  await expect(page.locator('#dv-checklist-panel')).toContainText('Partial');

  // Switch back to Mirror View, use Pin mode (INV-19, INV-20, INV-22)
  await page.locator('#dv-view-mirror').click();
  await page.locator('#mv-mode-pin').click();
  await expect(page.locator('#mv-delivery-overlay')).toBeVisible();
  await page.locator('#mv-delivery-overlay').click({ position: { x: 40, y: 20 } });
  await expect(page.locator('#mv-pin-composer')).toBeVisible();
  const verbatimText = 'Keep “Bistro”\nRename /reserve → /book (₹25,000)';
  await page.locator('#mv-pin-text').fill(verbatimText);
  await page.locator('#mv-pin-save').click();
  await expect(page.locator('#mv-cr-count')).toHaveText('1');
  await page.locator('#mv-cr-export-md').click();
  await expect(page.locator('#mv-cr-export-preview')).toContainText(verbatimText);

  // Switch to Live URL mode on Reference -> amber consent banner + SSRF guard (INV-6, INV-15)
  await page.locator('#mv-reference-mode').selectOption('url');
  await expect(page.locator('#mv-reference-url-box')).toBeVisible();
  await expect(page.locator('#mv-reference-tier')).toHaveText('Approximate');
  await expect(page.locator('#mv-mode-map')).toBeDisabled();
  await expect(page.locator('#mv-sync-scroll')).toBeDisabled();

  await page.locator('#mv-reference-url-ack').check();
  await page.locator('#mv-reference-url').fill('http://169.254.169.254/latest/meta-data');
  await page.locator('#mv-reference-url-load').click();
  await expect(page.locator('#mv-reference-status')).toContainText('blocked');
});

test('D2 Scanline Reveal shows real extraction readout on file import', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('#request-file').setInputFiles({
    name: 'sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Build a website with 5 pages.\nBudget is 25k.'),
  });
  await expect(page.locator('#scanline-host .scanline-reveal')).toBeVisible();
  await expect(page.locator('#scanline-host .scanline-readout')).toContainText('100%');
});

test('D3 Real-user click-through: Compare, Ask for changes (Comment mode), and Link mode by visible text', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  // Click Compare by visible text
  await page.getByRole('button', { name: 'Compare' }).click();

  // Load both panes
  await page.locator('#mv-reference-file').setInputFiles('fixtures/delivery-verifier/nested-dist.zip');
  await expect(page.locator('#mv-reference-tier')).toHaveText('Anchored');
  await page.locator('#mv-delivery-file').setInputFiles('fixtures/delivery-verifier/booking-renamed.zip');
  await expect(page.locator('#mv-delivery-tier')).toHaveText('Anchored');

  // Click "Ask for changes" (Comment mode) by visible text
  await page.getByRole('button', { name: 'Ask for changes' }).click();
  await page.locator('#mv-delivery-overlay').click({ position: { x: 40, y: 20 } });
  await expect(page.locator('#mv-pin-composer')).toBeVisible();
  await page.locator('#mv-pin-text').fill('Fix heading');
  await page.locator('#mv-pin-save').click();
  await expect(page.locator('#mv-cr-count')).toHaveText('1');

  // Click "Link" (Link mode) by visible text, pick Reference then Delivery
  await page.getByRole('button', { name: 'Link' }).click();
  await page.locator('#mv-reference-overlay').click({ position: { x: 40, y: 20 } });
  await page.locator('#mv-delivery-overlay').click({ position: { x: 40, y: 20 } });
  await expect(page.locator('#mv-ledger-count')).toHaveText('1');
  await expect(page.locator('#mv-mapping-ledger')).not.toContainText('No linked items yet');
});

test('D4 Sync scroll synchronizes Reference and Delivery iframes when both panes are Anchored', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  const tallHtml = (label: string) =>
    `<!doctype html><html><body style="margin:0"><div style="height:2000px;padding:16px">${label}</div></body></html>`;

  await page.locator('#mv-reference-mode').selectOption('html');
  await page.locator('#mv-reference-file').setInputFiles({
    name: 'ref.html',
    mimeType: 'text/html',
    buffer: Buffer.from(tallHtml('Reference')),
  });
  await expect(page.locator('#mv-reference-tier')).toHaveText('Anchored');

  await page.locator('#mv-delivery-mode').selectOption('html');
  await page.locator('#mv-delivery-file').setInputFiles({
    name: 'del.html',
    mimeType: 'text/html',
    buffer: Buffer.from(tallHtml('Delivery')),
  });
  await expect(page.locator('#mv-delivery-tier')).toHaveText('Anchored');
  await expect(page.locator('#mv-sync-scroll')).toBeChecked();

  await page.evaluate(() => {
    const refFrame = document.getElementById('mv-reference-frame') as HTMLIFrameElement;
    refFrame.contentWindow?.scrollTo(0, 400);
  });

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const delFrame = document.getElementById('mv-delivery-frame') as HTMLIFrameElement;
        return delFrame.contentWindow?.scrollY ?? 0;
      }),
    )
    .toBeGreaterThan(0);
});
