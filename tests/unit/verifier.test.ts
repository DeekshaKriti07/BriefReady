import {describe,it,expect} from 'vitest';
import {verifiedDiagnostics} from '../../src/engine/verify';
import {analyze} from '../../src/engine/analyze';
import type {Diagnostic} from '../../src/contract/schemas';
const finding=(start:number,end:number,text:string):Diagnostic=>({id:'test',ruleId:'BR-101',status:'ok',slot:'deliverable',quote:{start,end,text},trace:['synthetic corruption test'],dependencies:[]});
describe('production evidence verifier',()=>{
 it('retains exact UTF-16 spans without normalization',()=>{const source='😀 website\r\n';const d=finding(3,10,'website');expect(verifiedDiagnostics(source,[d])).toEqual([d]);});
 it('drops changed text, shifted, fractional, negative, empty and out-of-range spans',()=>{
  for(const d of [finding(0,7,'invented'),finding(1,8,'website'),finding(-1,6,'website'),finding(.5,7,'website'),finding(0,99,'website'),finding(0,0,''),finding(NaN,7,'website')])expect(verifiedDiagnostics('website',[d])).toEqual([]);
 });
 it('retains missing findings only without a quote, never converts corrupt evidence to a fact',()=>{const missing:Diagnostic={id:'m',ruleId:'BR-101',slot:'deliverable',status:'error',trace:['missing'],dependencies:[]};expect(verifiedDiagnostics('website',[missing,{...finding(0,7,'website'),status:'error'}])).toEqual([missing]);});
 it('adds source-backed urgency/date and simple/features conflict context',()=>{
  const r=analyze('website asap. Need by 20 Dec. simple. features: shop + blog + login + search + cart + chat');
  const conflict=r.diagnostics.find(d=>d.ruleId==='BR-403');expect(conflict?.status).toBe('warning');expect(conflict?.quote?.text).toBe('Need by 20 Dec');
  for(const d of r.diagnostics)if(d.quote)expect(r.source.slice(d.quote.start,d.quote.end)).toBe(d.quote.text);
 });
});
