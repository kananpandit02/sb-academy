'use client';
import {useState} from 'react';
import {type Locale} from '@sb/i18n';
import {loadMyClassAttendance} from './class-attendance-actions';

const copy={
 en:{title:'My attendance',load:'Load attendance',working:'Loading…',present:'Present',absent:'Absent',excused:'Excused',empty:'No recorded attendance.',unavailable:'Attendance is temporarily unavailable.'},
 bn:{title:'আমার উপস্থিতি',load:'উপস্থিতি দেখুন',working:'লোড হচ্ছে…',present:'উপস্থিত',absent:'অনুপস্থিত',excused:'অনুমোদিত অনুপস্থিতি',empty:'উপস্থিতির কোনো রেকর্ড নেই।',unavailable:'উপস্থিতি সাময়িকভাবে অনুপলব্ধ।'},
 hi:{title:'मेरी उपस्थिति',load:'उपस्थिति देखें',working:'लोड हो रहा है…',present:'उपस्थित',absent:'अनुपस्थित',excused:'स्वीकृत अनुपस्थिति',empty:'उपस्थिति दर्ज नहीं है।',unavailable:'उपस्थिति अस्थायी रूप से उपलब्ध नहीं है।'},
};
export default function StudentClassAttendance({locale}:{locale:Locale}){
 const t=copy[locale];
 const [rows,setRows]=useState<Awaited<ReturnType<typeof loadMyClassAttendance>>>(null);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 async function load(){
  setBusy(true);setFailed(false);
  try{
   const result=await loadMyClassAttendance();
   setRows(result);setFailed(result===null);
  }catch{setRows(null);setFailed(true);}finally{setBusy(false);}
 }
 const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section aria-label={t.title}>
  <h3>{t.title}</h3>
  <button type="button" disabled={busy} onClick={()=>void load()}>{busy?t.working:t.load}</button>
  {failed&&<p role="alert">{t.unavailable}</p>}
  {rows&&(rows.length?<ul>{rows.map(row=><li key={row.id}>{row.title} · <time dateTime={row.starts_at}>{date.format(new Date(row.starts_at))} IST</time> · {t[row.attendance_status]}</li>)}</ul>
   :<p role="status">{t.empty}</p>)}
 </section>;
}
