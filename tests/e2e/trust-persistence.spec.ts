import { test, expect } from './fixtures';
import spec from '../fixtures/briefready.fixtures.json' with { type: 'json' };

test('legacy sessions are removed and new requests and results do not survive reload', async ({ page }) => {
  await page.goto('/workspace');
  await page.evaluate(() => localStorage.setItem('briefready:session:v1', '{"sourceText":"Old private request"}'));
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  const stored = () => page.evaluate(async () => ({
    localStorage: Object.keys(localStorage),
    sessionStorage: Object.keys(sessionStorage),
    indexedDBDatabasesContainingUserText: (await indexedDB.databases()).map(database => database.name),
    cookies: document.cookie ? document.cookie.split(';') : [],
  }));
  const expected = spec.storage.optionA.afterFullSessionAndReload;
  expect(await stored()).toEqual(expected);
  await page.locator('.cm-content').fill('Build a modern website quickly');
  await page.locator('#analyze').click();
  await expect(page.locator('#completeness-score')).toHaveText('1 of 7 settled | 14%');
  await page.locator('#client-reply').fill("5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.");
  await page.locator('#reply-client').check();
  await page.locator('#reply-owner').check();
  await page.locator('#apply-reply').click();
  await expect(page.locator('#completeness-score')).toHaveText('4 of 7 settled | 57%');
  expect(await stored()).toEqual(expected);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready', 'true');
  await expect(page.locator('#results')).toBeHidden();
  await expect(page.locator('.cm-content')).not.toContainText('Build a modern website');
  expect(await stored()).toEqual(expected);
});
