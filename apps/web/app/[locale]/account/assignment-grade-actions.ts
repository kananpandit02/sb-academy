'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.ASSIGNMENT_LIFECYCLE_PILOT==='true'&&process.env.ASSIGNMENT_GRADE_PILOT==='true';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
type Draft={student_id:string;marks:number;feedback:string;revision:number};
export async function loadAssignmentGrades(id:unknown,after:unknown=null):Promise<{rows:Draft[];next:string|null}|null>{
 if(!enabled()||!uuid(id)||(after!==null&&!uuid(after)))return null;
 try{const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('assignment_grade_drafts',{p_assignment:id,p_after:after});
 if(error||!Array.isArray(data)||data.length>51)return null;
 if(!data.every(d=>d&&uuid(d.student_id)&&integer(d.marks,0,1000)&&typeof d.feedback==='string'&&d.feedback.length<=5000&&integer(d.revision,1,2147483647)))return null;
 const normalizedIds=data.map(d=>String(d.student_id).toLowerCase());
 if(new Set(normalizedIds).size!==normalizedIds.length||(typeof after==='string'&&normalizedIds.includes(after.toLowerCase())))return null;
 const rows=data.slice(0,50).map(d=>({student_id:d.student_id,marks:d.marks,feedback:d.feedback,revision:d.revision}));
 return {rows,next:data.length===51?rows[49].student_id:null};
 }catch{return null;}
}
export async function saveAssignmentGrade(locale:string,id:unknown,student:unknown,marks:unknown,feedback:unknown,revision:unknown):Promise<string>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||!uuid(student)||!integer(marks,0,1000)||typeof feedback!=='string'||feedback.length>5000||!integer(revision,0,2147483646))return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('save_assignment_grade_draft',{p_assignment:id,p_student:student,p_marks:marks,p_feedback:feedback,p_revision:revision});
 if(error||typeof data!=='string'||!['updated','conflict','invalid','unavailable'].includes(data))return 'unavailable';
 if(data==='updated')revalidatePath('/'+locale+'/account');return data;
 }catch{return 'unavailable';}
}
export async function publishAssignmentGrades(locale:string,id:unknown,selection:unknown,confirmed:unknown):Promise<string>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||confirmed!==true||!Array.isArray(selection)||selection.length<1||selection.length>100)return 'invalid';
 if(!selection.every(s=>s&&uuid(s.student_id)&&integer(s.revision,1,2147483647)))return 'invalid';
 const ids=selection.map(s=>String(s.student_id).toLowerCase());if(new Set(ids).size!==ids.length)return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';
 const {data,error}=await a.client.rpc('publish_assignment_grades',{p_assignment:id,p_students:ids,p_revisions:selection.map(s=>s.revision)});
 if(error)return error.code==='40001'?'conflict':'unavailable';if(data!==selection.length)return 'unavailable';
 revalidatePath('/'+locale+'/account');return 'published';
 }catch{return 'unavailable';}
}
