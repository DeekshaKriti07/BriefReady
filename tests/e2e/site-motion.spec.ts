import {test,expect} from './fixtures';

test('M0 landing content commits without a footer layout shift',async({page})=>{
 await page.addInitScript(()=>{
  (window as unknown as {__briefReadyLayoutShifts:number[]}).__briefReadyLayoutShifts=[];
  new PerformanceObserver(list=>{
   for(const entry of list.getEntries()){
    const shift=entry as PerformanceEntry&{value:number;hadRecentInput:boolean};
    if(!shift.hadRecentInput)(window as unknown as {__briefReadyLayoutShifts:number[]}).__briefReadyLayoutShifts.push(shift.value);
   }
  }).observe({type:'layout-shift',buffered:true});
 });
 await page.goto('/');
 await page.keyboard.press('Escape');
 await page.locator('#hero-title').waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(500);
 const cls=await page.evaluate(()=>(window as unknown as {__briefReadyLayoutShifts:number[]}).__briefReadyLayoutShifts.reduce((sum,value)=>sum+value,0));
 expect(cls).toBeLessThanOrEqual(0.1);
});

test('M1 opening particle type rasterises locally and landing hero mounts cleanly',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-site-motion-ready','true');
 await expect(page.locator('.particle-type')).toHaveAttribute('data-sampled','true');
 expect(Number(await page.locator('.particle-type').getAttribute('data-particles'))).toBeGreaterThan(0);
 await expect(page.locator('.particle-type-canvas')).toHaveAttribute('aria-hidden','true');
 await page.keyboard.press('Escape');
 await expect(page.locator('#hero-title')).toBeVisible();
});
test('M2 reduced motion starts static and follows preference changes without motion toggle',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 await expect(page.locator('[data-motion-toggle]')).toHaveCount(0);
 await expect(page.getByRole('button',{name:/Pause site motion|Resume site motion/i})).toHaveCount(0);
 await expect(page.locator('html')).toHaveAttribute('data-app-motion','paused');
 await expect(page.locator('.heading-spring,.pixel-trail')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await expect(page.locator('html')).toHaveAttribute('data-app-motion','running');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(page.locator('html')).toHaveAttribute('data-app-motion','paused');
 await expect(page.locator('.heading-spring,.pixel-trail')).toHaveCount(0);
});
test('M3 motion toggle is absent and native FAQ keyboard controls preserve heading focus targets',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-site-motion-ready','true');
 await page.keyboard.press('Escape');
 await expect(page.locator('body')).toHaveAttribute('data-opening','false');
 await expect(page.locator('[data-motion-toggle]')).toHaveCount(0);
 const summary=page.locator('.new-faq details summary').first();await summary.focus();await page.keyboard.press('Space');
 await expect(page.locator('.new-faq details').first()).toHaveAttribute('open','');
 await page.locator('.header-start').click();await expect(page.locator('#entry-content')).toBeVisible();
});
test('M4 workspace results render without altering accessible names or animating workspace headings',async({page})=>{
 await page.goto('/workspace');await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
 await page.locator('.cm-content').fill('Build a modern website quickly');await page.locator('#analyze').click();
 await expect(page.locator('.settled-count')).toHaveText('1/7');
 await expect(page.locator('#results-title')).toBeFocused();
 await expect(page.locator('#workspace-page-title .heading-spring')).toHaveCount(0);
});
