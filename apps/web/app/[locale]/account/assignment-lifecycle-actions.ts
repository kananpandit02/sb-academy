'use server';
import {assignmentLifecycleEnabled} from '../../../lib/learning/assignment-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function deadline(v:unknown):string|null{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return null;
 const ms=Date.parse(v+'+05:30');if(!Number.isFinite(ms)||ms<=Date.now())return null;
 if(new Date(ms+19800000).toISOString().slice(0,16)!==v)return null;
 return new Date(ms).toISOString();
}
function fields(form:FormData){
 const title=form.get('title'),instructions=form.get('instructions'),due=deadline(form.get('due')),raw=form.get('max');
 if(typeof title!=='string'||!title.trim()||title.length>200||typeof instructions!=='string'||!instructions.trim()||instructions.length>10000||!due||typeof raw!=='string'||!/^\d{1,4}$/.test(raw)||Number(raw)<1||Number(raw)>1000)return null;
 return {p_title:title.trim(),p_instructions:instructions.trim(),p_due:due,p_max:Number(raw)};
}
export async function createAssignmentDraft(locale:string,form:FormData):Promise<boolean>{
 if(!assignmentLifecycleEnabled()||!isLocale(locale))return false;
 const batch=form.get('batch'),v=fields(form);if(!uuid(batch)||!v)return false;
 try{const a=await privilegedAccount(['educator']);if(!a)return false;const {data,error}=await a.client.rpc('create_assignment_draft',{p_batch:batch,...v});if(error||!uuid(data))return false;revalidatePath('/'+locale+'/account');return true;}catch{return false;}
}
export async function manageAssignment(locale:string,form:FormData):Promise<string>{
 if(!assignmentLifecycleEnabled()||!isLocale(locale))return 'unavailable';
 const id=form.get('id'),revision=form.get('revision'),action=form.get('action');
 if(!uuid(id)||typeof revision!=='string'||!/^\d{1,10}$/.test(revision)||Number(revision)>=2147483647||typeof action!=='string'||!['edit','extend','publish','unpublish','archive'].includes(action))return 'invalid';
 const args={p_id:id,p_revision:Number(revision),p_action:action};
 let extra={};
 if(action==='edit'){const v=fields(form);if(!v)return 'invalid';extra=v;}
 else if(action==='extend'){const due=deadline(form.get('due'));if(!due)return 'invalid';extra={p_due:due};}
 else if(form.get('confirm')!=='yes')return 'invalid';
 try{const a=await privilegedAccount(['educator']);if(!a)return 'unavailable';const {data,error}=await a.client.rpc('manage_assignment',{...args,...extra});if(error||typeof data!=='string'||!['updated','invalid','conflict','unavailable'].includes(data))return 'unavailable';if(data==='updated')revalidatePath('/'+locale+'/account');return data;}catch{return 'unavailable';}
}
