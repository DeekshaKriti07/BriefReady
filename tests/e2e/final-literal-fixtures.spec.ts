import spec from '../fixtures/briefready.fixtures.json' with { type: 'json' };
import { test, expect } from './fixtures';

for(const row of spec.xss){
 if(!row.id||!row.input)continue;
 const input=row.input;
 test(`fixture ${row.id} renders request, reply and manual brief edit as text`,async({page})=>{
  const dialogs:string[]=[];
  const errors:string[]=[];
  page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
  await page.locator('.cm-content').fill(input);
  await page.locator('#analyze').click();
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('.cm-content')).toHaveText(input);
  await page.locator('#client-reply').fill(input);
  await page.locator('#reply-client').check();
  await page.locator('#apply-reply').click();
  await expect(page.locator('#patch-summary')).toBeVisible();
  await page.locator('#tab-brief').click();
  await page.locator('#brief-field-deliverable').fill(input);
  await expect(page.locator('#brief-field-deliverable')).toHaveValue(input);
  await expect(page.locator('#field-status-deliverable')).toContainText('Filled by you');
  await expect(page.locator('[onload], [onerror], a[href^="javascript:"], .cm-content script')).toHaveCount(0);
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
 });
}
