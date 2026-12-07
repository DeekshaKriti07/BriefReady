import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {publicPages,publicRoutes,resolveSiteRoute} from '../../src/ui/public-content';
describe('public routes and disclosure boundaries',()=>{
 it.each(['/','/about','/privacy','/terms','/help'])('resolves allowlisted route %s',path=>expect(resolveSiteRoute(path)).toBe(path));
 it.each(['/about/','/privacy/','/terms/','/help/'])('normalises trailing slashes %s',path=>expect(resolveSiteRoute(path)).toBe(path.slice(0,-1)));
 it.each(['/missing','//evil.test','/privacy/subpath','/%3Cscript%3E','/../about','/PRIVACY','/login','/register'])('fails closed for unknown %s',path=>expect(resolveSiteRoute(path)).toBe('/404'));
 it('handles long hostile-looking paths without decoding or regex backtracking',()=>{expect(resolveSiteRoute('/'+('/'.repeat(200000))+'x')).toBe('/404');expect(resolveSiteRoute('/about'+'/'.repeat(200000))).toBe('/about');});
 it('provides substantive content on every public page',()=>{for(const route of publicRoutes){const page=publicPages[route];expect(page.title.length).toBeGreaterThan(8);expect(page.sections.length).toBeGreaterThanOrEqual(4);expect(page.sections.every(section=>section.text.length>80)).toBe(true);}});
 it('does not invent accounts, cloud storage or a final legal contract',()=>{expect(JSON.stringify(publicPages['/privacy'])).toContain('no account database');expect(JSON.stringify(publicPages['/terms'])).toContain('not a final legal agreement');expect(JSON.stringify(publicPages['/help'])).toContain('No public support inbox');});
 it('keeps the renderer text-only and navigation same-origin without resetting the app',()=>{const source=readFileSync('src/ui/public-site.ts','utf8');expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|eval\(|document\.write|startApp\(/);expect(source).toContain('url.origin!==location.origin');expect(source).toContain("window.addEventListener('popstate',pop)");});
 it('retains explicit HTTP 404 configuration instead of a catch-all 200 rewrite',()=>{const config=readFileSync('netlify.toml','utf8');expect(config).toContain('status = 404');expect(config).toContain("frame-ancestors 'none'");expect(config).toContain('X-Content-Type-Options = "nosniff"');});
 it('forbids stale percentage, demo-loader, and pending-integration copy in public pages, FAQ, and README',()=>{
  const publicText=JSON.stringify(publicPages);
  const marketingSource=readFileSync('src/ui/marketing.ts','utf8');
  const readme=readFileSync('README.md','utf8');
  for(const combined of [publicText,marketingSource,readme]){
   expect(combined).not.toMatch(/\b14%|\b57%|readiness percentage|integration is pending|Try Example 1|Load demo reply|Choose the appropriate rule pack|Reference comparison and voice-answer|temporary overview/i);
  }
  expect(publicText).toContain('READY FOR REVIEW');
  expect(marketingSource).toContain('READY FOR REVIEW');
  expect(readme).toContain('1.2.0');
 });
});
