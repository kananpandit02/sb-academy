'use server';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice,recoverCurrentStudentExam} from '../../../lib/auth/device-session';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.ADVANCED_QUESTION_PILOT==='true'&&process.env.TEST_SERIES_MANAGEMENT_PILOT==='true'&&process.env.ADVANCED_EXAM_PILOT==='true'&&process.env.ADVANCED_STUDENT_EXAM_PILOT==='true';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const date=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
type Answer=null|string|number|boolean|(number|null)[];
type Question={id:string;position:number;kind:'single'|'multiple'|'boolean'|'numeric'|'blank'|'matching'|'written';prompt:string;marks:number;negativeMarks:number;options:string[]|null;rightOptions:string[]|null;partialCredit:boolean;math:boolean};
type Catalog={id:string;title:string;opens_at:string;closes_at:string;duration_minutes:number;attempt_id:string|null;deadline:string|null;submitted_at:string|null;server_now:string};
type Attempt={id:string;exam_id:string;title:string;deadline:string;server_now:string;submitted_at:string|null;revision:number;questions:Question[];answers:Record<string,Answer>};
type Mutation={status:'saved';revision:number;server_now:string;deadline:string}|{status:'conflict';revision:number}|{status:'expired';server_now:string}|{status:'submitted'|'invalid'|'unavailable'};
// Fail closed: advanced CBT requires the device pilot and a validated browser credential.
async function student(){if(!enabled()||process.env.AUTH_DEVICE_MANAGEMENT_PILOT!=='true')return null;const a=await currentAccount();if(!a||a.profile.role!=='student'||a.profile.status!=='active'||!await validateCurrentDevice())return null;return a;}
const strings=(x:unknown,max:number):x is string[]=>Array.isArray(x)&&x.length>=2&&x.length<=max&&x.every(v=>typeof v==='string'&&v.trim().length>0&&v.length<=1000);
function question(x:unknown):x is Question{
 if(!record(x)||!uuid(x.id)||!integer(x.position,1,100)||typeof x.prompt!=='string'||x.prompt.trim().length<1||x.prompt.length>5000||typeof x.marks!=='number'||!Number.isFinite(x.marks)||x.marks<0.01||x.marks>100||typeof x.negativeMarks!=='number'||!Number.isFinite(x.negativeMarks)||x.negativeMarks<0||x.negativeMarks>x.marks||typeof x.partialCredit!=='boolean'||typeof x.math!=='boolean')return false;
 if(x.partialCredit&&x.kind!=='multiple'&&x.kind!=='matching')return false;
 if(x.kind==='matching')return strings(x.options,10)&&strings(x.rightOptions,10)&&x.options.length===x.rightOptions.length;
 if(x.kind==='single'||x.kind==='multiple')return strings(x.options,8)&&x.rightOptions===null;
 return ['boolean','numeric','blank','written'].includes(String(x.kind))&&x.options===null&&x.rightOptions===null&&(x.kind!=='written'||x.negativeMarks===0);
}
function answer(x:unknown):x is Answer{return x===null||typeof x==='boolean'||(typeof x==='string'&&x.length<=20000)||(typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e15)||(Array.isArray(x)&&x.length<=10&&x.every(v=>v===null||integer(v,0,9))&&new Set(x.filter(v=>v!==null)).size===x.filter(v=>v!==null).length);}
function answerFor(q:Question,x:Answer){if(x===null)return true;const n=q.options?.length??0;switch(q.kind){case 'single':return integer(x,0,n-1);case 'multiple':return Array.isArray(x)&&x.length<=n&&x.every(v=>integer(v,0,n-1));case 'matching':return Array.isArray(x)&&x.length===n&&x.every(v=>v===null||integer(v,0,n-1));case 'boolean':return typeof x==='boolean';case 'numeric':return typeof x==='number';case 'blank':return typeof x==='string'&&x.length<=1000;case 'written':return typeof x==='string';}}
function patch(x:unknown):Record<string,Answer>|null{if(!record(x))return null;const entries=Object.entries(x);if(entries.length>100||!entries.every(([k,v])=>uuid(k)&&answer(v)))return null;const out=Object.fromEntries(entries) as Record<string,Answer>;return new TextEncoder().encode(JSON.stringify(out)).length<=900000?out:null;}
function catalog(x:unknown):x is Catalog{if(!record(x)||!uuid(x.id)||typeof x.title!=='string'||x.title.length<1||x.title.length>200||!date(x.opens_at)||!date(x.closes_at)||Date.parse(x.closes_at)<=Date.parse(x.opens_at)||!integer(x.duration_minutes,1,240)||!date(x.server_now))return false;return x.attempt_id===null?x.deadline===null&&x.submitted_at===null:uuid(x.attempt_id)&&date(x.deadline)&&(x.submitted_at===null||date(x.submitted_at));}
export async function loadStudentAdvancedExams(after:unknown=null):Promise<{rows:Catalog[];next:string|null}|null>{
 if(after!==null&&!uuid(after))return null;
 try{const a=await student();if(!a)return null;const {data,error}=await a.client.rpc('student_advanced_exam_catalog',{p_after:after});if(error||!Array.isArray(data)||data.length>51||!data.every(catalog)||new Set(data.map(x=>x.id)).size!==data.length)return null;
 const rows=data.slice(0,50).map(x=>({id:x.id,title:x.title,opens_at:x.opens_at,closes_at:x.closes_at,duration_minutes:x.duration_minutes,attempt_id:x.attempt_id,deadline:x.deadline,submitted_at:x.submitted_at,server_now:x.server_now}));return {rows,next:data.length===51?rows[49].id:null};}catch{return null;}
}
export async function startStudentAdvancedExam(id:unknown,confirmed:unknown):Promise<{status:'started';id:string}|{status:'invalid'|'active'|'unavailable'}>{
 if(!uuid(id)||confirmed!==true)return {status:'invalid'};
 try{const a=await student();if(!a)return {status:'unavailable'};const {data,error}=await a.client.rpc('start_advanced_exam',{p_id:id});if(error)return {status:error.code==='55000'?'active':error.code==='22023'?'invalid':'unavailable'};return uuid(data)?{status:'started',id:data}:{status:'unavailable'};}catch{return {status:'unavailable'};}
}
export async function readStudentAdvancedAttempt(id:unknown):Promise<Attempt|null>{
 if(!uuid(id))return null;
 try{const a=await student();if(!a)return null;const {data:x,error}=await a.client.rpc('read_advanced_attempt',{p_attempt:id});
 if(error||!record(x)||x.id!==id||!uuid(x.exam_id)||typeof x.title!=='string'||x.title.length<1||x.title.length>200||!date(x.deadline)||!date(x.server_now)||(x.submitted_at!==null&&!date(x.submitted_at))||!integer(x.revision,1,2147483647)||!Array.isArray(x.questions)||x.questions.length>100||!x.questions.every(question))return null;
 const closed=x.submitted_at!==null||Date.parse(x.server_now)>=Date.parse(x.deadline);if(closed?x.questions.length!==0:x.questions.length===0)return null;
 const questions:Question[]=x.questions.map(q=>({id:q.id,position:q.position,kind:q.kind,prompt:q.prompt,marks:q.marks,negativeMarks:q.negativeMarks,options:q.options?[...q.options]:null,rightOptions:q.rightOptions?[...q.rightOptions]:null,partialCredit:q.partialCredit,math:q.math}));
 if(new Set(questions.map(q=>q.id)).size!==questions.length||questions.some((q,i)=>q.position!==i+1))return null;
 const answers=patch(x.answers);if(!answers||Object.entries(answers).some(([k,v])=>{const q=questions.find(z=>z.id===k);return !q||!answerFor(q,v);}))return null;
 return {id,exam_id:x.exam_id,title:x.title,deadline:x.deadline,server_now:x.server_now,submitted_at:x.submitted_at,revision:x.revision,questions,answers};
 }catch{return null;}
}
function mutation(x:unknown):Mutation{if(!record(x))return {status:'unavailable'};if(x.status==='saved'&&integer(x.revision,1,2147483647)&&date(x.server_now)&&date(x.deadline))return {status:'saved',revision:x.revision,server_now:x.server_now,deadline:x.deadline};if(x.status==='conflict'&&integer(x.revision,1,2147483647))return {status:'conflict',revision:x.revision};if(x.status==='expired'&&date(x.server_now))return {status:'expired',server_now:x.server_now};if(x.status==='submitted'||x.status==='invalid'||x.status==='unavailable')return {status:x.status};return {status:'unavailable'};}
export async function saveStudentAdvancedAnswers(id:unknown,revision:unknown,answers:unknown):Promise<Mutation>{
 if(!uuid(id)||!integer(revision,1,2147483647))return {status:'invalid'};const clean=patch(answers);if(!clean)return {status:'invalid'};
 try{const a=await student();if(!a)return {status:'unavailable'};const {data,error}=await a.client.rpc('save_advanced_exam_answers',{p_attempt:id,p_revision:revision,p_answers:clean});return error?{status:'unavailable'}:mutation(data);}catch{return {status:'unavailable'};}
}
export async function submitStudentAdvancedExam(locale:string,id:unknown,revision:unknown,answers:unknown,confirmed:unknown):Promise<Mutation>{
 if(!isLocale(locale)||!uuid(id)||!integer(revision,1,2147483647)||confirmed!==true)return {status:'invalid'};const clean=answers===null?null:patch(answers);if(answers!==null&&!clean)return {status:'invalid'};
 try{const a=await student();if(!a)return {status:'unavailable'};const {data,error}=await a.client.rpc('submit_advanced_exam',{p_attempt:id,p_revision:revision,p_answers:clean});if(error)return {status:'unavailable'};const r=mutation(data);if(r.status==='submitted')revalidatePath('/'+locale+'/account');return r;}catch{return {status:'unavailable'};}
}

export async function recoverStudentAdvancedExam(id:unknown,confirmed:unknown):Promise<'recovered'|'active'|'expired'|'submitted'|'limit'|'invalid'|'unavailable'>{
 if(!enabled()||process.env.ADVANCED_EXAM_RECOVERY_PILOT!=='true'||!uuid(id)||confirmed!==true)return 'invalid';
 try{const a=await student();if(!a)return 'unavailable';return await recoverCurrentStudentExam(id);}catch{return 'unavailable';}
}
