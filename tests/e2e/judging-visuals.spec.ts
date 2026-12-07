import {mkdirSync} from 'node:fs';
import {test,expect} from './fixtures';
// Actual production screenshots when executed with an authorized browser.
// Captures are not visual-diff assertions or proof of accessibility.
for(const width of [375,768,1440]){
 test(`J visual capture workspace and results at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.goto('/workspace');
  await expect(page.locator('body')).toHaveAttribute('data-worker-ready','true');
  await expect(page.locator('#build-identity,.scanner-demo,#interpretation-example')).toHaveCount(0);
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  mkdirSync('evidence/visual-baselines',{recursive:true});
  await page.screenshot({path:`evidence/visual-baselines/workspace-${width}.png`,fullPage:true,animations:'disabled'});
  if(width===1440)await page.screenshot({path:'evidence/visual-baselines/build-judging.png',fullPage:true,animations:'disabled'});
  await page.locator('#try-example').click();await page.locator('#analyze').click();
  await expect(page.locator('.percent')).toHaveText('14%');
  await page.screenshot({path:`evidence/visual-baselines/results-${width}.png`,fullPage:true,animations:'disabled'});
 });
}
