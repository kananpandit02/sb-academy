'use client';
import {useState} from 'react';
import {type Locale} from '@sb/i18n';
import {loadAcademyActivity} from './academy-operations-actions';

const copy={
 en:{title:'Academy activity',load:'Load activity',refresh:'Refresh activity',working:'Loading…',unavailable:'Academy activity is temporarily unavailable.',students:'Active students',courses:'Published courses',batches:'Batches of published courses',enrollments:'Active enrollments',exams:'Published advanced exams',unreleasedExams:'Closed exams awaiting results',educators:'Active educators',administrators:'Active Admin and Super Admin accounts'},
 bn:{title:'একাডেমির কার্যক্রম',load:'কার্যক্রম দেখুন',refresh:'কার্যক্রম হালনাগাদ করুন',working:'লোড হচ্ছে…',unavailable:'একাডেমির কার্যক্রম সাময়িকভাবে অনুপলব্ধ।',students:'সক্রিয় শিক্ষার্থী',courses:'প্রকাশিত কোর্স',batches:'প্রকাশিত কোর্সের ব্যাচ',enrollments:'সক্রিয় ভর্তি',exams:'প্রকাশিত উন্নত পরীক্ষা',unreleasedExams:'ফলাফলের অপেক্ষায় শেষ পরীক্ষা',educators:'সক্রিয় শিক্ষক',administrators:'সক্রিয় অ্যাডমিন ও সুপার অ্যাডমিন'},
 hi:{title:'एकेडमी की गतिविधि',load:'गतिविधि देखें',refresh:'गतिविधि रीफ़्रेश करें',working:'लोड हो रहा है…',unavailable:'एकेडमी की गतिविधि अस्थायी रूप से उपलब्ध नहीं है।',students:'सक्रिय विद्यार्थी',courses:'प्रकाशित पाठ्यक्रम',batches:'प्रकाशित पाठ्यक्रमों के बैच',enrollments:'सक्रिय नामांकन',exams:'प्रकाशित उन्नत परीक्षाएँ',unreleasedExams:'बंद परीक्षाएँ जिनके परिणाम बाकी हैं',educators:'सक्रिय शिक्षक',administrators:'सक्रिय एडमिन और सुपर एडमिन'},
};
type Report=NonNullable<Awaited<ReturnType<typeof loadAcademyActivity>>>;

export default function AcademyActivity({locale}:{locale:Locale}){
 const t=copy[locale],formatter=new Intl.NumberFormat(locale);
 const [report,setReport]=useState<Report|null>(null);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 async function load(){
  setBusy(true);setFailed(false);
  try{const result=await loadAcademyActivity();setReport(result);setFailed(result===null);}
  catch{setReport(null);setFailed(true);}finally{setBusy(false);}
 }
 return <section id="academy-activity" className="info-panel">
  <h3>{t.title}</h3>
  <button type="button" disabled={busy} onClick={()=>void load()}>{busy?t.working:report?t.refresh:t.load}</button>
  {failed&&<p role="alert">{t.unavailable}</p>}
  {report&&<div className="student-metrics">
   {(Object.entries(report) as [keyof Report,number][]).map(([key,value])=><article key={key}><strong>{formatter.format(value)}</strong><span>{t[key]}</span></article>)}
  </div>}
 </section>;
}
