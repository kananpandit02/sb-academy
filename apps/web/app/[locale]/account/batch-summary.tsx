'use client';
import {useState} from 'react';
import BatchStudents from './batch-students';
import BatchEditor from './batch-editor';
import {loadBatchSummary} from './batch-actions';

const labels={
 en:{load:'Manage batch',loading:'Loading…',occupied:'Enrolled seats',remaining:'Available seats',unlimited:'Unlimited',error:'Enrollment statistics unavailable.'},
 bn:{load:'ব্যাচ পরিচালনা করুন',loading:'লোড হচ্ছে…',occupied:'ভর্তি আসন',remaining:'খালি আসন',unlimited:'সীমাহীন',error:'ভর্তির পরিসংখ্যান উপলব্ধ নয়।'},
 hi:{load:'बैच प्रबंधन',loading:'लोड हो रहा है…',occupied:'नामांकित सीटें',remaining:'उपलब्ध सीटें',unlimited:'असीमित',error:'नामांकन आँकड़े उपलब्ध नहीं हैं।'},
};
export default function BatchSummary({locale,batch,editable}:{locale:keyof typeof labels;batch:{id:string;title:string;capacity:number|null};editable:boolean}){
 const t=labels[locale];
 const [stats,setStats]=useState<Awaited<ReturnType<typeof loadBatchSummary>>>(null);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 async function load(){
  if(busy)return;
  setBusy(true);setFailed(false);
  try{const result=await loadBatchSummary(batch.id);setStats(result);setFailed(result===null);}
  catch{setFailed(true);}finally{setBusy(false);}
 }
 return <>
  {!stats&&<button type="button" disabled={busy} onClick={()=>void load()}>{busy?t.loading:t.load}</button>}
  {failed&&<p role="alert">{t.error}</p>}
  {stats&&<>
   <p>{t.occupied}: {stats.occupied} · {t.remaining}: {stats.remaining??t.unlimited}</p>
   {stats.capacity!==null&&<progress aria-label={t.occupied} max={stats.capacity} value={Math.min(stats.occupied,stats.capacity)}/>}
   <BatchStudents batch={batch.id} locale={locale}/>
   {editable&&<BatchEditor locale={locale} batch={batch}/>}
  </>}
 </>;
}
