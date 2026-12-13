import axe from 'axe-core';
import spec from '../fixtures/briefready.fixtures.json' with { type: 'json' };
const normalise = (value:string) => value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
import {test,expect} from './fixtures';
const REQUEST_TEXT=spec.acceptance.input;
const REPLY_TEXT=spec.replyLoop.v2.reply;
async function enterRequest(page:import('@playwright/test').Page,text:string){
 const editor=page.locator('.cm-content');
 await expect(editor).toBeVisible();
 await editor.fill(text);
}
test('J1 judging core acceptance and exact export formats',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-build','core');
 await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await expect(page.locator('[data-view=compare],[data-view=voice],#cinematic-entrance,#pack,#try-example,#sample-request,#demo-reply,#interpretation-example')).toHaveCount(0);
 await enterRequest(page,REQUEST_TEXT);await page.locator('#analyze').click();
 await expect(page.locator('.settled-count')).toHaveText('1/7');
 await expect(page.locator('.gate strong')).toHaveText('BLOCKED');
 await page.locator('#tab-questions').click();expect(normalise(await page.locator('#question-copy-text').inputValue())).toBe(normalise(spec.acceptance.chatCopy));
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.getByRole('button',{name:'Copy as chat',exact:true}).click();
 await expect.poll(async()=>normalise(await page.evaluate(()=>navigator.clipboard.readText()))).toBe(normalise(spec.acceptance.chatCopy));
 await page.locator('#client-reply').fill(REPLY_TEXT);await page.locator('#reply-client').check();await page.locator('#reply-owner').check();await page.locator('#apply-reply').click();
 await expect(page.locator('.settled-count')).toHaveText('4/7');await expect(page.locator('.gate strong')).toHaveText('BLOCKED');
 await page.locator('#tab-brief').click();
 const [mdDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#download-markdown').click()]);
 expect(mdDownload.suggestedFilename()).toBe('briefready-brief.md');
 const [txtDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#download-text').click()]);
 expect(txtDownload.suggestedFilename()).toBe('briefready-brief.txt');
 const [jsonDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#download-json').click()]);
 expect(jsonDownload.suggestedFilename()).toBe('briefready-analysis.json');
});
test('J2 judging keyboard tabs and manually edited brief',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await enterRequest(page,REQUEST_TEXT);
 await page.locator('#analyze').focus();await page.keyboard.press('Enter');
 await expect(page.locator('.settled-count')).toHaveText('1/7');
 await page.locator('#tab-review').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('#tab-brief')).toBeFocused();
 await page.locator('#brief-text').fill('Manual draft');await expect(page.locator('#brief-edit-status')).toContainText('Filled by you');
 await expect(page.locator('.settled-count')).toHaveText('1/7');
});
test('J3 judging axe across blocked, edited, expanded questions and patch',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await enterRequest(page,REQUEST_TEXT);await page.locator('#analyze').click();await expect(page.locator('.settled-count')).toHaveText('1/7');
 await page.route('**/__qa-axe.js',route=>route.fulfill({contentType:'application/javascript',body:axe.source}));await page.addScriptTag({url:'/__qa-axe.js'});
 const scan=async()=>{const r=await page.evaluate(async()=>{const w=window as typeof window&{axe:typeof axe};return w.axe.run();});expect(r.violations).toEqual([]);};
 await scan();await page.locator('#tab-brief').click();await page.locator('#brief-text').fill('Manual note');await scan();
 await page.locator('#tab-questions').click();await page.getByRole('button',{name:'Show all 7 questions'}).click();await scan();
 await page.locator('#client-reply').fill(REPLY_TEXT);await page.locator('#reply-client').check();await page.locator('#reply-owner').check();await page.locator('#apply-reply').click();await expect(page.locator('.settled-count')).toHaveText('4/7');await scan();
});
test('J4 conflict stays unresolved through worker, UI, questions, export and an independent reply',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await enterRequest(page,'website. 5 pages. 8 pages.');
 await page.locator('#analyze').click();
 await expect(page.locator('.conflict-card')).toHaveCount(1);
 await expect(page.locator('.conflict-card .source-quote')).toHaveText(['“5 pages”','“8 pages”']);
 await page.locator('#tab-questions').click();await expect(page.locator('#question-copy-text')).toHaveValue(/Which page count should apply/);
 await page.locator('#client-reply').fill('Need by 20 Dec.');await page.locator('#reply-client').check();await page.locator('#apply-reply').click();
 await page.locator('#tab-brief').click();await expect(page.locator('#brief-text')).toHaveValue(/Pages: To be confirmed/);await expect(page.locator('#brief-text')).toHaveValue(/Deadline: Need by 20 Dec/);
});
