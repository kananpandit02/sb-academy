'use server';
import {currentAccount} from '../../../lib/auth/server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function assignmentAction(locale:string,kind:string,form:FormData):Promise<boolean>{
 if(!isLocale(locale))return false;
 if(kind==='grade'&&process.env.NODE_ENV!=='production'&&process.env.ASSIGNMENT_LIFECYCLE_PILOT==='true'&&process.env.ASSIGNMENT_GRADE_PILOT==='true')return false;
 try{
 const a=kind==='submit'?await currentAccount():await privilegedAccount(['educator']);
 if(!a)return false;
 let result;
 const id=form.get('assignment');
 if(kind==='create'){
 const batch=form.get('batch'),title=form.get('title'),instructions=form.get('instructions'),due=form.get('due'),max=form.get('max');
 if(!uuid(batch)||typeof title!=='string'||typeof instructions!=='string'||typeof due!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(due)||typeof max!=='string'||!/^\d+$/.test(max))return false;
 result=await a.client.rpc('create_assignment',{p_batch:batch,p_title:title,p_instructions:instructions,p_due:new Date(due+'+05:30').toISOString(),p_max:Number(max)});
 }else if(kind==='submit'){
 const answer=form.get('answer');if(a.profile.role!=='student'||!uuid(id)||typeof answer!=='string')return false;
 result=await a.client.rpc('submit_assignment',{p_assignment:id,p_answer:answer});
 }else if(kind==='grade'){
 const student=form.get('student'),marks=form.get('marks'),feedback=form.get('feedback');
 if(!uuid(id)||!uuid(student)||typeof marks!=='string'||!/^\d+$/.test(marks)||typeof feedback!=='string')return false;
 result=await a.client.rpc('grade_assignment',{p_assignment:id,p_student:student,p_marks:Number(marks),p_feedback:feedback});
 }else return false;
 if(result.error||!result.data)return false;
 revalidatePath('/'+locale+'/account');return true;
 }catch{return false;}
}
