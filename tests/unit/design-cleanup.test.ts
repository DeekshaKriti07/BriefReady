import {describe,it,expect} from 'vitest';
import {existsSync,readFileSync} from 'node:fs';
import {coreShell} from '../../src/ui/core-shell';
const read=(p:string)=>readFileSync(p,'utf8');
describe('selected-design legacy UI removal',()=>{
 it('removes the old scanner markup rather than hiding it',()=>{for(const marker of ['interpretation-example','scanner-demo','source-scanner','scanner-left','scanner-right','TWO POSSIBLE WEBSITES'])expect(coreShell).not.toContain(marker);});
 it('does not import the old scanner renderer or old theme entrypoints',()=>{const source=read('src/core-entry.ts');for(const marker of ['source-scanner','scanner-example.css','judging-theme.css','base.css'])expect(source).not.toContain(marker);expect(source).toContain('workspace.css');});
 it('removes obsolete modules and CSS files from the rebuild',()=>{for(const file of ['src/ui/source-scanner.ts','src/ui/scanner-plan.ts','src/ui/scanner-example.css','src/ui/judging-theme.css','src/ui/base.css','src/components/site-motion.css','src/ui/build-identity.ts'])expect(existsSync(file),file).toBe(false);});
 it('removes old navy colour literals from active host styles',()=>{const text=['src/ui/workspace.css','src/ui/rebuild.css','src/ui/public-site.css','src/components/particle-type.css'].map(read).join('\n');for(const old of ['#24364b','#526176','#142334'])expect(text).not.toContain(old);});
 it('retains the functional editor, declarations, inbox, results and reply targets',()=>{for(const id of ['editor','pack','request-file','declared-owner','evidence-inbox','results','panel-brief','panel-questions','panel-ledger','panel-changes','client-reply','reply-client','apply-reply'])expect(coreShell).toContain(`id="${id}"`);});
});
