'use client';
import {useState} from 'react';
import {type Locale} from '@sb/i18n';
import {loadCertificateBatch,markCertificateActivity,publishCertificateBatch} from './certificate-actions';

const copies={
 en:{title:'Course certificates',roster:'Required activity records',choose:'Choose a student',done:'Completed',mark:'Record completion',assignments:'Mandatory evaluated assignments',classes:'Attendance sessions',exam:'Released final exam',chooseExam:'Choose the final exam',approve:'I confirm these are the official results and required activities for this batch.',publish:'Publish course completion results',published:'Official completion results published.',more:'More students',unavailable:'Certificate controls are unavailable for this batch.',invalid:'Check the selected assignments, attendance sessions and released final exam.',locked:'Completion results have already been published.'},
 bn:{title:'কোর্সের শংসাপত্র',roster:'বাধ্যতামূলক কাজের রেকর্ড',choose:'শিক্ষার্থী বাছুন',done:'সম্পন্ন',mark:'সম্পন্ন হিসেবে রেকর্ড করুন',assignments:'বাধ্যতামূলক মূল্যায়িত অ্যাসাইনমেন্ট',classes:'উপস্থিতির ক্লাস',exam:'প্রকাশিত চূড়ান্ত পরীক্ষা',chooseExam:'চূড়ান্ত পরীক্ষা বাছুন',approve:'এই ব্যাচের আনুষ্ঠানিক ফল ও বাধ্যতামূলক কাজগুলি নিশ্চিত করছি।',publish:'কোর্স সম্পন্নের ফল প্রকাশ করুন',published:'আনুষ্ঠানিক ফল প্রকাশিত।',more:'আরও শিক্ষার্থী',unavailable:'এই ব্যাচে শংসাপত্রের নিয়ন্ত্রণ উপলব্ধ নয়।',invalid:'অ্যাসাইনমেন্ট, উপস্থিতির ক্লাস ও চূড়ান্ত পরীক্ষা যাচাই করুন।',locked:'সম্পন্নের ফল ইতিমধ্যে প্রকাশিত।'},
 hi:{title:'पाठ्यक्रम प्रमाणपत्र',roster:'अनिवार्य गतिविधियों का रिकॉर्ड',choose:'विद्यार्थी चुनें',done:'पूर्ण',mark:'पूर्णता दर्ज करें',assignments:'अनिवार्य मूल्यांकित असाइनमेंट',classes:'उपस्थिति के सत्र',exam:'प्रकाशित अंतिम परीक्षा',chooseExam:'अंतिम परीक्षा चुनें',approve:'मैं इस बैच के आधिकारिक परिणाम और अनिवार्य गतिविधियाँ सत्यापित करता/करती हूँ।',publish:'पाठ्यक्रम पूर्णता के परिणाम प्रकाशित करें',published:'आधिकारिक पूर्णता परिणाम प्रकाशित।',more:'और विद्यार्थी',unavailable:'इस बैच के प्रमाणपत्र नियंत्रण उपलब्ध नहीं हैं।',invalid:'असाइनमेंट, उपस्थिति सत्र और प्रकाशित परीक्षा जाँचें।',locked:'पूर्णता परिणाम पहले ही प्रकाशित हो चुके हैं।'},
};
export default function CertificateBatch({batch,locale}:{batch:string;locale:Locale}){
 const t=copies[locale];
 const [data,setData]=useState<Awaited<ReturnType<typeof loadCertificateBatch>>>(null);
 const [cursor,setCursor]=useState<string|null>(null);
 const [student,setStudent]=useState('');
 const [assignments,setAssignments]=useState<string[]>([]);
 const [classes,setClasses]=useState<string[]>([]);
 const [final,setFinal]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState<null|'published'|'unavailable'|'invalid'|'locked'>(null);
 async function load(after:string|null=null){
  setBusy(true);setStatus(null);
  try{
   const response=await loadCertificateBatch(batch,after);
   if(!response){setStatus('unavailable');return;}
   const visible=response.students.slice(0,50);
   setCursor(response.students.length>50?visible[49].id:null);
   setData(previous=>({...response,students:after&&previous?[...previous.students,...visible]:visible}));
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 async function mark(activity:number){
  if(!student||busy)return;
  setBusy(true);setStatus(null);
  try{
   if(!await markCertificateActivity(batch,student,activity)){setStatus('unavailable');return;}
   setData(previous=>previous&&({...previous,students:previous.students.map(s=>s.id===student?{...s,completed:[...s.completed,activity]}:s)}));
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 async function publish(){
  if(!confirmed||busy)return;
  setBusy(true);setStatus(null);
  const exam=data?.exams.find(x=>x.kind+':'+x.id===final);
  try{
   const result=await publishCertificateBatch(batch,assignments,classes,exam?.id??null,exam?.kind??null,true);
   setStatus(result);
   if(result==='published'||result==='locked')setData(previous=>previous&&({...previous,released:true}));
  }catch{setStatus('unavailable');}finally{setBusy(false);setConfirmed(false);}
 }
 const selected=data?.students.find(s=>s.id===student);
 const incomplete=data&&((data.attendance!==null&&classes.length===0)||(data.final!==null&&!final));
 return <section aria-label={t.title}>
  {!data&&<button type="button" disabled={busy} onClick={()=>void load()}>{t.title}</button>}
  {data&&<>
   <h4>{t.title}</h4>
   {data.activities.length>0&&<fieldset disabled={busy}><legend>{t.roster}</legend>
    <select aria-label={t.choose} value={student} onChange={e=>setStudent(e.target.value)}>
     <option value="">{t.choose}</option>
     {data.students.map(s=><option key={s.id} value={s.id}>{s.name||s.id}</option>)}
    </select>
    {cursor&&<button type="button" onClick={()=>void load(cursor)}>{t.more}</button>}
    {selected&&<ul>{data.activities.map((activity,i)=><li key={activity}>{activity}{' '}
     {selected.completed.includes(i+1)?t.done:<button type="button" onClick={()=>void mark(i+1)}>{t.mark}</button>}
    </li>)}</ul>}
   </fieldset>}
   {data.released?<p role="status">{t.published}</p>:<fieldset disabled={busy}><legend>{t.publish}</legend>
    {data.assignments.length>0&&<div><h5>{t.assignments}</h5>{data.assignments.map(item=><p key={item.id}><label>
     <input type="checkbox" checked={assignments.includes(item.id)}
      onChange={e=>{setAssignments(e.target.checked?[...assignments,item.id]:assignments.filter(x=>x!==item.id));setConfirmed(false);}}/> {item.title}
    </label></p>)}</div>}
    {data.attendance!==null&&<div><h5>{t.classes} · {data.attendance}%</h5>{data.classes.map(item=><p key={item.id}><label>
     <input type="checkbox" checked={classes.includes(item.id)}
      onChange={e=>{setClasses(e.target.checked?[...classes,item.id]:classes.filter(x=>x!==item.id));setConfirmed(false);}}/> {item.title}
    </label></p>)}</div>}
    {data.final!==null&&<label>{t.exam} · {data.final}% <select value={final} onChange={e=>{setFinal(e.target.value);setConfirmed(false);}}>
     <option value="">{t.chooseExam}</option>
     {data.exams.map(exam=><option key={exam.kind+':'+exam.id} value={exam.kind+':'+exam.id}>{exam.title}</option>)}
    </select></label>}
    <p><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> {t.approve}</label></p>
    <button type="button" disabled={!confirmed||Boolean(incomplete)} onClick={()=>void publish()}>{t.publish}</button>
   </fieldset>}
  </>}
  {status&&status!=='published'&&<p role="alert">{t[status]}</p>}
 </section>;
}
