'use client';
import {useState,type FormEvent} from 'react';
import {type Locale} from '@sb/i18n';
import {loadCourseCertificateCriteria,saveCourseCertificateCriteria} from './certificate-actions';

const labels={
 en:{title:'Certificate criteria',activities:'Required learning activities, one per line',attendance:'Minimum attendance (%)',final:'Minimum final exam mark (%)',note:'Leave a percentage blank when that requirement does not apply. All listed activities and mandatory assignments must be complete. Criteria lock when the course is published.',save:'Save criteria',updated:'Certificate criteria saved.',locked:'Course criteria are already published.',invalid:'Check the activities and percentages.',conflict:'Criteria changed. Reload before saving.',unavailable:'Certificate criteria are temporarily unavailable.'},
 bn:{title:'শংসাপত্রের মানদণ্ড',activities:'বাধ্যতামূলক শিক্ষামূলক কাজ, প্রতি লাইনে একটি',attendance:'ন্যূনতম উপস্থিতি (%)',final:'চূড়ান্ত পরীক্ষার ন্যূনতম নম্বর (%)',note:'প্রযোজ্য না হলে শতাংশের ঘর ফাঁকা রাখুন। তালিকাভুক্ত সব কাজ ও বাধ্যতামূলক অ্যাসাইনমেন্ট সম্পন্ন করতে হবে। কোর্স প্রকাশের পর মানদণ্ড স্থির হবে।',save:'মানদণ্ড সংরক্ষণ করুন',updated:'মানদণ্ড সংরক্ষিত।',locked:'কোর্সের মানদণ্ড প্রকাশিত হয়েছে।',invalid:'কাজ ও শতাংশ যাচাই করুন।',conflict:'মানদণ্ড বদলেছে। আবার লোড করুন।',unavailable:'মানদণ্ড সাময়িকভাবে অনুপলব্ধ।'},
 hi:{title:'प्रमाणपत्र मानदंड',activities:'अनिवार्य शिक्षण गतिविधियाँ, हर पंक्ति में एक',attendance:'न्यूनतम उपस्थिति (%)',final:'अंतिम परीक्षा में न्यूनतम अंक (%)',note:'लागू न होने पर प्रतिशत खाली छोड़ें। सूचीबद्ध गतिविधियाँ और सभी अनिवार्य असाइनमेंट पूरे करें। पाठ्यक्रम प्रकाशित होने पर मानदंड स्थिर हो जाते हैं।',save:'मानदंड सहेजें',updated:'मानदंड सहेजे गए।',locked:'पाठ्यक्रम के मानदंड प्रकाशित हो चुके हैं।',invalid:'गतिविधियाँ और प्रतिशत जाँचें।',conflict:'मानदंड बदल गए। फिर से लोड करें।',unavailable:'मानदंड अस्थायी रूप से उपलब्ध नहीं हैं।'},
};
export default function CourseCertificateCriteria({course,locale}:{course:string;locale:Locale}){
 const t=labels[locale];
 const [record,setRecord]=useState<Awaited<ReturnType<typeof loadCourseCertificateCriteria>>>(null);
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState<null|'updated'|'locked'|'invalid'|'conflict'|'unavailable'>(null);
 async function load(){
  setBusy(true);setStatus(null);
  try{const result=await loadCourseCertificateCriteria(course);setRecord(result);if(!result)setStatus('unavailable');}
  catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!record||busy)return;
  const form=new FormData(event.currentTarget);
  const activities=String(form.get('activities')??'').split('\n').map(s=>s.trim()).filter(Boolean);
  const attendance=form.get('attendance'),final=form.get('final');
  const values={activities,attendance:attendance===''?null:Number(attendance),final:final===''?null:Number(final),revision:record.revision};
  setBusy(true);
  try{
   const result=await saveCourseCertificateCriteria(course,values);
   setStatus(result);
   if(result==='updated')setRecord({...values,revision:record.revision+1});
   if(result==='conflict'||result==='locked')setRecord(null);
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 return <section className="info-panel">
  {!record&&<button type="button" disabled={busy} onClick={()=>void load()}>{t.title}</button>}
  {record&&<form className="auth-form" onSubmit={save}>
   <h4>{t.title}</h4><p className="note">{t.note}</p>
   <label>{t.activities}<textarea name="activities" rows={4} maxLength={6030} defaultValue={record.activities.join('\n')} disabled={busy}/></label>
   <label>{t.attendance}<input name="attendance" type="number" min={1} max={100} defaultValue={record.attendance??''} disabled={busy}/></label>
   <label>{t.final}<input name="final" type="number" min={1} max={100} defaultValue={record.final??''} disabled={busy}/></label>
   <button type="submit" disabled={busy}>{t.save}</button>
  </form>}
  {status&&<p role={status==='updated'?'status':'alert'}>{t[status]}</p>}
 </section>;
}
