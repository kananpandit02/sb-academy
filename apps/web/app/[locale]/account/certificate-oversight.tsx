'use client';
import {useState,type FormEvent} from 'react';
import {type Locale} from '@sb/i18n';
import {loadStudentCertificates,manageStudentCertificate} from './certificate-actions';

const copies={
 en:{title:'Course certificates',show:'Find certificates',revoke:'Revoke certificate',reissue:'Reissue certificate',reason:'Reason for change',cancel:'Cancel',revoked:'Certificate revoked.',reissued:'New certificate issued.',conflict:'The certificate has changed. Reload the list.',invalid:'Enter a reason of at least 10 characters.',unavailable:'Certificates are temporarily unavailable.',empty:'No course certificates.'},
 bn:{title:'কোর্সের শংসাপত্র',show:'শংসাপত্র খুঁজুন',revoke:'শংসাপত্র বাতিল করুন',reissue:'নতুন শংসাপত্র প্রদান করুন',reason:'পরিবর্তনের কারণ',cancel:'বাতিল',revoked:'শংসাপত্র বাতিল হয়েছে।',reissued:'নতুন শংসাপত্র প্রদান করা হয়েছে।',conflict:'শংসাপত্র বদলেছে। তালিকাটি আবার লোড করুন।',invalid:'কমপক্ষে ১০ অক্ষরের কারণ লিখুন।',unavailable:'শংসাপত্র সাময়িকভাবে অনুপলব্ধ।',empty:'কোনো কোর্স শংসাপত্র নেই।'},
 hi:{title:'पाठ्यक्रम प्रमाणपत्र',show:'प्रमाणपत्र खोजें',revoke:'प्रमाणपत्र रद्द करें',reissue:'नया प्रमाणपत्र जारी करें',reason:'बदलाव का कारण',cancel:'रद्द करें',revoked:'प्रमाणपत्र रद्द किया गया।',reissued:'नया प्रमाणपत्र जारी किया गया।',conflict:'प्रमाणपत्र बदल गया। सूची फिर से लोड करें।',invalid:'कम से कम 10 अक्षरों का कारण दर्ज करें।',unavailable:'प्रमाणपत्र अस्थायी रूप से उपलब्ध नहीं हैं।',empty:'कोई पाठ्यक्रम प्रमाणपत्र नहीं है।'},
};
export default function CertificateOversight({student,locale}:{student:string;locale:Locale}){
 const t=copies[locale];
 const [records,setRecords]=useState<Awaited<ReturnType<typeof loadStudentCertificates>>>(null);
 const [busy,setBusy]=useState(false);
 const [pending,setPending]=useState<{id:string;action:'revoke'|'reissue'}|null>(null);
 const [status,setStatus]=useState<null|'revoked'|'reissued'|'conflict'|'invalid'|'unavailable'>(null);
 async function load(){
  setBusy(true);setStatus(null);setPending(null);
  try{const result=await loadStudentCertificates(student);setRecords(result);if(!result)setStatus('unavailable');}
  catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!pending||busy)return;
  const reason=new FormData(event.currentTarget).get('reason');
  setBusy(true);
  try{
   const result=await manageStudentCertificate(pending.id,pending.action,reason);
   setStatus(result);
   if(result==='revoked'||result==='reissued'){
    setPending(null);setRecords(await loadStudentCertificates(student));
   }
   if(result==='conflict')setPending(null);
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 return <section aria-label={t.title}>
  <h4>{t.title}</h4><button type="button" disabled={busy} onClick={()=>void load()}>{t.show}</button>
  {records&&(records.length?<ul>{records.map(c=><li key={c.id}>
   <p>{c.resource_title} · {c.id}</p>
   {pending?.id!==c.id&&<button type="button" disabled={busy} onClick={()=>{setPending({id:c.id,action:c.revoked_at?'reissue':'revoke'});setStatus(null);}}>{c.revoked_at?t.reissue:t.revoke}</button>}
   {pending?.id===c.id&&<form className="auth-form" onSubmit={submit}>
    <label>{t.reason}<textarea name="reason" required minLength={10} maxLength={1000} disabled={busy}/></label>
    <button type="submit" disabled={busy}>{t[pending.action]}</button>
    <button type="button" disabled={busy} onClick={()=>setPending(null)}>{t.cancel}</button>
   </form>}
  </li>)}</ul>:<p>{t.empty}</p>)}
  {status&&<p role={status==='revoked'||status==='reissued'?'status':'alert'}>{t[status]}</p>}
 </section>;
}
