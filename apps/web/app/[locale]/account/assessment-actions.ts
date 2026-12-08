'use server';
import {admitCurrentDevice} from '../../../lib/auth/device-session';
import {currentAccount} from '../../../lib/auth/server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {isLocale} from '@sb/i18n';
import {revalidatePath} from 'next/cache';
import {validateQuestionBank} from '../../../lib/learning/question-bank-validation';
export async function assessmentAction(locale:string,kind:string,f:FormData):Promise<boolean>{
 if(!isLocale(locale))return false;
 const managedSeries=process.env.NODE_ENV!=='production'&&process.env.TEST_SERIES_MANAGEMENT_PILOT==='true';
 if(managedSeries&&kind==='series')return false;
 try{
 const student=kind==='start'||kind==='submit'||kind==='autosave'||kind==='expire';
 const a=student?await currentAccount():await privilegedAccount(['educator']);
 if(!a||(student&&a.profile.role!=='student'))return false;
 const s=(k:string)=>String(f.get(k)??'');
 let r;
 if(kind==='bank'){if(s('questions').length>1000000)return false;const bank=validateQuestionBank(JSON.parse(s('questions')));if(!bank.ok)return false;r=await a.client.rpc('save_question_bank',{p_title:s('title'),p_questions:bank.questions});}
 else if(kind==='series')r=await a.client.rpc('create_test_series',{p_batch:s('batch'),p_title:s('title')});
 else if(kind==='create'){
 if(managedSeries&&s('series')){const series=await a.client.from('test_series').select('id,lifecycle,access_model').eq('id',s('series')).eq('batch_id',s('batch')).single();if(series.error||!series.data||!['draft','published'].includes(series.data.lifecycle)||series.data.access_model!=='free')return false;}
 if(s('questions').length>1000000)return false;
 const bank=validateQuestionBank(JSON.parse(s('questions')));if(!bank.ok)return false;
 r=await a.client.rpc('create_assessment',{p_batch:s('batch'),p_series:s('series')||null,p_title:s('title'),p_duration:Number(s('duration')),p_open:new Date(s('open')+'+05:30').toISOString(),p_close:new Date(s('close')+'+05:30').toISOString(),p_questions:bank.questions});
 }else if(kind==='publish'){
 if(managedSeries){
 const accessPilot=process.env.TEST_SCHEDULING_PILOT==='true'&&process.env.TEST_ACCESS_PILOT==='true';
 const test=await a.client.from('assessments').select(accessPilot?'id,batch_id,series_id,published,access_model':'id,batch_id,series_id,published').eq('id',s('id')).single();
 if(test.error||!test.data)return false;
 const row=test.data as unknown as {id:string;batch_id:string;series_id:string|null;published:boolean;access_model?:string};
 if(row.published!==false||(accessPilot&&row.access_model!=='free'))return false;
 if(row.series_id){
 const series=await a.client.from('test_series').select('lifecycle,access_model').eq('id',row.series_id).eq('batch_id',row.batch_id).single();
 if(series.error||!series.data||!['draft','published'].includes(series.data.lifecycle)||series.data.access_model!=='free')return false;
 }
 }
 r=await a.client.rpc('publish_assessment',{p_id:s('id')});
 }
 else if(kind==='start'){
 const assessmentId=s('id');
 if(a.profile.status!=='active'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assessmentId))return false;
 if(!await admitCurrentDevice())return false;
 r=await a.client.rpc('start_assessment',{p_id:assessmentId});
 }
 else if(kind==='expire')r=await a.client.rpc('submit_assessment',{p_attempt:s('id'),p_answers:null});
 else if(kind==='submit'||kind==='autosave'){const answers:Record<string,string>={};for(const [k,v] of f.entries())if(k.startsWith('q:')&&typeof v==='string')answers[k.slice(2)]=v;r=await a.client.rpc(kind==='autosave'?'save_assessment_answers':'submit_assessment',{p_attempt:s('id'),p_answers:answers});}
 else if(kind==='release'){r=await a.client.rpc('release_assessment_results',{p_id:s('id')});revalidatePath('/'+locale+'/account');}
 else if(kind==='grade')r=await a.client.rpc('grade_assessment_answer',{p_attempt:s('id'),p_question:s('question'),p_marks:Number(s('marks'))});
 else return false;
 if(r.error||!r.data)return false;if(kind!=='autosave')revalidatePath('/'+locale+'/account');return true;
 }catch{return false;}
}
