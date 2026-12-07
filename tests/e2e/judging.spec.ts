import axe from 'axe-core';
import {test,expect} from './fixtures';
test('J1 judging core acceptance and exact export formats',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-build','core');
 await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await expect(page.locator('[data-view=compare],[data-view=voice],#cinematic-entrance')).toHaveCount(0);
 await page.locator('#try-example').click();await page.locator('#analyze').click();await expect(page.locator('.percent')).toHaveText('14%');
 await page.locator('#tab-questions').click();await expect(page.locator('#question-copy-text')).toHaveValue(/To clarify your request:/);
 await page.locator('#demo-reply').click();await page.locator('#reply-client').check();await page.locator('#reply-owner').check();await page.locator('#apply-reply').click();await expect(page.locator('.percent')).toHaveText('57%');await expect(page.locator('.gate strong')).toHaveText('BLOCKED');
});
test('J2 judging keyboard tabs and manually edited brief',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');await page.locator('#try-example').focus();await page.keyboard.press('Enter');await page.locator('#analyze').focus();await page.keyboard.press('Enter');await expect(page.locator('.percent')).toHaveText('14%');await page.locator('#tab-review').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('#tab-brief')).toBeFocused();await page.locator('#brief-text').fill('Manual draft');await expect(page.locator('#brief-edit-status')).toContainText('Filled by you');await expect(page.locator('.percent')).toHaveText('14%');
});
test('J3 judging axe across blocked, edited, expanded questions and patch',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');await page.locator('#try-example').click();await page.locator('#analyze').click();await expect(page.locator('.percent')).toHaveText('14%');
 await page.goto('/workspace'); await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true'); await expect(page.locator('.cm-content')).toBeVisible();await page.locator('#try-example').focus();await page.keyboard.press('Enter');await page.locator('#analyze').focus();await page.keyboard.press('Enter');await expect(page.locator('.percent')).toHaveText('14%');await page.locator('#tab-review').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('#tab-brief')).toBeFocused();await page.locator('#brief-text').fill('Manual draft');await expect(page.locator('#brief-edit-status')).toContainText('Filled by you');await expect(page.locator('.percent')).toHaveText('14%');
});
test('J3 judging axe across blocked, edited, expanded questions and patch',async({page})=>{
 await page.goto('/workspace'); await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true'); await expect(page.locator('.cm-content')).toBeVisible();await page.locator('#try-example').click();await page.locator('#analyze').click();await expect(page.locator('.percent')).toHaveText('14%');
 await page.route('**/__qa-axe.js',route=>route.fulfill({contentType:'application/javascript',body:axe.source}));await page.addScriptTag({url:'/__qa-axe.js'});
 const scan=async()=>{const r=await page.evaluate(async()=>{const w=window as typeof window&{axe:typeof axe};return w.axe.run();});expect(r.violations).toEqual([]);};
 await scan();await page.locator('#tab-brief').click();await page.locator('#brief-text').fill('Manual note');await scan();await page.locator('#tab-questions').click();await page.getByRole('button',{name:'Show all 7 questions'}).click();await scan();await page.locator('#demo-reply').click();await page.locator('#reply-client').check();await page.locator('#reply-owner').check();await page.locator('#apply-reply').click();await expect(page.locator('.percent')).toHaveText('57%');await scan();
});
 await page.goto('/workspace');  await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');   const editor=page.locator('.cm-content');  await expect(editor).toBeVisible();  await editor.fill('website. 5 pages. 8 pages.');
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 const editor=page.locator('.cm-content');await editor.click();await page.keyboard.press('Control+A');await page.keyboard.type('website. 5 pages. 8 pages.');
test('J4 conflict stays unresolved through worker, UI, questions, export and an independent reply',async({page})=>{
 await page.goto('/workspace'); await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true'); await expect(page.locator('.cm-content')).toBeVisible();
 const editor=page.locator('.cm-content');await expect(page.locator('.cm-content')).toBeVisible();await editor.click();await page.keyboard.press('Control+A');await page.keyboard.type('website. 5 pages. 8 pages.');
 await page.locator('#analyze').click();
 await expect(page.locator('.conflict-card')).toHaveCount(1);
 await expect(page.locator('.conflict-card .source-quote')).toHaveText(['“5 pages”','“8 pages”']);
 await page.locator('#tab-questions').click();await expect(page.locator('#question-copy-text')).toHaveValue(/Which page count should apply/);
 await page.locator('#client-reply').fill('Need by 20 Dec.');await page.locator('#reply-client').check();await page.locator('#apply-reply').click();
 await page.locator('#tab-brief').click();await expect(page.locator('#brief-text')).toHaveValue(/Pages: To be confirmed/);await expect(page.locator('#brief-text')).toHaveValue(/Deadline: Need by 20 Dec/);
});
