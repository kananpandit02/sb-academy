'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import ActionButton from '../../../components/action-button';
import {createCourse,createBatch} from './academic-actions';
const copy={
 en:{course:'Create a course',batch:'Create a batch',title:'Title',description:'Description',level:'Academic level',language:'Teaching language',select:'Select a draft course',capacity:'Capacity (optional)',saveCourse:'Create draft course',saveBatch:'Create batch',creating:'Saving securely…',success:'Saved successfully.',error:'Unable to save. Check the details or contact the administrator.',draft:'New courses are saved as drafts.'},
 bn:{course:'কোর্স তৈরি করুন',batch:'ব্যাচ তৈরি করুন',title:'শিরোনাম',description:'বিবরণ',level:'শিক্ষার স্তর',language:'শিক্ষার ভাষা',select:'খসড়া কোর্স নির্বাচন করুন',capacity:'আসনসংখ্যা (ঐচ্ছিক)',saveCourse:'খসড়া কোর্স তৈরি করুন',saveBatch:'ব্যাচ তৈরি করুন',creating:'নিরাপদে সংরক্ষণ হচ্ছে…',success:'সফলভাবে সংরক্ষিত।',error:'সংরক্ষণ সম্ভব হয়নি। তথ্য যাচাই করুন বা প্রশাসকের সঙ্গে যোগাযোগ করুন।',draft:'নতুন কোর্স খসড়া হিসেবে সংরক্ষিত হবে।'},
 hi:{course:'पाठ्यक्रम बनाएँ',batch:'बैच बनाएँ',title:'शीर्षक',description:'विवरण',level:'शैक्षणिक स्तर',language:'शिक्षण भाषा',select:'प्रारूप पाठ्यक्रम चुनें',capacity:'क्षमता (वैकल्पिक)',saveCourse:'प्रारूप पाठ्यक्रम बनाएँ',saveBatch:'बैच बनाएँ',creating:'सुरक्षित रूप से सहेज रहे हैं…',success:'सफलतापूर्वक सहेजा गया।',error:'सहेज नहीं सके। विवरण जाँचें या व्यवस्थापक से संपर्क करें।',draft:'नए पाठ्यक्रम प्रारूप के रूप में सहेजे जाते हैं।'}
};
export default function AcademicForms({locale,courses}:{locale:keyof typeof copy;courses:{id:string;title:string}[]}){
 const t=copy[locale],router=useRouter(),lock=useRef(false);
 const [busy,setBusy]=useState<'course'|'batch'|null>(null),[result,setResult]=useState<{kind:'course'|'batch';ok:boolean}|null>(null);
 async function submit(kind:'course'|'batch',form:HTMLFormElement){
 if(lock.current)return;lock.current=true;setBusy(kind);setResult(null);
 try{const response=await (kind==='course'?createCourse:createBatch)(locale,new FormData(form));setResult({kind,ok:response.ok});if(response.ok){form.reset();router.refresh();}}catch{setResult({kind,ok:false});}finally{lock.current=false;setBusy(null);}
 }
 function feedback(kind:'course'|'batch'){return result?.kind===kind?<p role={result.ok?'status':'alert'} className={result.ok?'note':'login-alert'}>{result.ok?t.success:t.error}</p>:null;}
 return <div style={{display:'grid',gap:16}}>
 <section className="info-panel"><h2>{t.course}</h2><p className="note">{t.draft}</p><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit('course',e.currentTarget);}}><fieldset disabled={busy!==null} style={{display:'grid',gap:12,border:0,padding:0,margin:0,minWidth:0}}><label>{t.title}<input name="title" required maxLength={200}/></label><label>{t.description}<textarea name="description" maxLength={10000} rows={4}/></label><label>{t.level}<input name="level" required maxLength={100}/></label><label>{t.language}<select name="language" defaultValue={locale}><option value="en">English</option><option value="bn">বাংলা</option><option value="hi">हिन्दी</option></select></label></fieldset><ActionButton type="submit" busy={busy==='course'} disabled={busy!==null} pendingLabel={t.creating}>{t.saveCourse}</ActionButton>{feedback('course')}</form></section>
 {courses.length>0&&<section className="info-panel"><h2>{t.batch}</h2><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit('batch',e.currentTarget);}}><fieldset disabled={busy!==null} style={{display:'grid',gap:12,border:0,padding:0,margin:0,minWidth:0}}><label>{t.select}<select name="course" required defaultValue=""><option value="" disabled>{t.select}</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><label>{t.title}<input name="title" required maxLength={200}/></label><label>{t.capacity}<input name="capacity" type="number" min={1} max={500} step={1}/></label></fieldset><ActionButton type="submit" busy={busy==='batch'} disabled={busy!==null} pendingLabel={t.creating}>{t.saveBatch}</ActionButton>{feedback('batch')}</form></section>}
 </div>;
}
