import {defineConfig} from '@playwright/test';
const baseURL=process.env.BRIEFREADY_CORE_BASE_URL??process.env.BRIEFREADY_BASE_URL??'http://localhost:4334';
const port=new URL(baseURL).port||'4334';
export default defineConfig({
 testDir:'./tests/e2e',fullyParallel:false,workers:1,forbidOnly:Boolean(process.env.CI),
 retries:0,timeout:30000,reporter:[['list'],['json',{outputFile:'evidence/playwright-results.json'}]],
 use:{baseURL,browserName:'chromium',serviceWorkers:'block',trace:'retain-on-failure'},
 projects:[{name:'judging'}],
 webServer:{command:`pnpm build:judging && pnpm exec vite preview --port ${port}`,url:baseURL,reuseExistingServer:!process.env.CI,timeout:120000},
});
