import { test as base, expect } from '@playwright/test';
// In Arena, attach only to an already-running browser; never install or launch
// another browser. CI runs on its own machine and uses Playwright's normal fixture.
export const test=process.env.CI?base:base.extend({
  browser:[async({playwright},use)=>{
    const endpoint=process.env.BRIEFREADY_CDP_ENDPOINT;
    if(!endpoint)throw new Error('Browser E2E BLOCKED: no BRIEFREADY_CDP_ENDPOINT for the supplied browser. Refusing to launch a second browser. Run in CI or provide a permitted existing-browser CDP endpoint.');
    const browser=await playwright.chromium.connectOverCDP(endpoint);
    // The caller owns this browser. Do not close it at fixture teardown.
    await use(browser);
  },{scope:'worker'}],
});
export { expect };
