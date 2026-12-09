'use client';
import {useState,useRef} from 'react';
import {requestClassJoin} from './class-join-actions';
const copy={en:['Join Live Class','Checking access…','Enter Live Class','Class access unavailable. Refresh and retry.','A join request does not confirm attendance.'],bn:['যোগ দেওয়ার অনুরোধ','প্রবেশাধিকার যাচাই হচ্ছে…','Google Meet খুলুন','প্রবেশাধিকার নেই। রিফ্রেশ করুন।','যোগ দেওয়ার অনুরোধ উপস্থিতির প্রমাণ নয়।'],hi:['जुड़ने का अनुरोध','प्रवेश जाँच रहे हैं…','Google Meet खोलें','प्रवेश उपलब्ध नहीं है। रीफ्रेश करें।','जुड़ने का अनुरोध उपस्थिति का प्रमाण नहीं है।']};
export default function ClassJoinButton({id,locale,educator=false}:{id:string;locale:keyof typeof copy;educator?:boolean}){
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[url,setUrl]=useState<string|null>(null),[error,setError]=useState(false);
 async function request(){if(lock.current)return;lock.current=true;setBusy(true);setError(false);setUrl(null);try{const r=await requestClassJoin(id);if(r)setUrl(r);else setError(true);}catch{setError(true);}finally{lock.current=false;setBusy(false);}}
 const hostLabel={en:'Open Live Classroom',bn:'হোস্টের লিঙ্ক দেখুন',hi:'होस्ट लिंक देखें'}[locale];
 return <div className="live-class-join"><button type="button" className="button" disabled={busy} onClick={()=>void request()}>{busy?t[1]:educator?hostLabel:t[0]}</button>{url&&<p><a className="button" href={url} target="_blank" rel="noopener noreferrer">{t[2]}</a><small className="note">Google Meet</small></p>}{error&&<p role="alert">{t[3]}</p>}{!educator&&<p className="note">{t[4]}</p>}</div>;
}
