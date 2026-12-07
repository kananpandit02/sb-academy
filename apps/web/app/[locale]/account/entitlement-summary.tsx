import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import {hasActiveEntitlement,type Entitlement} from '../../../lib/commerce/entitlement';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'My access passes',courses:'Course passes',series:'Test series passes',note:'Access passes are separate from batch enrollment. Premium content unlocking is not enabled.',error:'Access pass information is unavailable.'},bn:{title:'আমার অ্যাক্সেস পাস',courses:'কোর্স পাস',series:'টেস্ট সিরিজ পাস',note:'অ্যাক্সেস পাস ব্যাচ ভর্তি থেকে আলাদা। প্রিমিয়াম কন্টেন্ট এখনও চালু হয়নি।',error:'অ্যাক্সেস পাসের তথ্য উপলব্ধ নয়।'},hi:{title:'मेरे एक्सेस पास',courses:'पाठ्यक्रम पास',series:'टेस्ट सीरीज़ पास',note:'एक्सेस पास बैच नामांकन से अलग हैं। प्रीमियम सामग्री अभी सक्षम नहीं है।',error:'एक्सेस पास की जानकारी उपलब्ध नहीं है।'}};
export default async function EntitlementSummary({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(process.env.NODE_ENV==='production'||process.env.COMMERCE_PILOT!=='true'||account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale];
 const {data,error}=await account.client.from('learning_entitlements').select('student_id,course_id,series_id,starts_at,ends_at,revoked_at,source').eq('student_id',account.user.id).is('revoked_at',null).limit(500);
 if(error||!data)return <section className="info-panel"><h2>{t.title}</h2><p role="status">{t.error}</p></section>;
 const rows=data as Entitlement[],now=new Date(),courses=new Set<string>(),series=new Set<string>();
 for(const row of rows){if(row.course_id&&hasActiveEntitlement([row],account.user.id,{kind:'course',id:row.course_id},now))courses.add(row.course_id);if(row.series_id&&hasActiveEntitlement([row],account.user.id,{kind:'series',id:row.series_id},now))series.add(row.series_id);}
 return <section className="info-panel"><h2>{t.title}</h2><div className="student-metrics"><article><strong>{courses.size}</strong><span>{t.courses}</span></article><article><strong>{series.size}</strong><span>{t.series}</span></article></div><p className="note">{t.note} ({data.length}/500)</p></section>;
}
