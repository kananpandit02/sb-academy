'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import ActionButton from '../../../components/action-button';
import {updateCourse,publishCourse} from './academic-actions';
type Course={id:string;title:string;description:string;academic_level:string;teaching_locale:string};
const copy={
 en:{edit:'Edit draft',title:'Title',description:'Description',level:'Academic level',language:'Teaching language',save:'Save changes',saving:'Saving changes…',publish:'Publish course',publishing:'Publishing course…',confirm:'I confirm that this course can be visible to active students.',ok:'Course updated successfully.',published:'Course published successfully.',error:'Unable to complete the action. Check permissions, course status and teaching batches.',cancel:'Close editor'},
 bn:{edit:'খসড়া সম্পাদনা',title:'শিরোনাম',description:'বিবরণ',level:'শিক্ষার স্তর',language:'শিক্ষার ভাষা',save:'পরিবর্তন সংরক্ষণ',saving:'পরিবর্তন সংরক্ষণ হচ্ছে…',publish:'কোর্স প্রকাশ',publishing:'কোর্স প্রকাশ হচ্ছে…',confirm:'সক্রিয় শিক্ষার্থীদের কাছে কোর্সটি দৃশ্যমান করার সম্মতি দিচ্ছি।',ok:'কোর্স সফলভাবে পরিবর্তিত হয়েছে।',published:'কোর্স প্রকাশিত হয়েছে।',error:'কাজটি সম্পন্ন হয়নি। অনুমতি, কোর্স ও ব্যাচ যাচাই করুন।',cancel:'সম্পাদনা বন্ধ করুন'},
 hi:{edit:'प्रारूप संपादित करें',title:'शीर्षक',description:'विवरण',level:'शैक्षणिक स्तर',language:'शिक्षण भाषा',save:'बदलाव सहेजें',saving:'बदलाव सहेज रहे हैं…',publish:'पाठ्यक्रम प्रकाशित करें',publishing:'पाठ्यक्रम प्रकाशित हो रहा है…',confirm:'मैं सक्रिय विद्यार्थियों को यह पाठ्यक्रम दिखाने की पुष्टि करता हूँ।',ok:'पाठ्यक्रम सफलतापूर्वक बदला गया।',published:'पाठ्यक्रम प्रकाशित हुआ।',error:'कार्रवाई पूरी नहीं हुई। अनुमति, पाठ्यक्रम और बैच जाँचें।',cancel:'संपादक बंद करें'}
};
export default function CourseLifecycle({locale,course,hasBatch}:{locale:keyof typeof copy;course:Course;hasBatch:boolean}){
 const t=copy[locale],router=useRouter(),lock=useRef(false);
 const [open,setOpen]=useState(false),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState<'save'|'publish'|null>(null),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function run(kind:'save'|'publish',form:HTMLFormElement){
 if(lock.current)return;const data=new FormData(form);lock.current=true;setBusy(kind);setMessage('');
 try{const result=await (kind==='save'?updateCourse:publishCourse)(locale,data);setFailed(!result.ok);setMessage(result.ok?(kind==='save'?t.ok:t.published):t.error);if(result.ok){setConfirmed(false);setOpen(false);router.refresh();}}catch{setFailed(true);setMessage(t.error);}finally{setBusy(null);lock.current=false;}
 }
 return <div style={{display:'grid',gap:10,marginBlock:12}}>
 <button type="button" className="onboard-back" aria-expanded={open} disabled={busy!==null} onClick={()=>setOpen(!open)}>{open?t.cancel:t.edit}</button>
 {open&&<form className="auth-form" onSubmit={e=>{e.preventDefault();void run('save',e.currentTarget);}}><input type="hidden" name="course" value={course.id}/><fieldset disabled={busy!==null} style={{border:0,padding:0,margin:0,display:'grid',gap:12,minWidth:0}}><label>{t.title}<input name="title" defaultValue={course.title} required maxLength={200}/></label><label>{t.description}<textarea name="description" defaultValue={course.description} rows={4} maxLength={10000}/></label><label>{t.level}<input name="level" defaultValue={course.academic_level} required maxLength={100}/></label><label>{t.language}<select name="language" defaultValue={course.teaching_locale}><option value="en">English</option><option value="bn">বাংলা</option><option value="hi">हिन्दी</option></select></label></fieldset><ActionButton type="submit" busy={busy==='save'} disabled={busy!==null} pendingLabel={t.saving}>{t.save}</ActionButton></form>}
 {hasBatch&&!open&&<form className="auth-form" onSubmit={e=>{e.preventDefault();void run('publish',e.currentTarget);}}><input type="hidden" name="course" value={course.id}/><label className="onboard-choice"><input type="checkbox" name="confirm" value="yes" required checked={confirmed} disabled={busy!==null} onChange={e=>setConfirmed(e.target.checked)}/>{t.confirm}</label><ActionButton type="submit" busy={busy==='publish'} disabled={!confirmed||busy!==null} pendingLabel={t.publishing}>{t.publish}</ActionButton></form>}
 {message&&<p role={failed?'alert':'status'} className={failed?'login-alert':'note'}>{message}</p>}
 </div>;
}
