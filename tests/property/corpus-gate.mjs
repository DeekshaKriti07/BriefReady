// Inventory the actual supplied dataset. Never create client requests or replace
// missing evaluation with generated property examples.
import { readFile,writeFile } from 'node:fs/promises';
const items=JSON.parse(await readFile(new URL('../../corpus/index.json',import.meta.url),'utf8'));
if(!Array.isArray(items))throw new Error('corpus/index.json must be an array of supplied, consented items.');
const report={
  status:'BLOCKED', suppliedItems:items.length,
  website:items.filter(item=>item.pack==='website').length,
  general:items.filter(item=>item.pack==='general').length,
  consentVerifiedItems:0, devItems:0,heldOutItems:0,
  deletion:{recall:'[TO COLLECT]',precision:'[TO COLLECT]',collateralChanges:'[TO COLLECT]'},
  falseConfirmedRate:'[TO COLLECT]',
  reason:items.length===0?'No consented evaluation corpus supplied. Required: at least 10 well-specified items per pack plus dev/held-out annotations.':'Items require consent/annotation review and actual evaluation before this gate can pass. No unreviewed data is silently accepted.',
  generatedPropertyDataIsCorpus:false,
};
await writeFile(new URL('../../evidence/m2-corpus-status.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.error(`Corpus evaluation BLOCKED: ${report.suppliedItems} supplied items. ${report.reason}`);
process.exitCode=1;
