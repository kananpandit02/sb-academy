'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {trustedAuthBackend} from '../../../lib/auth/otp-server';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
async function teacher(){if(process.env.NODE_ENV==='production'||process.env.ADVANCED_EXAM_ATTACHMENT_PILOT!=='true'||process.env.AUTH_DEVICE_MANAGEMENT_PILOT!=='true')return null;return privilegedAccount(['educator']);}
export async function loadEducatorExamAttachments(exam:unknown,after:unknown=null){
 if(!uuid(exam)||(after!==null&&!uuid(after)))return null;
 try{const a=await teacher();if(!a)return null;const {data,error}=await a.client.rpc('educator_exam_attachment_catalog',{p_exam:exam,p_after:after});
 if(error||!Array.isArray(data)||data.length>51||!data.every(r=>uuid(r.id)&&uuid(r.attempt_id)&&uuid(r.question_id)&&uuid(r.student_id)&&['pdf','jpg','png'].includes(r.format)&&Number.isInteger(r.byte_size)&&r.byte_size>=12&&r.byte_size<=2097152))return null;
 const rows=data.slice(0,50).map(r=>({id:String(r.id),attempt_id:String(r.attempt_id),question_id:String(r.question_id),student_id:String(r.student_id),format:String(r.format),byte_size:Number(r.byte_size)}));return {rows,next:data.length===51?rows[49].id:null};
 }catch{return null;}
}
export async function openEducatorExamAttachment(id:unknown){
 if(!uuid(id))return null;
 try{const a=await teacher();if(!a)return null;const {data,error}=await a.client.rpc('educator_exam_attachment_path',{p_id:id});
 if(error||typeof data!=='string'||!new RegExp('^[a-f0-9-]{36}/[a-f0-9-]{36}/'+id+'\\.(pdf|jpg|png)$').test(data))return null;
 const signed=await trustedAuthBackend().storage.from('advanced-exam-answers').createSignedUrl(data,60,{download:true});return signed.error?null:signed.data.signedUrl;
 }catch{return null;}
}
