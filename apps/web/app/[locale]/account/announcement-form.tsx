'use client';
import {useRouter} from 'next/navigation';
import {useState,useRef} from 'react';
import ActionButton from '../../../components/action-button';
import {publishAnnouncement} from './announcement-actions';
const copy={en:['Create announcement','Teaching batch','Title','Message','Publish announcement','Publishing…','Announcement published.','Unable to publish. Check permissions and details.'],bn:['ঘোষণা তৈরি করুন','শিক্ষার ব্যাচ','শিরোনাম','বার্তা','ঘোষণা প্রকাশ','প্রকাশ হচ্ছে…','ঘোষণা প্রকাশিত হয়েছে।','অনুমতি ও তথ্য যাচাই করুন।'],hi:['घोषणा बनाएँ','शिक्षण बैच','शीर्षक','संदेश','घोषणा प्रकाशित करें','प्रकाशित हो रहा है…','घोषणा प्रकाशित हुई।','अनुमति और विवरण जाँचें।']};
export default function AnnouncementForm({locale,batches}:{locale:keyof typeof copy;batches:{id:string;title:string}[]}){
 const router=useRouter();
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 async function submit(form:HTMLFormElement){if(lock.current)return;const data=new FormData(form);lock.current=true;setBusy(true);setResult(null);try{const ok=await publishAnnouncement(locale,data);setResult(ok);if(ok){form.reset();router.refresh();}}catch{setResult(false);}finally{lock.current=false;setBusy(false);}}
 if(!batches.length)return null;
 return <section className="info-panel academy-announcement-studio"><header className="discovery-banner"><p className="eyebrow">SΣB ACADEMY</p><h2>{t[0]}</h2><p>{{en:"Communicate with your assigned teaching batches.",bn:"আপনার নির্ধারিত শিক্ষার ব্যাচগুলির সঙ্গে যোগাযোগ করুন।",hi:"अपने आवंटित शिक्षण बैचों से संवाद करें।"}[locale]}</p></header><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><fieldset disabled={busy} style={{display:'grid',gap:12,border:0,padding:0,margin:0,minWidth:0}}><label>{t[1]}<select name="batch" required>{batches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label>{t[2]}<input name="title" required maxLength={200}/></label><label>{t[3]}<textarea name="body" required maxLength={5000} rows={5}/></label></fieldset><ActionButton type="submit" busy={busy} pendingLabel={t[5]}>{t[4]}</ActionButton>{result!==null&&<p role={result?'status':'alert'}>{result?t[6]:t[7]}</p>}</form></section>;
}
