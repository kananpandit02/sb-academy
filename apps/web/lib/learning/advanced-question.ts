// Versioned authoring model. Never send answerKey fields to an examinee.
export type QuestionKind='single'|'multiple'|'boolean'|'numeric'|'blank'|'matching'|'written';
export type AdvancedQuestion={version:1;kind:QuestionKind;prompt:string;marks:number;negativeMarks:number;options?:string[];answerKey?:unknown;partialCredit?:boolean;math?:boolean};
export type NumericKey={value:number;tolerance:number};
export type MatchingKey={right:string[];pairs:number[]};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const bounded=(x:unknown,min:number,max:number):x is number=>finite(x)&&x>=min&&x<=max;
const text=(x:unknown,max:number):x is string=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max;
const norm=(x:string)=>x.trim().normalize('NFC');
const uniqueStrings=(x:unknown,min:number,max:number):x is string[]=>Array.isArray(x)&&x.length>=min&&x.length<=max&&x.every(v=>text(v,1000))&&new Set(x.map(norm)).size===x.length;
const index=(x:unknown,n:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<n;
export function validateAdvancedQuestion(input:unknown):string[]{
 if(!input||typeof input!=='object'||Array.isArray(input))return ['question'];
 const q=input as Record<string,unknown>,issues:string[]=[];
 if(q.version!==1)issues.push('version');
 if(!text(q.prompt,5000))issues.push('prompt');
 if(!bounded(q.marks,0.01,100))issues.push('marks');
 if(!bounded(q.negativeMarks,0,100)||!finite(q.marks)||Number(q.negativeMarks)>q.marks)issues.push('negativeMarks');
 if(q.math!==undefined&&typeof q.math!=='boolean')issues.push('math');
 if(q.partialCredit!==undefined&&(typeof q.partialCredit!=='boolean'||!['multiple','matching'].includes(String(q.kind))))issues.push('partialCredit');
 const k=q.answerKey,o=q.options;
 switch(q.kind){
 case 'single':
 if(!uniqueStrings(o,2,8)||!index(k,Array.isArray(o)?o.length:0))issues.push('single');break;
 case 'multiple':
 if(!uniqueStrings(o,2,8)||!Array.isArray(k)||k.length<2||k.length>(Array.isArray(o)?o.length:0)||!k.every(v=>index(v,Array.isArray(o)?o.length:0))||new Set(k).size!==k.length)issues.push('multiple');break;
 case 'boolean':
 if(typeof k!=='boolean'||o!==undefined)issues.push('boolean');break;
 case 'numeric':{
 const n=k as NumericKey|null;
 if(!n||typeof n!=='object'||Array.isArray(n)||!finite(n.value)||Math.abs(n.value)>1e15||!bounded(n.tolerance,0,1e15)||o!==undefined)issues.push('numeric');break;}
 case 'blank':
 if(!uniqueStrings(k,1,20)||o!==undefined)issues.push('blank');break;
 case 'matching':{
 const m=k as MatchingKey|null;
 if(!uniqueStrings(o,2,10)||!m||typeof m!=='object'||!uniqueStrings(m.right,2,10)||m.right.length!==(Array.isArray(o)?o.length:0)||!Array.isArray(m.pairs)||m.pairs.length!==m.right.length||!m.pairs.every(v=>index(v,m.right.length))||new Set(m.pairs).size!==m.pairs.length)issues.push('matching');break;}
 case 'written':
 if((k!==undefined&&k!==null)||o!==undefined||q.negativeMarks!==0)issues.push('written');break;
 default:issues.push('kind');
 }
 return issues;
}
// Explicit allowlist, including public right-side matching options but never the mapping.
export function publicQuestion(q:AdvancedQuestion){
 if(validateAdvancedQuestion(q).length)throw Error('Invalid question');
 return {version:q.version,kind:q.kind,prompt:q.prompt,marks:q.marks,negativeMarks:q.negativeMarks,math:q.math===true,partialCredit:q.partialCredit===true,...(q.options?{options:[...q.options]}:{}),...(q.kind==='matching'?{right:[...(q.answerKey as MatchingKey).right]}:{})};
}
