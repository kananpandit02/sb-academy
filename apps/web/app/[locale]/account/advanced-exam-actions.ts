'use server';
import {advancedExamEnabled} from '../../../lib/learning/advanced-exam-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=advancedExamEnabled;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
function ist(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return null;const n=Date.parse(v+':00+05:30');return Number.isFinite(n)&&new Date(n+19800000).toISOString().slice(0,16)===v?new Date(n).toISOString():null;}
type Exam={id:string;batch_id:string;series_id:string|null;title:string;lifecycle:'draft'|'published'|'archived';revision:number;opens_at:string;closes_at:string;duration_minutes:number;question_count:number;total_marks:number;negative_marking:boolean;floor_at_zero:boolean};
function valid(x:unknown):x is Exam{if(!x||typeof x!=='object')return false;const r=x as Exam;return uuid(r.id)&&uuid(r.batch_id)&&(r.series_id===null||uuid(r.series_id))&&typeof r.title==='string'&&r.title.length>=1&&r.title.length<=200&&['draft','published','archived'].includes(r.lifecycle)&&integer(r.revision,1,2147483647)&&typeof r.opens_at==='string'&&Number.isFinite(Date.parse(r.opens_at))&&typeof r.closes_at==='string'&&Number.isFinite(Date.parse(r.closes_at))&&integer(r.duration_minutes,1,240)&&integer(r.question_count,1,100)&&typeof r.total_marks==='number'&&Number.isFinite(r.total_marks)&&r.total_marks>=0.01&&r.total_marks<=10000&&typeof r.negative_marking==='boolean'&&typeof r.floor_at_zero==='boolean';}
export async function loadAdvancedExams(after:unknown=null):Promise<{rows:Exam[];next:string|null}|null>{
 if(!enabled()||(after!==null&&!uuid(after)))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;const {data,error}=await a.client.rpc('advanced_exam_catalog',{p_after:after});if(error){console.warn('Advanced examination catalog RPC failed',error.code);return null;}if(!Array.isArray(data)||data.length>51||!data.every(valid)||new Set(data.map(r=>r.id)).size!==data.length){console.warn('Advanced examination catalog returned invalid data');return null;}
 const rows=data.slice(0,50).map(r=>({id:r.id,batch_id:r.batch_id,series_id:r.series_id,title:r.title,lifecycle:r.lifecycle,revision:r.revision,opens_at:r.opens_at,closes_at:r.closes_at,duration_minutes:r.duration_minutes,question_count:r.question_count,total_marks:r.total_marks,negative_marking:r.negative_marking,floor_at_zero:r.floor_at_zero}));return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
export async function createAdvancedExam(locale:string,input:unknown):Promise<{status:'created';id:string}|{status:'invalid'|'conflict'|'unavailable'}>{
 if(!enabled()||!isLocale(locale)||!input||typeof input!=='object')return {status:'invalid'};const x=input as Record<string,unknown>;const open=ist(x.open),close=ist(x.close);
 if(!uuid(x.batch)||(x.series!==null&&!uuid(x.series))||!uuid(x.collection)||!integer(x.revision,1,2147483647)||typeof x.title!=='string'||x.title.trim().length<1||x.title.trim().length>200||!integer(x.duration,1,240)||!open||!close||Date.parse(open)<=Date.now()||Date.parse(close)-Date.parse(open)<x.duration*60000||typeof x.negative!=='boolean'||typeof x.floor!=='boolean'||x.confirmed!==true)return {status:'invalid'};
 try{const a=await privilegedAccount(['educator']);if(!a)return {status:'unavailable'};const {data,error}=await a.client.rpc('create_advanced_exam_draft',{p_batch:x.batch,p_series:x.series,p_set:x.collection,p_source_revision:x.revision,p_title:x.title.trim(),p_open:open,p_close:close,p_duration:x.duration,p_negative:x.negative,p_floor:x.floor});
 if(error)return {status:error.code==='40001'?'conflict':error.code==='22023'?'invalid':'unavailable'};if(!uuid(data))return {status:'unavailable'};revalidatePath('/'+locale+'/account');return {status:'created',id:data};}catch{return {status:'unavailable'};}
}
export async function manageAdvancedExam(locale:string,id:unknown,revision:unknown,action:unknown,confirmed:unknown):Promise<'updated'|'invalid'|'conflict'|'unavailable'>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||!integer(revision,1,2147483646)||(action!=='publish'&&action!=='archive')||confirmed!==true)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';const {data,error}=await a.client.rpc('manage_advanced_exam_draft',{p_id:id,p_revision:revision,p_action:action});if(error)return error.code==='40001'?'conflict':'unavailable';if(data==='updated'){revalidatePath('/'+locale+'/account');return data;}return data==='invalid'||data==='conflict'||data==='unavailable'?data:'unavailable';}catch{return 'unavailable';}
}
