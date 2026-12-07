'use server';
import {currentAccount} from '../../../lib/auth/server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const enabled=()=>process.env.NODE_ENV!=='production'&&process.env.ASSIGNMENT_LIFECYCLE_PILOT==='true'&&process.env.ASSIGNMENT_DOCUMENT_PILOT==='true';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function validPath(path:unknown,id:string,student:string):path is string{
 if(typeof path!=='string')return false;
 const parts=path.split('/');if(parts.length!==3||parts[0]!==id||parts[1]!==student)return false;
 const file=parts[2].split('.');return file.length===2&&uuid(file[0])&&['pdf','jpg','png'].includes(file[1]);
}
export async function reserveAssignmentDocument(id:unknown,format:unknown):Promise<string|null>{
 if(!enabled()||!uuid(id)||typeof format!=='string'||!['pdf','jpg','png'].includes(format))return null;
 try{const a=await currentAccount();if(!a||a.profile.status!=='active'||a.profile.role!=='student')return null;
 const {data,error}=await a.client.rpc('reserve_assignment_attachment',{p_assignment:id,p_format:format});
 return !error&&validPath(data,id,a.user.id)&&data.endsWith('.'+format)?data:null;
 }catch{return null;}
}
export async function finishAssignmentDocument(locale:string,id:unknown,path:unknown,answer:unknown):Promise<boolean>{
 if(!enabled()||!isLocale(locale)||!uuid(id)||typeof answer!=='string'||answer.length>20000)return false;
 try{const a=await currentAccount();if(!a||a.profile.status!=='active'||a.profile.role!=='student'||!validPath(path,id,a.user.id))return false;
 const {data,error}=await a.client.rpc('submit_assignment_document',{p_assignment:id,p_path:path,p_answer:answer.trim()});
 if(error||data!==true)return false;revalidatePath('/'+locale+'/account');return true;
 }catch{return false;}
}
export async function assignmentDocumentDownload(id:unknown,student:unknown):Promise<string|null>{
 if(!enabled()||!uuid(id)||!uuid(student))return null;
 try{let a=await currentAccount();if(!a||a.profile.status!=='active')return null;
 if(a.profile.role==='educator'){a=await privilegedAccount(['educator']);if(!a)return null;}
 else if(a.profile.role!=='student'||a.user.id!==student)return null;
 const {data,error}=await a.client.from('assignment_attachments').select('object_path').eq('assignment_id',id).eq('student_id',student).not('finalized_at','is',null).single();
 if(error||!data||!validPath(data.object_path,id,student))return null;
 const signed=await a.client.storage.from('assignment-answers').createSignedUrl(data.object_path,60,{download:true});
 return signed.error?null:signed.data?.signedUrl??null;
 }catch{return null;}
}
