import axe from 'axe-core';
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

const CONFLICT_TEXT = 'Build a modern website. 5 pages. 8 pages.';

test('F1 complete end-to-end journey: demo, two-way sync, inbox review, conflict ledger, reply revisions, exports, and persistence', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  // 1. Load guided demo & verify explicit synthetic banner
  await page.locator('#load-demo').click();
  await expect(page.locator('#demo-banner')).toBeVisible();
  await expect(page.locator('#demo-banner')).toContainText('Synthetic demo — not client evidence.');
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#completeness-score')).toBeVisible();

  // 2. Two-way editor mark <-> finding card sync + multi-criteria filters
  const firstFinding = page.locator('#finding-list .diagnostic').filter({ has: page.locator('.position-button') }).first();
  await expect(firstFinding).toBeVisible();
  await firstFinding.locator('.position-button').first().click();
  await expect(page.locator('.cm-content')).toBeFocused();

  await page.locator('#review-filter-warning').click();
  await expect(page.locator('#filter-result-count')).toBeVisible();
  await page.locator('#review-filter-all').click();

  // 3. Evidence Inbox: import file -> starts pending_review -> Reject -> Re-review -> Accept
  await page.locator('#request-file').setInputFiles({
    name: 'client-spec.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(CONFLICT_TEXT),
  });
  await expect(page.locator('#inbox-1-status')).toContainText('Pending review');
  await expect(page.locator('#inbox-1-use')).toBeDisabled();
  await page.locator('#inbox-1-reject').click();
  await expect(page.locator('#inbox-1-status')).toContainText('Rejected');
  await page.locator('#inbox-1-rereview').click();
  await expect(page.locator('#inbox-1-status')).toContainText('Pending review');
  await page.locator('#inbox-1-reviewed').check();
  await expect(page.locator('#inbox-1-use')).toBeEnabled();
  await page.locator('#inbox-1-use').click();
  await expect(page.locator('.cm-content')).toHaveText(CONFLICT_TEXT);
  await page.locator('#analyze').click();

  // 4. Conflict Ledger: no preselection, rationale + choice, immutable history, change & clear
  await page.locator('#tab-ledger').click();
  const radios = page.locator('input[name="decision-conflict:pages"]');
  expect(await radios.count()).toBe(2);
  await expect(radios.nth(0)).not.toBeChecked();
  await expect(radios.nth(1)).not.toBeChecked();

  const recordBtn = page.locator('[id^="record-decision-conflict:pages"]');
  await expect(recordBtn).toBeDisabled();
  await page.locator('[id^="rationale-conflict:pages"]').fill('Client confirmed 5 pages in call.');
  await radios.nth(0).check();
  await expect(recordBtn).toBeEnabled();
  await recordBtn.click();
  await expect(page.locator('#ledger-status')).toContainText('0 unresolved');
  await expect(page.locator('#panel-ledger')).toContainText('Client confirmed 5 pages in call.');

  // Change choice and verify append-only history
  await radios.nth(1).check();
  await recordBtn.click();
  await expect(page.locator('#panel-ledger')).toContainText('rev 2');
  const clearBtn = page.locator('[id^="clear-decision-conflict:pages"]');
  await clearBtn.click();
  await expect(page.locator('#ledger-status')).toContainText('1 unresolved');

  // Re-select first choice before reply
  await radios.nth(0).check();
  await recordBtn.click();

  // 5. Client replies: ambiguous reply triggers needs_choice, explicit reply advances revisions
  await page.locator('#client-reply').fill('Soon.');
  await page.locator('#reply-client').check();
  await page.locator('#apply-reply').click();
  await expect(page.locator('#reply-mapping #mapping-needs-choice')).toBeVisible();

  await page.locator('#client-reply').fill('Need by 20 Dec. Contact form and CMS.');
  await page.locator('#reply-client').check();
  await page.locator('#reply-owner').check();
  await page.locator('#apply-reply').click();

  await page.locator('#tab-changes').click();
  await expect(page.locator('#scope-revision-counter')).toContainText('Revision');
  await page.locator('#scope-prev').click();
  await expect(page.locator('#scope-before')).toHaveValue(CONFLICT_TEXT);

  // 6. Exports: Markdown, Plain Text, and JSON schema 1.2.0
  await page.locator('#tab-brief').click();
  const [mdDl] = await Promise.all([page.waitForEvent('download'), page.locator('#download-markdown').click()]);
  const mdContent = await readFile((await mdDl.path())!, 'utf8');
  expect(mdContent).toContain('# BriefReady Reviewed Brief');
  expect(mdContent).toContain('## Sources');
  expect(mdContent).toContain('completenessScore:');

  const [txtDl] = await Promise.all([page.waitForEvent('download'), page.locator('#download-text').click()]);
  const txtContent = await readFile((await txtDl.path())!, 'utf8');
  expect(txtContent).toContain('BRIEFREADY REVIEWED BRIEF');
  expect(txtContent).toContain('SOURCES');

  const [jsonDl] = await Promise.all([page.waitForEvent('download'), page.locator('#download-json').click()]);
  const jsonContent = JSON.parse(await readFile((await jsonDl.path())!, 'utf8'));
  expect(jsonContent.schemaVersion).toBe('1.2.0');
  expect(Array.isArray(jsonContent.decisionHistory)).toBe(true);
  expect(jsonContent.decisionHistory.length).toBeGreaterThanOrEqual(3);

  // 7. Reload persistence & Clear saved data
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await expect(page.locator('.cm-content')).toContainText('Build a modern website');
  await page.locator('#clear-saved-data').click();
  await expect(page.locator('#cancel-clear-workspace')).toBeFocused();
  await page.locator('#cancel-clear-workspace').click();
  await expect(page.locator('#clear-saved-data')).toBeFocused();
  await page.locator('#clear-saved-data').click();
  await page.locator('#confirm-clear-workspace').click();
  const storedAfterClear = await page.evaluate(() => localStorage.getItem('briefready:session:v1'));
  expect(storedAfterClear).toBeNull();
});

test('F2 keyboard-only navigation across workspace, tabs, and decision ledger', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');

  await page.locator('.cm-content').focus();
  await page.keyboard.type('Build a website. 5 pages. 8 pages.');
  await page.locator('#analyze').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#results')).toBeVisible();

  await page.locator('#tab-review').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#tab-changes')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#tab-ledger')).toBeFocused();
  await page.locator('input[name="decision-conflict:pages"]').first().focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[id^="record-decision-conflict:pages"]')).toBeEnabled();
});

test('F3 zero outbound data leakage during full session', async ({ page }) => {
  const secretMarker = 'CONFIDENTIAL_CLIENT_TOKEN_98765';
  const outboundUrls: string[] = [];
  await page.route('**/*', async route => {
    const req = route.request();
    const url = req.url();
    const body = req.postData() ?? '';
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      outboundUrls.push(url);
    }
    expect(url).not.toContain(secretMarker);
    expect(body).not.toContain(secretMarker);
    await route.continue();
  });

  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('.cm-content').fill(`Build a website for ${secretMarker}. Need by 20 Dec.`);
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  expect(outboundUrls).toEqual([]);
});

test('F4 responsive 360px, 768px, 1280px viewports have no horizontal overflow or axe violations', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('#load-demo').click();
  await expect(page.locator('#results')).toBeVisible();

  await page.route('**/__qa-axe.js', route => route.fulfill({ contentType: 'application/javascript', body: axe.source }));
  await page.addScriptTag({ url: '/__qa-axe.js' });

  for (const viewport of [
    { width: 360, height: 740 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, `Horizontal overflow at ${viewport.width}px`).toBe(false);
    const results = await page.evaluate(async () => (window as unknown as { axe: { run: () => Promise<{ violations: Array<{ id: string }> }> } }).axe.run());
    expect(results.violations, `Axe violations at ${viewport.width}px`).toEqual([]);
  }
});

test('F5 rechecking retains decisions and edited sources cannot export stale results', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await page.locator('.cm-content').fill(CONFLICT_TEXT);
  await expect(page.locator('#load-demo')).toBeHidden();
  await page.locator('#analyze').click();
  await page.locator('#tab-ledger').click();
  await page.locator('input[name="decision-conflict:pages"]').first().check();
  await page.locator('[id^="record-decision-conflict:pages"]').click();
  await page.locator('#tab-brief').click();
  await expect(page.locator('#brief-field-pages')).toHaveValue('5 pages');
  await page.locator('#brief-field-budget').fill('Ask about budget');
  await page.locator('#analyze').click();
  await expect(page.locator('#brief-field-pages')).toHaveValue('5 pages');
  await expect(page.locator('#brief-field-budget')).toHaveValue('Ask about budget');
  await page.locator('#client-reply').fill('9 pages.');
  await page.locator('#reply-client').check();
  await page.locator('#apply-reply').click();
  await page.locator('#tab-ledger').click();
  await expect(page.locator('#ledger-status')).toContainText('1 unresolved');
  await expect(page.locator('#panel-ledger')).toContainText('9 pages');
  await page.locator('#tab-brief').click();
  await expect(page.locator('#brief-field-budget')).toHaveValue('Ask about budget');
  await page.locator('.cm-content').fill('Website. 12 pages.');
  await expect(page.locator('#stale-note')).toBeVisible();
  await expect(page.locator('#download-json')).toBeDisabled();
  await page.reload();
  await expect(page.locator('.cm-content')).toHaveText('Website. 12 pages.');
  await expect(page.locator('#results')).toBeHidden();
  await page.locator('#analyze').click();
  await page.locator('#tab-brief').click();
  await expect(page.locator('#brief-field-pages')).toHaveValue('12 pages');
});
