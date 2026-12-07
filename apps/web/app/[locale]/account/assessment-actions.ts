'use server';
import {currentAccount} from '../../../lib/auth/server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
import {validateQuestionBank} from '../../../lib/learning/question-bank-validation';
export async function assessmentAction(locale:string,kind:string,f:FormData):Promise<boolean>{
 if(!isLocale(locale))return false;
 try{
 const student=kind==='start'||kind==='submit'||kind==='autosave'||kind==='expire';
 const a=student?await currentAccount():await privilegedAccount(['educator']);
 if(!a||(student&&a.profile.role!=='student'))return false;
 const s=(k:string)=>String(f.get(k)??'');
 let r;
 if(kind==='bank'){if(s('questions').length>1000000)return false;const bank=validateQuestionBank(JSON.parse(s('questions')));if(!bank.ok)return false;r=await a.client.rpc('save_question_bank',{p_title:s('title'),p_questions:bank.questions});}
 else if(kind==='series')r=await a.client.rpc('create_test_series',{p_batch:s('batch'),p_title:s('title')});
 else if(kind==='create'){
 if(s('questions').length>1000000)return false;
 const bank=validateQuestionBank(JSON.parse(s('questions')));if(!bank.ok)return false;
 r=await a.client.rpc('create_assessment',{p_batch:s('batch'),p_series:s('series')||null,p_title:s('title'),p_duration:Number(s('duration')),p_open:new Date(s('open')+'+05:30').toISOString(),p_close:new Date(s('close')+'+05:30').toISOString(),p_questions:bank.questions});
 }else if(kind==='publish')r=await a.client.rpc('publish_assessment',{p_id:s('id')});
 else if(kind==='start')r=await a.client.rpc('start_assessment',{p_id:s('id')});
 else if(kind==='expire')r=await a.client.rpc('submit_assessment',{p_attempt:s('id'),p_answers:null});
 else if(kind==='submit'||kind==='autosave'){const answers:Record<string,string>={};for(const [k,v] of f.entries())if(k.startsWith('q:')&&typeof v==='string')answers[k.slice(2)]=v;r=await a.client.rpc(kind==='autosave'?'save_assessment_answers':'submit_assessment',{p_attempt:s('id'),p_answers:answers});}
 else if(kind==='release'){r=await a.client.rpc('release_assessment_results',{p_id:s('id')});revalidatePath('/'+locale+'/account');}
 else if(kind==='grade')r=await a.client.rpc('grade_assessment_answer',{p_attempt:s('id'),p_question:s('question'),p_marks:Number(s('marks'))});
 else return false;
 if(r.error||!r.data)return false;if(kind!=='autosave')revalidatePath('/'+locale+'/account');return true;
 }catch{return false;}
}
