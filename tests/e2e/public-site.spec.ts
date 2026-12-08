import {test,expect} from './fixtures';
for(const path of ['/about','/privacy','/terms','/help']){
 test(`public page ${path} supports direct load and return`,async({page})=>{
  await page.goto(path);await expect(page.locator('#public-page')).toBeVisible();await expect(page.locator('#page-heading')).toBeVisible();
  await expect(page.locator('#workspace-content')).toBeHidden();await expect(page.getByRole('contentinfo')).toBeVisible();
  await page.locator('#public-page').getByRole('link',{name:/workspace/}).click();await expect(page.locator('#workspace-content')).toBeVisible();await expect(page.locator('#public-page')).toBeHidden();
 });
}
test('internal links and browser back/forward preserve analysis and manual draft',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');await page.locator('.cm-content').fill('Build a modern website quickly');await page.locator('#analyze').click();await expect(page.locator('.settled-count')).toHaveText('1/7');
 await page.locator('#tab-brief').click();await page.getByText('Copy or edit a free-form draft',{exact:true}).click();await page.locator('#brief-text').fill('My reviewed draft');
 await page.getByRole('contentinfo').getByRole('link',{name:'Privacy',exact:true}).click();await expect(page.locator('#page-heading')).toHaveAccessibleName('Privacy, in plain language.');
 await page.goBack();await expect(page.locator('#brief-text')).toHaveValue('My reviewed draft');await expect(page.locator('.settled-count')).toHaveText('1/7');
 await page.goForward();await expect(page.locator('#page-heading')).toHaveAccessibleName('Privacy, in plain language.');
});
test('unknown URL renders a safe 404 and can recover',async({page})=>{
 await page.goto('/not-a-real-page');await expect(page.locator('#page-heading')).toHaveAccessibleName('This page went off brief.');await expect(page).toHaveTitle('Page not found — BriefReady');
 await page.getByRole('link',{name:'Return to workspace'}).click();await expect(page.locator('#workspace-content')).toBeVisible();
});
for(const width of [375,768,1440])test(`public layout fits ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/privacy');await expect(page.locator('#page-heading')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
