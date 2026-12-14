import axe from 'axe-core';
import {test,expect} from './fixtures';
const REQUEST_TEXT='Build a modern website quickly';
const REPLY_TEXT="5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.";
async function start(page:import('@playwright/test').Page){
 await page.goto('/workspace');
 await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 const editor=page.locator('.cm-content');
 await expect(editor).toBeVisible();
 await editor.fill(REQUEST_TEXT);
 await page.locator('#analyze').click();
 await expect(page.locator('.settled-count')).toHaveText('1/7');
}
test('W1 filters, structured manual edits, checklist and original source chips',async({page})=>{
 await start(page);const total=await page.locator('#finding-list .diagnostic').count();let sum=0;
 for(const f of ['ok','warning','error']){await page.locator('#review-filter-'+f).click();await expect(page.locator('#review-filter-'+f)).toHaveAttribute('aria-pressed','true');sum+=await page.locator('#finding-list .diagnostic:visible').count();}expect(sum).toBe(total);
 await page.locator('#tab-brief').click();await page.locator('#brief-field-budget').fill('My optional budget');await expect(page.locator('#field-status-budget')).toContainText('Filled by you');await page.locator('#add-checklist-item').click();await page.locator('#checklist-item-0').fill('My manual item');await expect(page.locator('#brief-text')).toHaveValue(/My manual item/);await expect(page.locator('.settled-count')).toHaveText('1/7');await page.locator('#panel-brief .provenance-chip').first().click();await expect(page.locator('.cm-content')).toBeFocused();
});
test('W2 reviewed import, correction invalidates review, error preserves source',async({page})=>{
 await start(page);await page.locator('#request-file').setInputFiles({name:'review.txt',mimeType:'text/plain',buffer:Buffer.from('Build a website with 5 pages.')});await expect(page.locator('#inbox-1-use')).toBeDisabled();await expect(page.locator('.cm-content')).toHaveText(REQUEST_TEXT);
 await page.locator('#inbox-1-reviewed').check();await expect(page.locator('#inbox-1-use')).toBeEnabled();await page.locator('#inbox-1-text').fill('Build a website with 8 pages.');await expect(page.locator('#inbox-1-reviewed')).not.toBeChecked();await expect(page.locator('#inbox-1-use')).toBeDisabled();await page.locator('#inbox-1-reviewed').check();await page.locator('#inbox-1-use').click();await expect(page.locator('.cm-content')).toHaveText('Build a website with 8 pages.');await expect(page.locator('#stale-note')).toBeVisible();
 await page.locator('#request-file').setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.from('')});await expect(page.locator('#inbox-list')).toContainText('Extraction failed');await expect(page.locator('.cm-content')).toHaveText('Build a website with 8 pages.');
});
test('W3 integrated intelligence, two replies, reviewed conflict choice, and revision navigation',async({page})=>{
 await start(page);await page.locator('#tab-review').focus();await page.keyboard.press('End');await expect(page.locator('#tab-changes')).toBeFocused();await expect(page.locator('#panel-changes')).toContainText('No client reply');await page.keyboard.press('ArrowLeft');await expect(page.locator('#tab-ledger')).toBeFocused();await expect(page.locator('#ledger-status')).toContainText('engine reports no conflicts');
 await page.locator('#client-reply').fill('5 pages. 8 pages.');await page.locator('#reply-client').check();await page.locator('#apply-reply').click();
 await page.locator('#tab-ledger').click();
 const recordBtn=page.locator('[id^="record-decision-conflict:pages"]');
 await expect(recordBtn).toBeDisabled();
 await page.locator('input[name="decision-conflict:pages"]').first().check();
 await expect(recordBtn).toBeEnabled();
 await recordBtn.click();
 await expect(page.locator('#ledger-status')).toContainText('0 unresolved');
 await page.locator('#client-reply').fill(REPLY_TEXT);await page.locator('#reply-client').check();await page.locator('#reply-owner').check();await page.locator('#apply-reply').click();
 await page.locator('#tab-changes').click();
 await expect(page.locator('#scope-revision-counter')).toContainText('Revision 3 of 3');
 await page.locator('#scope-prev').click();
 await expect(page.locator('#scope-revision-counter')).toContainText('Revision 2 of 3');
 await page.locator('#scope-prev').click();
 await expect(page.locator('#scope-revision-counter')).toContainText('Revision 1 of 3');
 await expect(page.locator('#scope-before')).toHaveValue(REQUEST_TEXT);
});
test('W4 axe and overflow in every new view including reviewed import',async({page})=>{
 test.setTimeout(90000);
 await start(page);await page.route('**/__qa-axe.js',route=>route.fulfill({contentType:'application/javascript',body:axe.source}));await page.addScriptTag({url:'/__qa-axe.js'});
 await page.locator('#request-file').setInputFiles({name:'review.txt',mimeType:'text/plain',buffer:Buffer.from('A website. 5 pages.')});await expect(page.locator('#inbox-1-reviewed')).toBeVisible();
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:900});for(const tab of ['review','brief','questions','ledger','changes']){await page.locator('#tab-'+tab).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const violations=await page.evaluate(async()=>{const w=window as typeof window&{axe:typeof axe};return (await w.axe.run()).violations;});expect(violations).toEqual([]);}}
});
test('W5 imports real TXT, MD, DOCX, text-layer PDF and rejects scanned-empty PDF without overwriting request',async({page})=>{
 test.setTimeout(60000);
 await start(page);
 const formats=[
  {file:'tests/fixtures/import/request.txt',expectPage:false},
  {file:'tests/fixtures/import/request.md',expectPage:false},
  {file:'tests/fixtures/import/request.docx',expectPage:false},
  {file:'tests/fixtures/import/request.pdf',expectPage:true},
 ];
 for(let i=0;i<formats.length;i++){
  const idx=i+1;
  await page.locator('#request-file').setInputFiles(formats[i]!.file);
  await expect(page.locator(`#inbox-${idx}-use`)).toBeDisabled();
  await page.locator(`#inbox-${idx}-reviewed`).check();
  await expect(page.locator(`#inbox-${idx}-use`)).toBeEnabled();
  await page.locator(`#inbox-${idx}-use`).click();
  await page.locator('#analyze').click();
  await expect(page.locator('#finding-list')).toContainText('website');
  if(formats[i]!.expectPage){
   await expect(page.locator('#finding-list')).toContainText('PDF page');
  }
 }
 await page.locator('#request-file').setInputFiles('tests/fixtures/import/scanned-empty.pdf');
 await expect(page.locator('#inbox-list')).toContainText('Extraction failed');
 await expect(page.locator('.cm-content')).toContainText('Build a modern website quickly.');
 await page.reload();
 await expect(page.locator('#results')).toBeHidden();
});

test('an empty request shows a readable error and accepts corrected input', async ({page}) => {
 await start(page);
 await page.locator('.cm-content').fill('');
 await page.locator('#analyze').click();
 await expect(page.locator('#error')).toHaveText('Paste a project request first.');
 await expect(page.locator('#retry-worker')).toBeHidden();
 await page.locator('.cm-content').fill('Build a website.');
 await page.locator('#analyze').click();
 await expect(page.locator('#results')).toBeVisible();
 await expect(page.locator('#error')).toBeHidden();
});

test('a later negation warns beside the settled Pages field without changing readiness', async ({page}) => {
 await start(page);
 await page.locator('.cm-content').fill('Website for a fictional bookmark shop. 6 pages. We no longer need 6 pages.');
 await page.locator('#analyze').click();
 await expect(page.locator('.settled-count')).toHaveText('2/7');
 await page.locator('#tab-brief').click();
 await expect(page.locator('#brief-field-pages')).toHaveValue('6 pages');
 await expect(page.locator('#field-warning-pages')).toHaveText('Review needed: Later wording may withdraw this requirement. Confirm it with the client before relying on this field.');
});

test('LOOP-v3 displays and copies individual verified feature quotes with offsets', async ({page}) => {
 await start(page);
 await page.locator('#client-reply').fill(REPLY_TEXT);
 await page.locator('#reply-client').check();
 await page.locator('#reply-owner').check();
 await page.locator('#apply-reply').click();
 await expect(page.locator('.settled-count')).toHaveText('4/7');
 await page.locator('#client-reply').fill('Visitors should be able to book a call and send a contact message. It is done when I approve the staging site. My budget is a fixed 50,000 rupees.');
 await page.locator('#reply-client').check();
 await page.locator('#apply-reply').click();
 await expect(page.locator('.settled-count')).toHaveText('7/7');
 await page.locator('#tab-brief').click();
 const field=page.locator('[data-slot="features"]');
 await expect(field.locator('textarea')).toHaveValue('book a call\nsend a contact message');
 const lines=field.locator('.brief-evidence-line');
 await expect(lines).toHaveCount(2);
 await expect(lines.nth(0)).toContainText('[148, 159)');
 await expect(lines.nth(1)).toContainText('[164, 186)');
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.locator('#copy-text').click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('Features: “book a call” [148, 159) [Verified]\nFeatures: “send a contact message” [164, 186) [Verified]');
 await field.locator('textarea').fill('My edit');
 await expect(field.locator('#field-status-features')).toContainText('Filled by you');
});
