'use server';

import {studentAccount,dashboard} from '../../../lib/v1/student-server';
import {validAnswers,type Attempt,type Rank,type Solution,type Result} from '../../../lib/v1/student';

async function verified(){
 const a=await studentAccount();
 if(!a)throw new Error('Sign in required');
 return a;
}
export async function reloadHome(){return dashboard();}
export async function trackClick(eventKey:string){
 try{
  const a=await studentAccount();
  if(!a)return false;
  const clean=String(eventKey||'').trim().toLowerCase().slice(0,80);
  if(!clean)return false;
  const {error}=await a.client.rpc('sb_v1_track_click',{p_event_key:clean,p_platform:'web'});
  return !error;
 }catch{return false;}
}
export async function checkIn(){
 const a=await studentAccount();
 if(!a)return false;
 const result=await a.client.rpc('sb_v1_presence');
 return result.error?null:result.data===true;
}
export async function begin(test:string):Promise<Attempt|null>{
 const {client}=await verified();
 const {data,error}=await client.rpc('sb_v1_start_attempt',{p_test_id:test});
 return error?null:data;
}
export async function finish(id:string,answers:Record<string,number>):Promise<Result|null>{
 if(!validAnswers(answers))return null;
 const {client,user}=await verified();
 const {error}=await client.rpc('sb_v1_submit_attempt',{p_attempt_id:id,p_answers:answers});
 if(error)return null;
 const res=await client.from('sb_v1_attempts').select('id,test_id,score,correct_count,wrong_count,skipped_count,duration_seconds')
   .eq('id',id).eq('student_id',user.id).eq('status','submitted').single();
 return res.data;
}
export async function solutions(attempt:string):Promise<Solution[]>{
 const {client}=await verified();
 const res=await client.rpc('sb_v1_review',{p_attempt:attempt});
 if(res.error) throw new Error('Could not load review');
 return res.data??[];
}
export async function ranks(test:string):Promise<Rank[]>{
 const {client,user}=await verified();
 const {data,error}=await client.rpc('sb_v1_get_test_leaderboard',{p_test_id:test,p_limit:100});
 if(error) throw new Error('Leaderboard unavailable');
 return (data??[]).map((r:Omit<Rank,'mine'>&{student_id:string})=>({
   rank:r.rank,display_name:r.display_name,score:r.score,duration_seconds:r.duration_seconds,mine:r.student_id===user.id
 }));
}
export async function bookmark(question:string,remove:boolean){
 const {client,user}=await verified();
 const db=client.from('sb_v1_question_bookmarks');
 const result=remove?await db.delete().eq('question_id',question).eq('student_id',user.id)
    :await db.insert({student_id:user.id,question_id:question});
 return !result.error || (!remove && result.error.code==='23505');
}
export async function help(category:string,message:string){
 if(!['Exam','Payment','Account','Other'].includes(category)||!message.trim()||message.length>2000)return false;
 const {client,user}=await verified();
 const result=await client.from('sb_v1_support_tickets').insert({student_id:user.id,category,message:message.trim()});
 return !result.error;
}
export async function submitProof(form:FormData){
 const {client,user}=await verified();
 const id=String(form.get('id')),utr=String(form.get('utr')).trim(),file=form.get('proof');
 if(!/^[0-9]{12}$/.test(utr)||!(file instanceof File)||file.size<8||file.size>850000)return 'invalid';
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=bytes.join(',')==='137,80,78,71,13,10,26,10';
 if(!jpeg&&!png)return 'invalid';
 const {data:s}=await client.from('sb_v1_test_series').select('price_inr').eq('id',id).eq('access_type','paid').eq('is_published',true).single();
 const {data:payee}=await client.from('sb_v1_payment_settings').select('upi_id').eq('id',1).single();
 if(!s?.price_inr||String(s.price_inr)!==form.get('price')||!payee?.upi_id||payee.upi_id!==form.get('upi'))return 'changed';
 const path=user.id+'/'+crypto.randomUUID()+(jpeg?'.jpg':'.png');
 const uploaded=await client.storage.from('payment-proofs').upload(path,await file.arrayBuffer(),{contentType:jpeg?'image/jpeg':'image/png'});
 if(uploaded.error)return 'upload';
 const {error}=await client.from('sb_v1_payment_submissions').insert({
   student_id:user.id,series_id:id,amount_inr:s.price_inr,utr_number:utr,screenshot_path:path
 });
 return !error?'saved':error.code==='23505'?'duplicate':'failed';
}
