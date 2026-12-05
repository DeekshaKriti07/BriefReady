// Independent test-side oracles: no imports from engine/compiler/tokeniser.
import { expect } from 'vitest';
import type { Analysis } from '../../src/engine/analyze';
export function assertZeroInvention(source:string,result:Analysis):void{
  expect(result.source).toBe(source);
  for(const diagnostic of result.diagnostics){
    if(diagnostic.status==='error'){expect(diagnostic.quote).toBeUndefined();continue;}
    const quote=diagnostic.quote;expect(quote).toBeDefined();if(!quote)throw new Error('Missing quote');
    expect(Number.isInteger(quote.start)&&quote.start>=0).toBe(true);
    expect(Number.isInteger(quote.end)&&quote.end>quote.start&&quote.end<=source.length).toBe(true);
    expect(source.substring(quote.start,quote.end)).toBe(quote.text);
  }
  // Keep the oracle vocabulary independent from production tokenisation.
  const segmenter=new Intl.Segmenter('en',{granularity:'word'});
  const oracleWords=(text:string)=>Array.from(segmenter.segment(text)).filter(part=>part.isWordLike).map(part=>part.segment);
  const sourceWords=new Set(oracleWords(source));
  const assertWords=(text:string)=>{for(const word of oracleWords(text))expect(sourceWords.has(word),`Invented brief word: ${word}`).toBe(true);};
  for(const field of result.brief.fields){
    if(field.status==='unresolved'){expect(field.value).toBe('To be confirmed');expect(field.evidenceIds).toEqual([]);}
    else{
      assertWords(field.value);expect(field.evidenceIds.length).toBeGreaterThan(0);
      for(const id of field.evidenceIds){const d=result.diagnostics.find(d=>d.id===id);expect(d?.status).toBe('ok');expect(d?.slot).toBe(field.slot);expect(d?.quote?.text).toBe(field.value);if(d?.quote)expect(source.slice(d.quote.start,d.quote.end)).toBe(field.value);}
    }
  }
  for(const item of result.brief.checklist){assertWords(item.text);expect(item.evidenceIds.length).toBeGreaterThan(0);for(const id of item.evidenceIds)expect(result.diagnostics.find(d=>d.id===id)?.quote?.text).toBe(item.text);}
}
export function fieldValues(result:Analysis){return result.brief.fields.map(({slot,status,value})=>({slot,status,value}));}
