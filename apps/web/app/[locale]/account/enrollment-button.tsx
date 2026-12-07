'use client';
import {useState,useRef} from 'react';
import ActionButton from '../../../components/action-button';
import {enrollCourse} from './enrollment-actions';
const copy={
 en:{button:'Enroll for free',pending:'Securing your enrollment…',enrolled:'Enrollment successful.',already_enrolled:'You are already enrolled.',full:'All batches are currently full.',unavailable:'Enrollment is unavailable. Please try again later.'},
 bn:{button:'বিনামূল্যে ভর্তি হন',pending:'ভর্তি সম্পন্ন হচ্ছে…',enrolled:'ভর্তি সফল হয়েছে।',already_enrolled:'আপনি ইতিমধ্যে ভর্তি হয়েছেন।',full:'সব ব্যাচ পূর্ণ।',unavailable:'ভর্তি এখন উপলব্ধ নয়। পরে চেষ্টা করুন।'},
 hi:{button:'निःशुल्क नामांकन',pending:'नामांकन सुरक्षित किया जा रहा है…',enrolled:'नामांकन सफल हुआ।',already_enrolled:'आप पहले से नामांकित हैं।',full:'सभी बैच अभी भरे हुए हैं।',unavailable:'नामांकन उपलब्ध नहीं है। बाद में प्रयास करें।'}
};
export default function EnrollmentButton({locale,id}:{locale:keyof typeof copy;id:string}){
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 const done=result==='enrolled'||result==='already_enrolled';
 async function submit(){if(lock.current||done)return;lock.current=true;setBusy(true);setResult('');try{setResult(await enrollCourse(locale,id));}catch{setResult('unavailable');}finally{lock.current=false;setBusy(false);}}
 return <div><ActionButton type="button" busy={busy} disabled={done} pendingLabel={t.pending} onClick={submit}>{t.button}</ActionButton>{result&&<p role={done?'status':'alert'} className={done?'note':'login-alert'}>{t[result as keyof typeof t]??t.unavailable}</p>}</div>;
}
