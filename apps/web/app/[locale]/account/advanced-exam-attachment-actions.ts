'use server';
import {scanExamContent} from '../../../lib/learning/exam-content-scan';
import {detectExamFile} from '../../../lib/learning/exam-file-validation';
import {currentAccount} from '../../../lib/auth/server';
import {readDeviceCredential} from '../../../lib/auth/device-credential';
import {trustedAuthBackend} from '../../../lib/auth/otp-server';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const flags=['ADVANCED_QUESTION_PILOT','TEST_SERIES_MANAGEMENT_PILOT','ADVANCED_EXAM_PILOT','ADVANCED_STUDENT_EXAM_PILOT','AUTH_DEVICE_MANAGEMENT_PILOT','ADVANCED_EXAM_ATTACHMENT_PILOT'];
type Result={status:'ready'|'discarded';revision:number;id:string}|{status:'conflict';revision:number}|{status:'invalid'|'pending'|'quota'|'expired'|'unavailable'|'scan_required'};
async function context(){
 if(process.env.NODE_ENV==='production'||!flags.every(k=>process.env[k]==='true'))return null;
 const account=await currentAccount();if(!account||account.profile.role!=='student'||account.profile.status!=='active')return null;
 const {data,error}=await account.client.auth.getClaims();const claims=data?.claims;
 if(error||!claims||claims.sub!==account.user.id||!uuid(claims.session_id))return null;
 const digest=await readDeviceCredential();if(!digest)return null;
 const backend=trustedAuthBackend(),identity={p_user:account.user.id,p_session:claims.session_id,p_digest:digest};
 const validated=await backend.rpc('sb_validate_device',identity);
 return !validated.error&&validated.data===true?{backend,identity}:null;
}
function result(data:unknown,id:string,expected:'ready'|'discarded'):Result{
 if(!data||typeof data!=='object')return {status:'unavailable'};
 const d=data as Record<string,unknown>;
 if(d.status===expected&&revision(d.revision))return {status:expected,revision:d.revision,id};
 if(d.status==='conflict'&&revision(d.revision))return {status:'conflict',revision:d.revision};
 if(d.status==='invalid'||d.status==='pending'||d.status==='quota'||d.status==='expired')return {status:d.status};
 return {status:'unavailable'};
}
// Never promote or upload unscanned bytes. A scanner integration is a release blocker.
// This function is deliberately fail-closed until an approved scanner is implemented.
async function contentScan(bytes:Uint8Array,mime:string):Promise<boolean>{return scanExamContent(bytes,mime);}
export async function uploadAdvancedExamAttachment(attempt:unknown,question:unknown,rev:unknown,replace:unknown,form:FormData):Promise<Result>{
 if(!uuid(attempt)||!uuid(question)||!revision(rev)||(replace!==null&&!uuid(replace))||!(form instanceof FormData))return {status:'invalid'};
 try{
 const c=await context();if(!c)return {status:'unavailable'};
 const file=form.get('file');if(!(file instanceof File)||file.size<12||file.size>2097152)return {status:'invalid'};
 const bytes=new Uint8Array(await file.arrayBuffer()),kind=detectExamFile(bytes);
 if(!kind||file.type!==kind.mime)return {status:'invalid'};
 if(!await contentScan(bytes,kind.mime))return {status:'scan_required'};
 const {backend,identity}=c;
 const reserved=await backend.rpc('sb_reserve_exam_attachment',{...identity,p_attempt:attempt,p_question:question,p_format:kind.format,p_bytes:bytes.length,p_revision:rev,p_replace:replace});
 if(reserved.error)return {status:'unavailable'};
 const r=reserved.data;if(r?.status!=='reserved')return result(r,'','ready');
 if(!uuid(r.id)||r.path!==attempt+'/'+question+'/'+r.id+'.'+kind.format)return {status:'unavailable'};
 const uploaded=await backend.storage.from('advanced-exam-answers').upload(r.path,bytes,{contentType:kind.mime,upsert:false,cacheControl:'0'});
 // Never treat a duplicate path as proof that the same bytes were uploaded.
 if(uploaded.error)return {status:'pending'};
 const finished=await backend.rpc('sb_finish_exam_attachment',{...identity,p_attempt:attempt,p_attachment:r.id,p_revision:rev});
 return finished.error?{status:'unavailable'}:result(finished.data,r.id,'ready');
 }catch{return {status:'unavailable'};}
}
export async function discardAdvancedExamAttachment(attempt:unknown,id:unknown,rev:unknown,confirmed:unknown):Promise<Result>{
 if(!uuid(attempt)||!uuid(id)||!revision(rev)||confirmed!==true)return {status:'invalid'};
 try{const c=await context();if(!c)return {status:'unavailable'};
 const {data,error}=await c.backend.rpc('sb_discard_exam_attachment',{...c.identity,p_attempt:attempt,p_attachment:id,p_revision:rev});
 return error?{status:'unavailable'}:result(data,id,'discarded');
 }catch{return {status:'unavailable'};}
}

export async function listAdvancedExamAttachments(attempt:unknown):Promise<{id:string;question_id:string;format:string;byte_size:number;ready:boolean}[]|null>{
 if(!uuid(attempt))return null;
 try{const c=await context();if(!c)return null;const {data,error}=await c.backend.rpc('sb_list_exam_attachments',{...c.identity,p_attempt:attempt});
 if(error||!Array.isArray(data)||data.length>10)return null;
 if(!data.every(r=>uuid(r.id)&&uuid(r.question_id)&&['pdf','jpg','png'].includes(r.format)&&Number.isInteger(r.byte_size)&&r.byte_size>=12&&r.byte_size<=2097152&&typeof r.ready==='boolean'))return null;
 return data.map(r=>({id:r.id,question_id:r.question_id,format:r.format,byte_size:r.byte_size,ready:r.ready}));
 }catch{return null;}
}
