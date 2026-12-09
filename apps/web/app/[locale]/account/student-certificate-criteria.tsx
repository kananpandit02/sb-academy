'use client';
import {useState} from 'react';
import {type Locale} from '@sb/i18n';
import {loadMyCertificateCriteria} from './certificate-actions';

const copies={
 en:{show:'View published certificate criteria',attendance:'Minimum attendance',final:'Minimum final exam mark',activities:'Required learning activities',assignments:'Complete all mandatory assignments and receive grades.',pending:'Official completion results are pending.',published:'Official completion results are published.',empty:'No certificate criteria are published for your current enrollments.',unavailable:'Certificate criteria are temporarily unavailable.'},
 bn:{show:'প্রকাশিত শংসাপত্রের মানদণ্ড দেখুন',attendance:'ন্যূনতম উপস্থিতি',final:'চূড়ান্ত পরীক্ষার ন্যূনতম নম্বর',activities:'বাধ্যতামূলক শিক্ষামূলক কাজ',assignments:'সব বাধ্যতামূলক অ্যাসাইনমেন্ট সম্পন্ন করে নম্বর পেতে হবে।',pending:'আনুষ্ঠানিক ফল এখনও প্রকাশিত হয়নি।',published:'আনুষ্ঠানিক ফল প্রকাশিত হয়েছে।',empty:'বর্তমান ভর্তির জন্য শংসাপত্রের কোনো মানদণ্ড প্রকাশিত হয়নি।',unavailable:'মানদণ্ড সাময়িকভাবে অনুপলব্ধ।'},
 hi:{show:'प्रकाशित प्रमाणपत्र मानदंड देखें',attendance:'न्यूनतम उपस्थिति',final:'अंतिम परीक्षा में न्यूनतम अंक',activities:'अनिवार्य शिक्षण गतिविधियाँ',assignments:'सभी अनिवार्य असाइनमेंट पूरे करें और अंक प्राप्त करें।',pending:'आधिकारिक पूर्णता परिणाम बाकी हैं।',published:'आधिकारिक पूर्णता परिणाम प्रकाशित हैं।',empty:'आपके वर्तमान नामांकन के लिए प्रमाणपत्र मानदंड प्रकाशित नहीं हैं।',unavailable:'मानदंड अस्थायी रूप से उपलब्ध नहीं हैं।'},
};
export default function StudentCertificateCriteria({locale}:{locale:Locale}){
 const t=copies[locale];
 const [rows,setRows]=useState<Awaited<ReturnType<typeof loadMyCertificateCriteria>>>(null);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 async function load(){
  setBusy(true);setFailed(false);
  try{const result=await loadMyCertificateCriteria();setRows(result);setFailed(!result);}
  catch{setFailed(true);}finally{setBusy(false);}
 }
 return <>
  <button type="button" disabled={busy} onClick={()=>void load()}>{t.show}</button>
  {failed&&<p role="alert">{t.unavailable}</p>}
  {rows&&(rows.length?rows.map(row=><article key={row.id}>
   <h4>{row.title}</h4><p>{row.results_published?t.published:t.pending}</p>
   {row.activities.length>0&&<><h5>{t.activities}</h5><ul>{row.activities.map(x=><li key={x}>{x}</li>)}</ul></>}
   <p>{t.assignments}</p>
   {row.attendance_percent!==null&&<p>{t.attendance} {row.attendance_percent}%</p>}
   {row.final_percent!==null&&<p>{t.final} {row.final_percent}%</p>}
  </article>):<p role="status">{t.empty}</p>)}
 </>;
}
