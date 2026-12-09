'use client';
import {useState,type FormEvent} from 'react';
import {type Locale} from '@sb/i18n';
import CertificateOversight from './certificate-oversight';
import ActionButton from '../../../components/action-button';
import {changeStudentAccountStatus,changeStudentRankingEligibility,lookupStudentAccount} from './student-account-actions';

const copy = {
 en:{title:'Student account oversight',email:'Student email address',search:'Find student',busy:'Working…',missing:'No matching verified student account.',unavailable:'Student account oversight is temporarily unavailable.',active:'Active',suspended:'Suspended',pending:'Pending',rejected:'Rejected',suspend:'Suspend access',restore:'Restore access',confirm:'Confirm change',cancel:'Cancel',updated:'Student account updated.',conflict:'The account status changed. Find the student again before retrying.'},
 bn:{title:'শিক্ষার্থী অ্যাকাউন্ট তদারকি',email:'শিক্ষার্থীর ইমেল ঠিকানা',search:'শিক্ষার্থী খুঁজুন',busy:'কাজ চলছে…',missing:'যাচাইকৃত শিক্ষার্থী অ্যাকাউন্ট পাওয়া যায়নি।',unavailable:'অ্যাকাউন্ট তদারকি সাময়িকভাবে অনুপলব্ধ।',active:'সক্রিয়',suspended:'স্থগিত',pending:'অপেক্ষমাণ',rejected:'প্রত্যাখ্যাত',suspend:'প্রবেশাধিকার স্থগিত করুন',restore:'প্রবেশাধিকার পুনরুদ্ধার করুন',confirm:'পরিবর্তন নিশ্চিত করুন',cancel:'বাতিল',updated:'শিক্ষার্থী অ্যাকাউন্ট আপডেট হয়েছে।',conflict:'অ্যাকাউন্টের অবস্থা বদলেছে। শিক্ষার্থীকে আবার খুঁজুন।'},
 hi:{title:'विद्यार्थी खाता प्रबंधन',email:'विद्यार्थी का ईमेल पता',search:'विद्यार्थी खोजें',busy:'कार्य जारी…',missing:'मेल से सत्यापित विद्यार्थी खाता नहीं मिला।',unavailable:'खाता प्रबंधन अस्थायी रूप से उपलब्ध नहीं है।',active:'सक्रिय',suspended:'निलंबित',pending:'लंबित',rejected:'अस्वीकृत',suspend:'पहुँच निलंबित करें',restore:'पहुँच बहाल करें',confirm:'बदलाव की पुष्टि करें',cancel:'रद्द करें',updated:'विद्यार्थी खाता अपडेट हुआ।',conflict:'खाते की स्थिति बदल गई है। दोबारा कोशिश करने से पहले विद्यार्थी खोजें।'},
};
type Student = Extract<Awaited<ReturnType<typeof lookupStudentAccount>>,{status:'found'}>['student'];
const rankingCopy={
 en:{title:'Eligibility for future rankings',eligible:'Eligible',excluded:'Excluded',approve:'Include in future rankings',remove:'Exclude from future rankings',confirm:'Confirm this change for future rankings?'},
 bn:{title:'ভবিষ্যৎ র‌্যাঙ্কিংয়ের যোগ্যতা',eligible:'যোগ্য',excluded:'বাদ',approve:'ভবিষ্যৎ র‌্যাঙ্কিংয়ে অন্তর্ভুক্ত করুন',remove:'ভবিষ্যৎ র‌্যাঙ্কিং থেকে বাদ দিন',confirm:'ভবিষ্যৎ র‌্যাঙ্কিংয়ের জন্য এই পরিবর্তন নিশ্চিত করবেন?'},
 hi:{title:'भविष्य की रैंकिंग की पात्रता',eligible:'पात्र',excluded:'बाहर',approve:'भविष्य की रैंकिंग में शामिल करें',remove:'भविष्य की रैंकिंग से बाहर करें',confirm:'भविष्य की रैंकिंग के लिए इस बदलाव की पुष्टि करें?'},
};

export default function StudentAccountOversight({locale,certificateReview=false}:{locale:Locale;certificateReview?:boolean}) {
 const t = copy[locale];
 const ranking = rankingCopy[locale];
 const [student,setStudent] = useState<Student|null>(null);
 const [busy,setBusy] = useState(false);
 const [confirm,setConfirm] = useState(false);
 const [message,setMessage] = useState<'missing'|'unavailable'|'updated'|'conflict'|null>(null);
 async function lookup(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if(busy)return;
  const email = new FormData(event.currentTarget).get('email');
  setStudent(null);setConfirm(false);setMessage(null);setBusy(true);
  try {
   const result = await lookupStudentAccount(email);
   if(result.status==='found')setStudent(result.student);
   else setMessage(result.status);
  } catch {setMessage('unavailable');}
  finally {setBusy(false);}
 }
 async function change() {
  if(!student||busy||!confirm)return;
  setMessage(null);setBusy(true);
  try {
   const result = await changeStudentAccountStatus(student.id,student.status);
   setMessage(result);
   if(result==='updated')setStudent({...student,status:student.status==='active'?'suspended':'active'});
   if(result==='conflict')setStudent(null);
  } catch {setMessage('unavailable');}
  finally {setBusy(false);setConfirm(false);}
 }
 async function reviewRanking(){
  if(!student||student.rankEligible===null||busy||!window.confirm(ranking.confirm))return;
  setMessage(null);setBusy(true);
  try {
   const result=await changeStudentRankingEligibility(student.id,student.rankEligible);
   setMessage(result);
   if(result==='updated')setStudent({...student,rankEligible:!student.rankEligible});
   if(result==='conflict')setStudent(null);
  }catch{setMessage('unavailable');}finally{setBusy(false);}
 }
 const nextAction = student?.status==='active'?t.suspend:t.restore;
 return <section className="info-panel" aria-labelledby="student-account-oversight">
  <h3 id="student-account-oversight">{t.title}</h3>
  <form className="auth-form" onSubmit={lookup}>
   <label>{t.email}<input type="email" name="email" maxLength={254} required disabled={busy} onChange={()=>{setStudent(null);setConfirm(false);setMessage(null);}}/></label>
   <ActionButton type="submit" disabled={busy} busy={busy} pendingLabel={t.busy}>{t.search}</ActionButton>
  </form>
  {student&&<div>
   {student.display_name&&<h4>{student.display_name}</h4>}
   <p>{t[student.status]}</p>
   {(student.status==='active'||student.status==='suspended')&&(confirm
    ? <div role="group" aria-label={nextAction}>
     <p>{nextAction}</p>
     <button type="button" disabled={busy} onClick={()=>void change()}>{t.confirm}</button>{' '}
     <button type="button" disabled={busy} onClick={()=>setConfirm(false)}>{t.cancel}</button>
    </div>
    : <button type="button" disabled={busy} onClick={()=>setConfirm(true)}>{nextAction}</button>)}
   {certificateReview&&<CertificateOversight key={student.id} student={student.id} locale={locale}/>}
   {student.rankEligible!==null&&<section aria-label={ranking.title}>
    <h4>{ranking.title}</h4>
    <p>{student.rankEligible?ranking.eligible:ranking.excluded}</p>
    <button type="button" disabled={busy||confirm||(!student.rankEligible&&student.status!=='active')}
     onClick={()=>void reviewRanking()}>{student.rankEligible?ranking.remove:ranking.approve}</button>
   </section>}
  </div>}
  {message&&<p role={message==='unavailable'||message==='conflict'?'alert':'status'}>{t[message]}</p>}
 </section>;
}
