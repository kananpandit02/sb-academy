'use client';
import {useId,useState} from 'react';
import {loadAdvancedExamSubjects,saveAdvancedExamSubject} from './advanced-result-actions';

const copies={
 en:{subject:'Ranking subject',load:'Load subjects',choose:'Select a subject',save:'Save subject',updated:'Subject saved.',conflict:'The subject changed. Reload the choices.',locked:'The subject has been finalized.',invalid:'Choose an academy subject.',unavailable:'Subject settings are temporarily unavailable.'},
 bn:{subject:'র‌্যাঙ্কিংয়ের বিষয়',load:'বিষয় লোড করুন',choose:'বিষয় বাছুন',save:'বিষয় সংরক্ষণ করুন',updated:'বিষয় সংরক্ষিত।',conflict:'বিষয় বদলেছে। তালিকাটি আবার লোড করুন।',locked:'বিষয় চূড়ান্ত হয়েছে।',invalid:'একাডেমির একটি বিষয় বাছুন।',unavailable:'বিষয় সেটিং সাময়িকভাবে অনুপলব্ধ।'},
 hi:{subject:'रैंकिंग विषय',load:'विषय लोड करें',choose:'विषय चुनें',save:'विषय सहेजें',updated:'विषय सहेजा गया।',conflict:'विषय बदल गया। विकल्प फिर से लोड करें।',locked:'विषय अंतिम किया जा चुका है।',invalid:'एकेडमी का विषय चुनें।',unavailable:'विषय सेटिंग अस्थायी रूप से उपलब्ध नहीं है।'},
};
export default function AdvancedExamSubject({exam,locale}:{exam:string;locale:string}){
 const lang=locale==='bn'||locale==='hi'?locale:'en';
 const t=copies[lang],id=useId();
 const [options,setOptions]=useState<Awaited<ReturnType<typeof loadAdvancedExamSubjects>>>(null);
 const [subject,setSubject]=useState('');
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState<null|'updated'|'conflict'|'locked'|'invalid'|'unavailable'>(null);
 async function load(){
  setBusy(true);setStatus(null);setOptions(null);
  try {
   const result=await loadAdvancedExamSubjects(exam);
   if(!result){setStatus('unavailable');return;}
   setOptions(result);setSubject(result.current??'');
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 async function save(){
  if(!options||!subject||busy)return;
  setBusy(true);
  try {
   const result=await saveAdvancedExamSubject(exam,options.current,subject);
   setStatus(result);
   if(result==='updated')setOptions({...options,current:subject});
   if(result==='locked')setOptions({...options,locked:true});
  }catch{setStatus('unavailable');}finally{setBusy(false);}
 }
 return <section aria-label={t.subject}>
  <button type="button" disabled={busy} onClick={()=>void load()}>{t.load}</button>
  {options&&<>
   <label htmlFor={id}>{t.subject}</label>
   <select id={id} value={subject} disabled={busy||options.locked||status==='conflict'}
    onChange={e=>{setSubject(e.target.value);setStatus(null);}}>
    <option value="">{t.choose}</option>
    {options.choices.map(choice=><option key={choice.code} value={choice.code}>{choice[lang]}</option>)}
    {options.current&&!options.choices.some(c=>c.code===options.current)&&<option value={options.current}>{options.current}</option>}
   </select>
   {options.locked?<p>{t.locked}</p>:<button type="button" disabled={busy||!subject||subject===options.current||status==='conflict'} onClick={()=>void save()}>{t.save}</button>}
  </>}
  {status&&<p role="status">{t[status]}</p>}
 </section>;
}
