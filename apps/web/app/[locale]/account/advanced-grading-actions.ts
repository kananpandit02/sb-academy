'use server';
import {advancedGradingEnabled} from '../../../lib/learning/advanced-grading-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {validManualGrade} from '../../../lib/learning/manual-grade-validation';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const rev=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const numeric=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
async function teacher(){if(!advancedGradingEnabled())return null;return privilegedAccount(['educator']);}
export async function finalizeExpiredExamAttempts(exam:unknown){
 if(!uuid(exam))return null;
 try {
  const account=await teacher();if(!account)return null;
  const {data,error}=await account.client.rpc('finalize_expired_exam_attempts',{p_exam:exam});
  return !error&&typeof data==='number'&&Number.isSafeInteger(data)&&data>=0&&data<=25?data:null;
 }catch{return null;}
}
export async function loadAdvancedGradingQueue(exam:unknown,after:unknown=null){
 if(!uuid(exam)||(after!==null&&!uuid(after)))return null;
 try{const a=await teacher();if(!a)return null;const {data,error}=await a.client.rpc('advanced_grading_queue',{p_exam:exam,p_after:after});
 if(error||!Array.isArray(data)||data.length>51||!data.every(r=>uuid(r.id)&&uuid(r.student_id)&&rev(r.revision)&&typeof r.submitted_at==='string'&&Number.isFinite(Date.parse(r.submitted_at))&&Number.isInteger(r.pending)&&r.pending>=0&&r.pending<=100&&typeof r.complete==='boolean'))return null;
 const rows=data.slice(0,50).map(r=>({id:String(r.id),student_id:String(r.student_id),submitted_at:String(r.submitted_at),revision:Number(r.revision),pending:Number(r.pending),complete:Boolean(r.complete)}));return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
type Question={id:string;position:number;prompt:string;math:boolean;maximum:number;answer:string|null;marks:number|null;feedback:string|null;draft_marks:number|null;draft_feedback:string|null;attachment_id:string|null};
export async function loadAdvancedGradingDetail(attempt:unknown):Promise<{id:string;revision:number;score:number|null;questions:Question[]}|null>{
 if(!uuid(attempt))return null;
 try{const a=await teacher();if(!a)return null;const {data:d,error}=await a.client.rpc('advanced_grading_detail',{p_attempt:attempt});
 if(error||!d||d.id!==attempt||!rev(d.revision)||(d.score!==null&&!numeric(d.score))||!Array.isArray(d.questions)||d.questions.length>100)return null;
 const questions:Question[]=[];for(const q of d.questions){if(!uuid(q.id)||!Number.isInteger(q.position)||q.position<1||q.position>100||typeof q.prompt!=='string'||q.prompt.length>5000||typeof q.math!=='boolean'||!numeric(q.maximum)||q.maximum<0.01||q.maximum>100||(q.answer!==null&&(typeof q.answer!=='string'||q.answer.length>20000))||(q.attachment_id!==null&&!uuid(q.attachment_id)))return null;
 for(const m of [q.marks,q.draft_marks])if(m!==null&&(!numeric(m)||m<0||m>q.maximum))return null;
 for(const s of [q.feedback,q.draft_feedback])if(s!==null&&(typeof s!=='string'||[...s].length>2000))return null;
 questions.push({id:q.id,position:q.position,prompt:q.prompt,math:q.math,maximum:q.maximum,answer:q.answer,marks:q.marks,feedback:q.feedback,draft_marks:q.draft_marks,draft_feedback:q.draft_feedback,attachment_id:q.attachment_id});}
 return {id:attempt,revision:d.revision,score:d.score,questions};
 }catch{return null;}
}
export async function saveAdvancedGrade(attempt:unknown,revision:unknown,question:unknown,marks:unknown,feedback:unknown){
 if(!uuid(attempt)||!uuid(question)||!rev(revision)||!validManualGrade(marks,100,feedback))return 'invalid';
 try{const a=await teacher();if(!a)return 'unavailable';const {data,error}=await a.client.rpc('save_advanced_grade_draft',{p_attempt:attempt,p_revision:revision,p_question:question,p_marks:marks,p_feedback:feedback});return !error&&['saved','conflict','locked','invalid'].includes(data?.status)?String(data.status):'unavailable';}catch{return 'unavailable';}
}
export async function commitAdvancedGrades(attempt:unknown,revision:unknown,confirmed:unknown){
 if(!uuid(attempt)||!rev(revision)||confirmed!==true)return 'invalid';
 try{const a=await teacher();if(!a)return 'unavailable';const {data,error}=await a.client.rpc('commit_advanced_grades',{p_attempt:attempt,p_revision:revision,p_confirmed:true});return !error&&['committed','conflict','locked','invalid','incomplete'].includes(data?.status)?String(data.status):'unavailable';}catch{return 'unavailable';}
}

export async function correctAdvancedGrade(attempt:unknown,question:unknown,revision:unknown,marks:unknown,feedback:unknown,reason:unknown,confirmed:unknown){
 if(!uuid(attempt)||!uuid(question)||!rev(revision)||!validManualGrade(marks,100,feedback)||typeof reason!=='string'||reason.trim().length<10||reason.length>1000||confirmed!==true)return 'invalid';
 try{const a=await teacher();if(!a)return 'unavailable';const {data,error}=await a.client.rpc('correct_advanced_grade',{p_attempt:attempt,p_question:question,p_revision:revision,p_marks:marks,p_feedback:feedback,p_reason:reason,p_confirmed:true});return !error&&['corrected','locked','conflict','invalid'].includes(data)?String(data):'unavailable';}catch{return 'unavailable';}
}
