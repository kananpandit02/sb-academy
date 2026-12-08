'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {validateAdvancedQuestion} from '../../../lib/learning/advanced-question';
import {revalidatePath} from 'next/cache';
export async function createAdvancedQuestionCollection(locale:string,title:unknown,questions:unknown):Promise<string|null>{
 if(process.env.NODE_ENV==='production'||process.env.ADVANCED_QUESTION_PILOT!=='true'||!isLocale(locale)||typeof title!=='string'||title.trim().length<1||title.trim().length>200||!Array.isArray(questions)||questions.length<1||questions.length>100)return null;
 try{
 if(new TextEncoder().encode(JSON.stringify(questions)).length>900000)return null;
 if(questions.some(q=>validateAdvancedQuestion(q).length>0||Math.abs(q.marks*100-Math.round(q.marks*100))>1e-8||Math.abs(q.negativeMarks*100-Math.round(q.negativeMarks*100))>1e-8))return null;
 const a=await privilegedAccount(['educator']);if(!a)return null;
 // Build a fresh allowlisted payload; never persist unrelated client fields.
 const clean=questions.map(q=>({version:1,kind:q.kind,prompt:q.prompt.trim(),marks:q.marks,negativeMarks:q.negativeMarks,...(q.options!==undefined?{options:q.options}:{}),...(q.kind!=='written'?{answerKey:q.kind==='numeric'?{value:q.answerKey.value,tolerance:q.answerKey.tolerance}:q.kind==='matching'?{right:q.answerKey.right,pairs:q.answerKey.pairs}:q.answerKey}:{}),...(['multiple','matching'].includes(q.kind)?{partialCredit:q.partialCredit===true}:{}),math:q.math===true}));
 const {data,error}=await a.client.rpc('create_advanced_question_set',{p_title:title.trim(),p_questions:clean});
 if(error||typeof data!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data))return null;
 revalidatePath('/'+locale+'/account');return data;
 }catch{return null;}
}

type CollectionSummary={id:string;title:string;revision:number;archived_at:string|null;question_count:number;total_marks:number};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.ADVANCED_QUESTION_PILOT==='true';
function header(v:unknown):v is Omit<CollectionSummary,'question_count'|'total_marks'>{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;const x=v as Record<string,unknown>;
 return uuid(x.id)&&typeof x.title==='string'&&x.title.trim().length>=1&&x.title.length<=200&&typeof x.revision==='number'&&Number.isSafeInteger(x.revision)&&x.revision>=1&&x.revision<=2147483647&&(x.archived_at===null||(typeof x.archived_at==='string'&&Number.isFinite(Date.parse(x.archived_at))));
}
function summary(v:unknown):v is CollectionSummary{
 if(!header(v))return false;const x=v as typeof v&Record<string,unknown>;
 return typeof x.question_count==='number'&&Number.isSafeInteger(x.question_count)&&x.question_count>=1&&x.question_count<=100&&typeof x.total_marks==='number'&&Number.isFinite(x.total_marks)&&x.total_marks>=0.01&&x.total_marks<=10000;
}
export async function loadAdvancedCollections(archived:unknown=false,after:unknown=null):Promise<{rows:CollectionSummary[];next:string|null}|null>{
 if(!enabled()||typeof archived!=='boolean'||(after!==null&&!uuid(after)))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('advanced_question_catalog',{p_after:after,p_archived:archived});
 if(error||!Array.isArray(data)||data.length>51||!data.every(summary)||new Set(data.map(x=>x.id)).size!==data.length||data.some(x=>(x.archived_at!==null)!==archived))return null;
 const rows=data.slice(0,50).map(x=>({id:x.id,title:x.title,revision:x.revision,archived_at:x.archived_at,question_count:x.question_count,total_marks:x.total_marks}));
 return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
export async function readAdvancedCollection(id:unknown):Promise<(Omit<CollectionSummary,'question_count'|'total_marks'>&{questions:import('../../../lib/learning/advanced-question').AdvancedQuestion[]})|null>{
 if(!enabled()||!uuid(id))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('read_advanced_question_set',{p_id:id});
 if(error||!header(data)||data.id!==id)return null;
 const q=(data as typeof data&Record<string,unknown>).questions;
 if(!Array.isArray(q)||q.length<1||q.length>100||q.some(x=>validateAdvancedQuestion(x).length)||new TextEncoder().encode(JSON.stringify(q)).length>1000000)return null;
 const questions=q.map(x=>({version:1 as const,kind:x.kind,prompt:x.prompt,marks:x.marks,negativeMarks:x.negativeMarks,math:x.math===true,...(x.options!==undefined?{options:[...x.options]}:{}),...(x.kind!=='written'?{answerKey:x.kind==='numeric'?{value:x.answerKey.value,tolerance:x.answerKey.tolerance}:x.kind==='matching'?{right:[...x.answerKey.right],pairs:[...x.answerKey.pairs]}:x.answerKey}:{}),...(['multiple','matching'].includes(x.kind)?{partialCredit:x.partialCredit===true}:{})}));
 return {id:data.id,title:data.title,revision:data.revision,archived_at:data.archived_at,questions};
 }catch{return null;}
}
export async function manageAdvancedCollection(locale:string,id:unknown,revision:unknown,action:unknown,title:unknown=null,confirmed:unknown=false):Promise<string>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647||typeof action!=='string'||!['rename','archive','restore'].includes(action))return 'invalid';
 if(action==='rename'&&(typeof title!=='string'||title.trim().length<1||title.trim().length>200))return 'invalid';
 if(action!=='rename'&&confirmed!==true)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('manage_advanced_question_set',{p_id:id,p_revision:revision,p_action:action,p_title:action==='rename'&&typeof title==='string'?title.trim():null});
 if(error||typeof data!=='string'||!['updated','invalid','conflict','unavailable'].includes(data))return 'unavailable';
 if(data==='updated')revalidatePath('/'+locale+'/account');return data;
 }catch{return 'unavailable';}
}

type HistoryEntry=Omit<CollectionSummary,'question_count'|'total_marks'>&{predecessor_id:string|null;successor_id:string|null};
export async function loadAdvancedCollectionHistory(id:unknown):Promise<HistoryEntry[]|null>{
 if(!enabled()||!uuid(id))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('advanced_question_history',{p_id:id});
 if(error||!Array.isArray(data)||data.length<1||data.length>100||!data.every(x=>{if(!header(x))return false;const h=x as typeof x&Record<string,unknown>;return (h.predecessor_id===null||uuid(h.predecessor_id))&&(h.successor_id===null||uuid(h.successor_id));})||!data.some(x=>x.id===id)||new Set(data.map(x=>x.id)).size!==data.length)return null;
 return data.map(x=>({id:x.id,title:x.title,revision:x.revision,archived_at:x.archived_at,predecessor_id:x.predecessor_id,successor_id:x.successor_id}));
 }catch{return null;}
}
export async function reviseAdvancedCollection(locale:string,id:unknown,revision:unknown,title:unknown,questions:unknown,confirmed:unknown):Promise<{status:'updated';id:string}|{status:'invalid'|'conflict'|'unavailable'}>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647||confirmed!==true||typeof title!=='string'||title.trim().length<1||title.trim().length>200||!Array.isArray(questions)||questions.length<1||questions.length>100)return {status:'invalid'};
 try{
 if(new TextEncoder().encode(JSON.stringify(questions)).length>900000||questions.some(q=>validateAdvancedQuestion(q).length>0||Math.abs(q.marks*100-Math.round(q.marks*100))>1e-8||Math.abs(q.negativeMarks*100-Math.round(q.negativeMarks*100))>1e-8))return {status:'invalid'};
 const a=await privilegedAccount(['educator']);if(!a)return {status:'unavailable'};
 const clean=questions.map(q=>({version:1,kind:q.kind,prompt:q.prompt.trim(),marks:q.marks,negativeMarks:q.negativeMarks,...(q.options!==undefined?{options:[...q.options]}:{}),...(q.kind!=='written'?{answerKey:q.kind==='numeric'?{value:q.answerKey.value,tolerance:q.answerKey.tolerance}:q.kind==='matching'?{right:[...q.answerKey.right],pairs:[...q.answerKey.pairs]}:q.answerKey}:{}),...(['multiple','matching'].includes(q.kind)?{partialCredit:q.partialCredit===true}:{}),math:q.math===true}));
 const {data,error}=await a.client.rpc('revise_advanced_question_set',{p_id:id,p_revision:revision,p_title:title.trim(),p_questions:clean});
 if(error)return {status:error.code==='40001'?'conflict':error.code==='22023'?'invalid':'unavailable'};
 if(!uuid(data)||data===id)return {status:'unavailable'};
 revalidatePath('/'+locale+'/account');return {status:'updated',id:data};
 }catch{return {status:'unavailable'};}
}
