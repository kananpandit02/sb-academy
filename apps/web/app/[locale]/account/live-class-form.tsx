'use client';
import {useRouter} from 'next/navigation';
import {useState,useRef} from 'react';
import ActionButton from '../../../components/action-button';
import {scheduleClass} from './live-class-actions';
const copy={en:['Schedule Live Class','Batch','Class title','Start (IST)','End (IST)','Google Meet link','Schedule class','Scheduling…','Class scheduled.','Unable to schedule. Check time, link and batch.'],bn:['লাইভ ক্লাস নির্ধারণ','ব্যাচ','ক্লাসের নাম','শুরু (IST)','শেষ (IST)','Google Meet লিংক','ক্লাস নির্ধারণ','নির্ধারণ হচ্ছে…','ক্লাস নির্ধারিত হয়েছে।','সময়, লিংক ও ব্যাচ যাচাই করুন।'],hi:['लाइव कक्षा निर्धारित करें','बैच','कक्षा शीर्षक','प्रारंभ (IST)','समाप्ति (IST)','Google Meet लिंक','कक्षा निर्धारित करें','निर्धारित हो रहा है…','कक्षा निर्धारित हुई।','समय, लिंक और बैच जाँचें।']};
export default function LiveClassForm({locale,batches}:{locale:keyof typeof copy;batches:{id:string;title:string}[]}){
 const router=useRouter();
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 async function submit(form:HTMLFormElement){if(lock.current)return;const data=new FormData(form);lock.current=true;setBusy(true);setResult(null);try{const ok=await scheduleClass(locale,data);setResult(ok);if(ok){form.reset();router.refresh();}}catch{setResult(false);}finally{lock.current=false;setBusy(false);}}
 if(!batches.length)return null;
 return <section className="info-panel"><h2>{t[0]}</h2><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:12,minWidth:0}}><label>{t[1]}<select name="batch" required>{batches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label>{t[2]}<input name="title" required maxLength={200}/></label><label>{t[3]}<input name="start" type="datetime-local" required/></label><label>{t[4]}<input name="end" type="datetime-local" required/></label><label>{t[5]}<input name="meet" type="url" required placeholder="https://meet.google.com/abc-defg-hij" maxLength={100}/></label></fieldset><ActionButton type="submit" busy={busy} pendingLabel={t[7]}>{t[6]}</ActionButton>{result!==null&&<p role={result?'status':'alert'}>{result?t[8]:t[9]}</p>}</form></section>;
}
