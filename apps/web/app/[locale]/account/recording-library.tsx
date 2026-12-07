import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import {RecordingPlayer,RecordingPublication} from './recording-controls';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'Class recordings',empty:'No recordings available.',error:'Recording library unavailable.',draft:'Draft / awaiting publication',published:'Published',revoked:'Revoked',limit:'Showing up to 100 recordings.'},bn:{title:'ক্লাস রেকর্ডিং',empty:'কোনো রেকর্ডিং নেই।',error:'রেকর্ডিং লাইব্রেরি উপলব্ধ নয়।',draft:'খসড়া / প্রকাশের অপেক্ষায়',published:'প্রকাশিত',revoked:'প্রত্যাহৃত',limit:'সর্বাধিক ১০০টি রেকর্ডিং।'},hi:{title:'कक्षा रिकॉर्डिंग',empty:'कोई रिकॉर्डिंग उपलब्ध नहीं है।',error:'रिकॉर्डिंग लाइब्रेरी उपलब्ध नहीं है।',draft:'प्रारूप / प्रकाशन की प्रतीक्षा',published:'प्रकाशित',revoked:'वापस लिया गया',limit:'अधिकतम 100 रिकॉर्डिंग।'}} as const;
export default async function RecordingLibrary({locale,account}:{locale:keyof typeof labels;account:Account}){
 if(process.env.NODE_ENV==='production'||process.env.LIVE_CLASS_PILOT!=='true'||process.env.RECORDING_PILOT!=='true'||account.profile.status!=='active'||!['student','educator'].includes(account.profile.role))return null;
 const t=labels[locale],teacher=account.profile.role==='educator';
 const {data,error}=await account.client.rpc('visible_class_recordings');
 const rows=Array.isArray(data)?data.filter(r=>teacher||Boolean(r.published_at)&&!r.revoked_at):[];
 return <section className="info-panel" aria-label={t.title}><h2>{t.title}</h2>{error||!Array.isArray(data)?<p role="alert">{t.error}</p>:!rows.length?<p>{t.empty}</p>:<div className="teacher-course-list">{rows.map(r=><article key={r.id}><h3>{r.title}</h3><p>{r.class_title}</p><p className="note">{r.revoked_at?t.revoked:r.published_at?t.published:t.draft}</p>{!r.revoked_at&&r.published_at&&<RecordingPlayer key={r.id+':'+r.published_at} locale={locale} id={r.id}/>}{teacher&&!r.revoked_at&&<RecordingPublication key={r.id+':'+String(r.published_at)} id={r.id} locale={locale} published={Boolean(r.published_at)}/>}</article>)}</div>}<p className="note">{t.limit}</p></section>;
}
