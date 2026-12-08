import {test,expect} from './fixtures';

test('M1 hero rasterises locally and help headings animate while workspace headings stay readable',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-site-motion-ready','true');await expect(page.locator('.particle-type')).toHaveAttribute('data-sampled','true');
 expect(Number(await page.locator('.particle-type').getAttribute('data-particles'))).toBeGreaterThan(0);
 await expect(page.locator('.particle-type-canvas')).toHaveAttribute('aria-hidden','true');
 await expect(page.locator('#faq-title .heading-spring')).toBeAttached();
 await expect(page.locator('[data-static-headings] .heading-spring')).toHaveCount(0);
 await expect(page.locator('.intro h1')).toHaveAccessibleName('Clarify a client request');await expect(page.locator('.intro p .heading-spring')).toHaveCount(0);
});
test('M2 reduced motion starts static and follows preference changes',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await expect(page.locator('.particle-type')).toHaveAttribute('data-reduced','true');await expect(page.locator('.heading-spring,.pixel-trail')).toHaveCount(0);await expect(page.locator('#motion-toggle')).toBeDisabled();
 await page.emulateMedia({reducedMotion:'no-preference'});await expect(page.locator('.heading-spring').first()).toBeAttached();await expect(page.locator('#motion-toggle')).toBeEnabled();
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.heading-spring,.pixel-trail')).toHaveCount(0);
});
test('M3 global pause and native FAQ keyboard controls preserve heading focus targets',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-site-motion-ready','true');await page.locator('#motion-toggle').click();await expect(page.locator('.particle-type')).toHaveAttribute('data-reduced','true');await expect(page.locator('.heading-spring,.pixel-trail')).toHaveCount(0);
 await page.getByRole('contentinfo').getByRole('link',{name:'FAQs',exact:true}).click();await expect(page.locator('#faq-title')).toBeFocused();const summary=page.locator('.faq-item summary').first();await summary.focus();await page.keyboard.press('Space');await expect(page.locator('.faq-item').first()).toHaveAttribute('open','');
 await page.locator('#get-started .marketing-primary').click();await expect(page.locator('#workspace-title')).toBeFocused();
});
test('M4 results are immediately readable and focus moves to the analysis',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');await page.locator('.cm-content').fill('Build a modern website quickly');await page.locator('#analyze').click();await expect(page.locator('.settled-count')).toHaveText('1/7');await expect(page.locator('.diagnostic h4 .heading-spring')).toHaveCount(0);await expect(page.locator('#results-title')).toBeFocused();
});
