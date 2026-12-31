'use client';
import {useState} from 'react';
import {ArrowLeft,UserPlus,UsersRound,Mail} from 'lucide-react';
import type {Locale} from '@sb/i18n';
import {manageTeam} from './actions';
import './team.css';

type Member={id:string;name:string;email:string;status:'active'|'invited'|'disabled'|'expired'};
type Op='invite'|'disable'|'enable'|'remove';
const words={
 en:['Manage admins','Invite an active Academy account using its verified email.','Email address','Invite admin','Active','Invited','Disabled','Expired','Disable','Enable','Remove','Cancel','Confirm','Preview only · Sample data resets on refresh. No emails are sent.','No other admins','Check the account and your permissions. Refresh and retry.','Invitation ready. It expires in 7 days.','Admin access updated.','Email invitation','Simulate acceptance','Only admin access will change.'],
 bn:['অ্যাডমিন ম্যানেজ করুন','সক্রিয় অ্যাকাডেমি অ্যাকাউন্টের যাচাই করা ইমেল দিয়ে আমন্ত্রণ জানান।','ইমেল ঠিকানা','আমন্ত্রণ জানান','সক্রিয়','আমন্ত্রিত','বন্ধ','মেয়াদ শেষ','বন্ধ করুন','চালু করুন','সরান','বাতিল','নিশ্চিত করুন','শুধু প্রিভিউ · রিফ্রেশ করলে নমুনা ডেটা ফিরে আসবে। কোনো ইমেল যাবে না।','আর কোনো অ্যাডমিন নেই','অ্যাকাউন্ট ও অনুমতি যাচাই করে আবার চেষ্টা করুন।','আমন্ত্রণ তৈরি হয়েছে। মেয়াদ ৭ দিন।','অ্যাডমিন অ্যাক্সেস আপডেট হয়েছে।','ইমেলে পাঠান','গ্রহণ করে দেখুন','শুধু অ্যাডমিন অ্যাক্সেস বদলাবে।'],
 hi:['एडमिन प्रबंधन','सक्रिय अकादमी खाते के सत्यापित ईमेल पर आमंत्रण दें।','ईमेल पता','आमंत्रित करें','सक्रिय','आमंत्रित','बंद','समाप्त','बंद करें','चालू करें','हटाएँ','रद्द करें','पुष्टि करें','केवल प्रीव्यू · रीफ़्रेश करने पर नमूना डेटा वापस आएगा। ईमेल नहीं भेजा जाएगा।','कोई अन्य एडमिन नहीं','खाता और अनुमति जाँचें। फिर प्रयास करें।','आमंत्रण तैयार है। 7 दिन तक मान्य है।','एडमिन पहुँच बदल गई।','ईमेल भेजें','स्वीकार करके देखें','केवल एडमिन पहुँच बदलेगी।']
};
export default function Team({initial,locale,demo=false,origin=""}:{initial:Member[];locale:Locale;demo?:boolean;origin?:string}){
 const [rows,setRows]=useState(initial),[email,setEmail]=useState(''),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(''),[confirm,setConfirm]=useState<{op:Op;id:string}|null>(null);
 const t=words[locale],verbs={invite:t[3],disable:t[8],enable:t[9],remove:t[10]};
 const status={active:t[4],invited:t[5],disabled:t[6],expired:t[7]};
 function simulate(op:Op,value:string):Member[]|null{
  if(op==='invite'){
   if(rows.some(r=>r.email===value))return null;
   return [...rows,{id:crypto.randomUUID(),name:'',email:value,status:'invited'}];
  }
  if(op==='remove')return rows.filter(r=>r.id!==value);
  return rows.map(r=>r.id===value?{...r,status:op==='disable'?'disabled':'active'}:r);
 }
 async function run(op:Op,value:string){
  if(busy)return;
  setBusy(true);setMessage('');
  try{
   const result=demo?simulate(op,value):await manageTeam(op,value);
   if(!result){setMessage(t[15]);return;}
   setRows(result);setMessage(t[op==='invite'?16:17]);
   if(op==='invite')setEmail('');
  }catch{setMessage(t[15]);}finally{setConfirm(null);setBusy(false);}
 }
 return <main className="sb-team" id="main"><div>
  <a href={'/'+locale+(demo?'':'/admin-v1')}><ArrowLeft size={16}/> SΣB Academy</a>
  <h1><UsersRound/>{t[0]}</h1>
  {demo&&<p className="team-preview">{t[13]}</p>}
  <section><p>{t[1]}</p>
   <form onSubmit={e=>{e.preventDefault();void run('invite',email.trim().toLowerCase());}}>
    <input aria-label={t[2]} placeholder={t[2]} type="email" maxLength={254} required disabled={busy} value={email} onChange={e=>setEmail(e.target.value)}/>
    <button className="team-primary" disabled={busy}><UserPlus size={18}/>{t[3]}</button>
   </form>
   <p role="status">{message}</p>
  </section>
  {!rows.length&&<p>{t[14]}</p>}
  {rows.map(r=><article key={r.id}>
   <div><strong>{r.name||r.email}</strong>{r.name&&<small>{r.email}</small>}<span data-status={r.status}>{status[r.status]}</span></div>
   <div className="team-actions">
    {confirm?.id===r.id?<><p>{verbs[confirm.op]}? {t[20]}</p>
     <button disabled={busy} onClick={()=>setConfirm(null)}>{t[11]}</button>
     <button className="team-primary" disabled={busy} onClick={()=>run(confirm.op,r.id)}>{t[12]}</button>
    </>:<>
     {r.status==='invited'&&(demo?<button onClick={()=>run('enable',r.id)}>{t[19]}</button>:
      <a href={'mailto:'+encodeURIComponent(r.email)+'?subject=SB%20Academy%20admin%20invitation&body='+encodeURIComponent('Sign in to your invited Academy account and verify MFA to accept within 7 days. '+origin+'/'+locale+'/admin-v1/login')}><Mail size={15}/>{t[18]}</a>)}
     {(r.status==='active'||r.status==='disabled')&&<button disabled={busy} onClick={()=>setConfirm({op:r.status==='active'?'disable':'enable',id:r.id})}>{r.status==='active'?t[8]:t[9]}</button>}
     <button className="team-remove" disabled={busy} onClick={()=>setConfirm({op:'remove',id:r.id})}>{t[10]}</button>
    </>}
   </div>
  </article>)}
 </div></main>;
}
