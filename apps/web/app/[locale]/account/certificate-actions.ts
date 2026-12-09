'use server';
import {certificatesEnabled} from '../../../lib/learning/certificate-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {currentAccount} from '../../../lib/auth/server';
import {validateCurrentDevice} from '../../../lib/auth/device-session';

const uuid=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const percent=(value:unknown):value is number|null=>value===null||(typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=100);
const ids=(value:unknown):value is string[]=>Array.isArray(value)&&value.length<=100&&value.every(uuid)&&new Set(value).size===value.length;
type Criteria={activities:string[];attendance:number|null;final:number|null;revision:number};
type Resource={id:string;title:string};
type FinalExam=Resource&{kind:'standard'|'advanced'};
type Student={id:string;name:string;completed:number[]};
type Batch={activities:string[];attendance:number|null;final:number|null;released:boolean;
 assignments:Resource[];classes:Resource[];exams:FinalExam[];students:Student[]};
type Issued={id:string;resource_title:string;issued_at:string;revoked_at:string|null};
type Published=Resource&{activities:string[];attendance_percent:number|null;final_percent:number|null;results_published:boolean};

export async function loadCourseCertificateCriteria(course:unknown):Promise<Criteria|null>{
 if(!certificatesEnabled()||!uuid(course))return null;
 try{
  const a=await privilegedAccount(['educator']);if(!a)return null;
  const {data,error}=await a.client.rpc('educator_course_certificate_criteria',{p_course:course});
  return !error&&data?data as Criteria:null;
 }catch{return null;}
}
export async function saveCourseCertificateCriteria(course:unknown,value:Criteria){
 if(!certificatesEnabled()||!uuid(course)||!value||!Array.isArray(value.activities)||value.activities.length>30
  ||!value.activities.every(s=>typeof s==='string'&&s.trim().length>=1&&s.trim().length<=200)
  ||!percent(value.attendance)||!percent(value.final)||!Number.isSafeInteger(value.revision)||value.revision<0)return 'invalid';
 try{
  const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
  const {data,error}=await a.client.rpc('save_course_certificate_criteria',{p_course:course,p_activities:value.activities,
   p_attendance:value.attendance,p_final:value.final,p_expected:value.revision});
  return !error&&(data==='updated'||data==='conflict'||data==='locked'||data==='invalid')?data:'unavailable';
 }catch{return 'unavailable';}
}
export async function loadCertificateBatch(batch:unknown,after:unknown=null):Promise<Batch|null>{
 if(!certificatesEnabled()||!uuid(batch)||(after!==null&&!uuid(after)))return null;
 try{
  const a=await privilegedAccount(['educator']);if(!a)return null;
  const {data,error}=await a.client.rpc('educator_certificate_batch',{p_batch:batch,p_after:after});
  return !error&&data?data as Batch:null;
 }catch{return null;}
}
export async function markCertificateActivity(batch:unknown,student:unknown,number:unknown):Promise<boolean>{
 if(!certificatesEnabled()||!uuid(batch)||!uuid(student)||typeof number!=='number'||!Number.isInteger(number)||number<1||number>30)return false;
 try{
  const a=await privilegedAccount(['educator']);if(!a)return false;
  const {data,error}=await a.client.rpc('record_course_activity_completion',{p_batch:batch,p_student:student,p_activity:number});
  return !error&&data===true;
 }catch{return false;}
}
export async function publishCertificateBatch(batch:unknown,assignments:unknown,classes:unknown,exam:unknown,kind:unknown,confirmed:unknown){
 if(!certificatesEnabled()||!uuid(batch)||!ids(assignments)||!ids(classes)||confirmed!==true
  ||!((exam===null&&kind===null)||(uuid(exam)&&(kind==='standard'||kind==='advanced'))))return 'invalid';
 try{
  const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
  const {data,error}=await a.client.rpc('publish_course_certificate_results',{p_batch:batch,p_assignments:assignments,
   p_classes:classes,p_final_exam:exam,p_final_kind:kind});
  return !error&&(data==='published'||data==='invalid'||data==='locked')?data:'unavailable';
 }catch{return 'unavailable';}
}
export async function loadMyCertificateCriteria():Promise<Published[]|null>{
 if(!certificatesEnabled())return null;
 try{
  const a=await currentAccount();
  if(!a||a.profile.role!=='student'||a.profile.status!=='active'||!await validateCurrentDevice())return null;
  const {data,error}=await a.client.rpc('my_published_certificate_criteria');
  return !error&&Array.isArray(data)?data as Published[]:null;
 }catch{return null;}
}
export async function loadStudentCertificates(student:unknown):Promise<Issued[]|null>{
 if(!certificatesEnabled()||!uuid(student))return null;
 try{
  const a=await privilegedAccount(['super_admin']);if(!a)return null;
  const {data,error}=await a.client.rpc('super_admin_course_certificates',{p_student:student});
  return !error&&Array.isArray(data)?data as Issued[]:null;
 }catch{return null;}
}
export async function manageStudentCertificate(id:unknown,action:unknown,reason:unknown){
 if(!certificatesEnabled()||!uuid(id)||(action!=='revoke'&&action!=='reissue')
  ||typeof reason!=='string'||reason.trim().length<10||reason.trim().length>1000)return 'invalid';
 try{
  const a=await privilegedAccount(['super_admin']);if(!a)return 'unavailable';
  const {data,error}=await a.client.rpc('manage_course_certificate',{p_certificate:id,p_action:action,p_reason:reason.trim()});
  return !error&&(data==='revoked'||data==='reissued'||data==='conflict'||data==='invalid')?data:'unavailable';
 }catch{return 'unavailable';}
}
