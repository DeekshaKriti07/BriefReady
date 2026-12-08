import type { Pack } from '../contract/schemas';
import { hasSequence, sequenceAt, tokenize, words } from './text';
import type { Segment, Token } from './text';
export type Rule = Pack['rules'][number];
export interface Candidate { rule: Rule; start: number; end: number; tokenStart: number; tokenEnd: number; segment: Segment; tokens: Token[]; coverageStart?: number; featureCount?: number; relative?: boolean; alternative?: boolean; trace: string[] }

function isNumber(token: Token | undefined): boolean {
  return Boolean(token && /^\d+k?$/.test(token.lower));
}
function candidate(rule: Rule, segment: Segment, tokens: Token[], first: number, last: number): Candidate | undefined {
  const a = tokens[first]; const b = tokens[last];
  if (!a || !b) return undefined;
  return { rule, start: a.start, end: b.end, tokenStart: first, tokenEnd: last, segment, tokens, trace: [`${rule.id}: token-sequence ${rule.pattern?.type ?? 'phrase'} match`, `Source span [${a.start}, ${b.end}) in UTF-16 code units`] };
}

export function matchRules(pack: Pack, clause: Segment): Candidate[] {
  const tokens = tokenize(clause.text, clause.start);
  const matches: Candidate[] = [];
  for (const rule of pack.rules) {
    if (rule.kind && rule.kind !== 'match') continue;
    const pattern = rule.pattern;
    if (!pattern) continue;
    for (let i=0;i<tokens.length;i++) {
      let last: number | undefined;
      let first=i;let coverageStart:number|undefined;
      let relative = false;
      let alternative = false;
      let featureCount: number | undefined;
      const phrases = [...(pattern.type==='phrase' ? [pattern.tokens] : []), ...(rule.alternatives ?? [])];
      for (const phrase of phrases) if (sequenceAt(tokens,i,phrase)) {
        // A bare "budget" is not evidence that any amount was stated.
        if (rule.slot==='budget' && !tokens.slice(i+phrase.length).some(isNumber)) continue;
        last = Math.max(last ?? -1, i+phrase.length-1);
      }
      if (pattern.type==='number+noun' && isNumber(tokens[i]) && pattern.nouns.includes(tokens[i+1]?.lower ?? '')) {
        last=i+1;
        if (rule.slot==='pages' && tokens[i+2]?.lower===':') last=tokens.length-1;
      }
      if (pattern.type==='number+noun' && isNumber(tokens[i]) && tokens[i+1]?.lower==='or' && isNumber(tokens[i+2]) && pattern.nouns.includes(tokens[i+3]?.lower ?? '')) {
        last=i+3;alternative=true;
      }
      if (pattern.type==='list') {
        const intro: string | undefined=pattern.introducers.find(p=>sequenceAt(tokens,i,words(p)));
        if (intro) {
          const tailStart=i+words(intro).length;
          const tail=tokens.slice(tailStart).filter(t=>t.lower!==':');
          const separators=tail.filter(t=>pattern.separators.includes(t.lower));
          if (tail.length>0 && separators.length>0) {
            first=tokens.findIndex((t,index)=>index>=tailStart&&t.lower!==':');
            last=tokens.length-1;
            coverageStart=tokens[i-(tokens[i-1]?.lower==='but'?1:0)]?.start;
            featureCount=separators.length+1;
          }
        }
      }
      if (pattern.type==='date') {
        const intro: string | undefined=pattern.introducers.find(p=>sequenceAt(tokens,i,words(p)));
        if (intro) {
          const at=i+words(intro).length;
          if (isNumber(tokens[at]) && Number(tokens[at]?.lower)>=1 && Number(tokens[at]?.lower)<=31 && pattern.months.includes(tokens[at+1]?.lower ?? '')) {
            last=at+1;
            if (isNumber(tokens[at+2]) && tokens[at+2]?.text.length===4) last=at+2;
          }
          for (const term of pattern.relativeTerms) if (sequenceAt(tokens,at,words(term))) {last=at+words(term).length-1;relative=true;}
        }
      }
      if (last===undefined) continue;
      if (rule.capture==='clause' || rule.capture==='tail') last=tokens.length-1;
      const found=candidate(rule,clause,tokens,first,last);
      if(found){
        // Keep terminal ?? inside a quoted feature list; do not quote its introducer.
        if(pattern.type==='list'&&clause.delimiter.startsWith('??'))found.end=clause.end+2;
        found.trace[1]=`Source span [${found.start}, ${found.end}) in UTF-16 code units`;
        if(coverageStart!==undefined)found.trace.push('List introducer/adjacent coordination is structural syntax, not a feature.');
        matches.push({...found,coverageStart,relative,featureCount,alternative});
      }
    }
  }
  return matches;
}

export function resolveConflicts(candidates: Candidate[]): Candidate[] {
  const kept: Candidate[] = [];
  for (const c of [...candidates].sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.rule.id.localeCompare(b.rule.id)||a.start-b.start)) {
    const winner=kept.find(k=>c.start<k.end && c.end>k.start);
    if (winner) winner.trace.push(`Overlap discarded: ${c.rule.id} [${c.start}, ${c.end}); longest span wins, then lower rule ID`);
    else { c.trace.push('Conflict resolution: longest span, ties to lower rule ID'); kept.push(c); }
  }
  return kept.sort((a,b)=>a.start-b.start);
}

export function guard(pack: Pack,c:Candidate): {unclear:boolean;negated:boolean;hedged:boolean;trace:string[];covered:Token[]} {
  const before=c.tokens.slice(Math.max(0,c.tokenStart-pack.settings.negationWindow),c.tokenStart);
  const near=c.tokens.slice(Math.max(0,c.tokenStart-3),Math.min(c.tokens.length,c.tokenEnd+4));
  const negated=before.some(t=>pack.negations.includes(t.lower));
  const hedged=Boolean(c.alternative)||pack.hedges.some(h=>h!=='??'&&hasSequence(near,h)) || (c.tokenEnd===c.tokens.length-1 && c.segment.delimiter.includes('??'));
  return {unclear:negated||hedged,negated,hedged,trace:[...(negated?[`Negation guard: cue within ${pack.settings.negationWindow} preceding tokens`]:[]),...(c.alternative?['Alternative guard: multiple scalar values joined by “or”']:hedged?['Hedge guard: nearby or in-span uncertainty cue']:[])],covered:[...before.filter(t=>pack.negations.includes(t.lower)),...near.filter(t=>pack.hedges.some(h=>words(h).includes(t.lower)))]};
}
