'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import ActionButton from '../../../components/action-button';
import {saveBatch} from './batch-actions';
const labels={en:{edit:'Edit batch',title:'Batch name',capacity:'Capacity (blank for unlimited)',save:'Save batch',busy:'Saving…',updated:'Batch updated.',conflict:'Batch changed. Refresh and try again.',capacity_below_enrollment:'Capacity cannot be below existing enrollments.',invalid:'Check the batch name and capacity.',unavailable:'Batch editing unavailable.'},bn:{edit:'ব্যাচ সম্পাদনা',title:'ব্যাচের নাম',capacity:'আসনসংখ্যা (সীমাহীন হলে খালি)',save:'সংরক্ষণ',busy:'সংরক্ষণ হচ্ছে…',updated:'ব্যাচ পরিবর্তিত হয়েছে।',conflict:'ব্যাচ পরিবর্তিত হয়েছে। রিফ্রেশ করুন।',capacity_below_enrollment:'বর্তমান ভর্তির চেয়ে আসন কমানো যাবে না।',invalid:'নাম ও আসনসংখ্যা যাচাই করুন।',unavailable:'সম্পাদনা উপলব্ধ নয়।'},hi:{edit:'बैच संपादित करें',title:'बैच का नाम',capacity:'क्षमता (असीमित के लिए खाली)',save:'सहेजें',busy:'सहेज रहे हैं…',updated:'बैच अपडेट हुआ।',conflict:'बैच बदल गया है। रीफ्रेश करें।',capacity_below_enrollment:'क्षमता मौजूदा नामांकन से कम नहीं हो सकती।',invalid:'नाम और क्षमता जाँचें।',unavailable:'संपादन उपलब्ध नहीं है।'}} as const;
export default function BatchEditor({locale,batch}:{locale:keyof typeof labels;batch:{id:string;title:string;capacity:number|null}}){
 const t=labels[locale],router=useRouter(),lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 return <details><summary>{t.edit}</summary><form className="auth-form" onSubmit={async e=>{e.preventDefault();if(lock.current)return;const form=new FormData(e.currentTarget);lock.current=true;setBusy(true);setResult('');try{const r=await saveBatch(locale,form);setResult(r);if(r==='updated')router.refresh();}catch{setResult('unavailable');}finally{lock.current=false;setBusy(false);}}}>
 <input type="hidden" name="batch" value={batch.id}/><input type="hidden" name="expected_title" value={batch.title}/><input type="hidden" name="expected_capacity" value={batch.capacity??''}/>
 <label>{t.title}<input name="title" defaultValue={batch.title} maxLength={200} required disabled={busy}/></label>
 <label>{t.capacity}<input name="capacity" type="number" min={1} max={500} step={1} defaultValue={batch.capacity??''} disabled={busy}/></label>
 <ActionButton type="submit" busy={busy} disabled={busy} pendingLabel={t.busy}>{t.save}</ActionButton>{result&&<p role={result==='updated'?'status':'alert'}>{t[result as keyof typeof t]??t.unavailable}</p>}</form></details>;
}
