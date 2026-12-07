import {test,expect} from './fixtures';
// Updated selected-design expectations. This Playwright suite has NOT been run in this rebuild pass.
test('fullscreen opening exits automatically, then selective headings animate',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-site-motion-ready','true');
 await expect(page.locator('.intro-screen')).toBeHidden({timeout:10000});
 await expect(page.locator('#hero-title')).toHaveAccessibleName('A few words. A clearer beginning.');
 const lines = page.locator('#hero-title .cinematic-line-engine'); await expect(lines).toHaveCount(3);
 await expect(page.locator('.hero-deck .heading-spring')).toHaveCount(0);
});
test('reduced motion starts static and follows preference changes',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 await expect(page.locator('.intro-screen')).toBeHidden({timeout:10000});
 await expect(page.locator('.heading-spring,.cinematic-line-engine,.pixel-trail')).toHaveCount(0);await expect(page.locator('[data-motion-toggle]')).toBeDisabled();
 await page.emulateMedia({reducedMotion:'no-preference'});await expect(page.locator('.cinematic-line-engine').first()).toBeAttached();await expect(page.locator('[data-motion-toggle]')).toBeEnabled();
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.heading-spring,.cinematic-line-engine,.pixel-trail')).toHaveCount(0);
});
test('pause and FAQ keyboard behavior; separate entry before workspace',async({page})=>{
 await page.goto('/#faq');await page.locator('[data-motion-toggle]').click();await expect(page.locator('.heading-spring,.cinematic-line-engine,.pixel-trail')).toHaveCount(0);
 const summary=page.locator('.new-faq summary').first();await summary.focus();await page.keyboard.press('Space');await expect(page.locator('.new-faq details').first()).toHaveAttribute('open','');
 await page.locator('.new-cta').getByRole('link',{name:'Get Started'}).click();await expect(page).toHaveURL(/\/start$/);
 await page.getByRole('link',{name:'Open workspace',exact:true}).click();await expect(page).toHaveURL(/\/workspace$/);await expect(page.locator('#workspace-content')).toBeVisible();
});
test('workspace headings stay static without changing real analysis',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');await page.locator('#try-example').click();await page.locator('#analyze').click();await expect(page.locator('.percent')).toHaveText('14%');await expect(page.locator('#workspace-content .heading-spring')).toHaveCount(0);await expect(page.locator('#results-title')).toBeFocused();
});
