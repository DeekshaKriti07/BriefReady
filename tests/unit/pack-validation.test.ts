import { writeFileSync } from 'node:fs';
import { describe,expect,it } from 'vitest';
import { PackSchema } from '../../src/contract/schemas';
import website from '../../packs/website.json';
import general from '../../packs/general.json';
import broken from '../fixtures/broken-pack.json';
describe('M2 pack validation',()=>{
 it('validates both actual JSON packs directly at the boundary',()=>{
  for(const input of [website,general])expect(PackSchema.safeParse(input).success).toBe(true);
 });
 it('rejects the broken pack with a readable rule-pattern issue path',()=>{
  const result=PackSchema.safeParse(broken);expect(result.success).toBe(false);
  if(result.success)throw new Error('Broken pack was accepted');
  const lines=result.error.issues.map(issue=>`${issue.path.join('.')||'<root>'}: ${issue.message}`);
  expect(lines.some(line=>line.startsWith('rules.0.pattern.type:'))).toBe(true);
  writeFileSync('evidence/m2-pack-validation.txt',`BROKEN PACK REJECTED\n${lines.join('\n')}\n`);
 });
});
