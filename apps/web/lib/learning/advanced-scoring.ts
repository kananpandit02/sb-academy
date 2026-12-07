import {validateAdvancedQuestion,type AdvancedQuestion,type MatchingKey,type NumericKey} from './advanced-question.ts';
// Server-side reference scorer. The database must independently enforce the same rules.
export type ScoreResult={status:'graded'|'blank'|'manual'|'invalid';marks:number|null};
const norm=(s:string)=>s.trim().normalize('NFC');
const idx=(v:unknown,n:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<n;
const round=(n:number)=>Math.round((n+Math.sign(n)*Number.EPSILON)*100)/100;
export function scoreAdvancedQuestion(q:AdvancedQuestion,answer:unknown):ScoreResult{
 if(validateAdvancedQuestion(q).length)throw Error('Invalid question');
 if(answer===null||answer===undefined||(typeof answer==='string'&&!answer.trim())||(Array.isArray(answer)&&!answer.length))return {status:'blank',marks:0};
 const invalid:ScoreResult={status:'invalid',marks:null};
 const finish=(fraction:number):ScoreResult=>({status:'graded',marks:round(fraction>0?Math.min(1,fraction)*q.marks:-q.negativeMarks)});
 switch(q.kind){
 case 'single':return idx(answer,q.options!.length)?finish(answer===q.answerKey?1:0):invalid;
 case 'boolean':return typeof answer==='boolean'?finish(answer===q.answerKey?1:0):invalid;
 case 'numeric':{
 const k=q.answerKey as NumericKey;
 if(typeof answer!=='number'||!Number.isFinite(answer)||Math.abs(answer)>1e15)return invalid;
 // Permit only a tiny representation error at a positive tolerance boundary.
 const distance=Math.abs(answer-k.value);
 const epsilon=k.tolerance===0?0:Math.min(k.tolerance*1e-9,Number.EPSILON*Math.max(Math.abs(answer),Math.abs(k.value),k.tolerance)*2);
 return finish(distance<=k.tolerance+epsilon?1:0);
 }
 case 'blank':return typeof answer==='string'&&answer.length<=1000?finish((q.answerKey as string[]).some(k=>norm(k)===norm(answer))?1:0):invalid;
 case 'multiple':{
 const n=q.options!.length,k=q.answerKey as number[];
 if(!Array.isArray(answer)||answer.length>n||!answer.every(v=>idx(v,n))||new Set(answer).size!==answer.length)return invalid;
 const hits=answer.filter(v=>k.includes(v)).length,wrong=answer.length-hits;
 if(hits===k.length&&wrong===0)return finish(1);
 if(!q.partialCredit)return finish(0);
 // Penalize extraneous selections; selecting everything cannot earn positive credit.
 const fraction=Math.max(0,hits/k.length-(n>k.length?wrong/(n-k.length):0));
 return finish(fraction);
 }
 case 'matching':{
 const k=q.answerKey as MatchingKey,n=k.pairs.length;
 if(!Array.isArray(answer)||answer.length!==n||!answer.every(v=>v===null||idx(v,n)))return invalid;
 const chosen=answer.filter(v=>v!==null);
 if(new Set(chosen).size!==chosen.length)return invalid;
 if(chosen.length===0)return {status:'blank',marks:0};
 const hits=answer.filter((v,i)=>v===k.pairs[i]).length;
 return finish(hits===n?1:q.partialCredit?hits/n:0);
 }
 case 'written':return typeof answer==='string'&&answer.length<=20000?{status:'manual',marks:null}:invalid;
 }
}
export function totalAdvancedScore(results:readonly ScoreResult[],floorAtZero=false):number|null{
 if(results.some(r=>r.marks===null||!Number.isFinite(r.marks)))return null;
 const total=round(results.reduce((sum,r)=>sum+r.marks!,0));
 return floorAtZero?Math.max(0,total):total;
}
