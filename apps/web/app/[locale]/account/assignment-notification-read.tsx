'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {readAssignmentNotification} from './assignment-notification-actions';
const copy={en:{read:'Mark as read',busy:'Saving…',failed:'Unable to mark as read.'},bn:{read:'পঠিত হিসেবে চিহ্নিত করুন',busy:'সংরক্ষণ হচ্ছে…',failed:'পঠিত হিসেবে চিহ্নিত করা যায়নি।'},hi:{read:'पढ़ा हुआ चिह्नित करें',busy:'सहेज रहे हैं…',failed:'पढ़ा हुआ चिह्नित नहीं हो सका।'}};
export default function AssignmentNotificationRead({locale,id}:{locale:string;id:string}){
 const t=copy[locale as keyof typeof copy]??copy.en,router=useRouter(),lock=useRef(false),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState(false);
 async function read(){if(lock.current||done)return;lock.current=true;setBusy(true);setError(false);try{if(await readAssignmentNotification(locale,id)){setDone(true);router.refresh();}else setError(true);}catch{setError(true);}finally{lock.current=false;setBusy(false);}}
 return <>{!done&&<button type="button" disabled={busy} onClick={()=>void read()}>{busy?t.busy:t.read}</button>}{error&&<p role="alert">{t.failed}</p>}</>;
}
