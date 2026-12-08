import 'server-only';
import {cache} from 'react';
import type {currentAccount} from '../../../lib/auth/server';
import {earnedMilestones} from '../../../lib/learning/milestones';
import {summarizeReleasedResults} from '../../../lib/learning/performance';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
// Both student panels render in the same request with the same scoped client.
export const loadReleasedResults=cache(async (client:Account['client'])=>client.rpc('student_performance'));
const labels={en:{title:'Learning performance',completed:'Released assessments',average:'Overall marks percentage',best:'Best test percentage',recent:'Recent released results',empty:'Your performance will appear after results are released.',unavailable:'Performance information unavailable.',note:'Based on released results only (up to 1000). This is not a course completion or mastery score.'},bn:{title:'শিক্ষার পারফরম্যান্স',completed:'প্রকাশিত পরীক্ষার ফল',average:'মোট নম্বরের শতাংশ',best:'সেরা পরীক্ষার শতাংশ',recent:'সাম্প্রতিক প্রকাশিত ফল',empty:'ফল প্রকাশের পরে পারফরম্যান্স দেখা যাবে।',unavailable:'পারফরম্যান্সের তথ্য উপলব্ধ নয়।',note:'শুধু প্রকাশিত ফলের ভিত্তিতে (সর্বাধিক ১০০০)। এটি কোর্স সম্পূর্ণতার মাপকাঠি নয়।'},hi:{title:'शिक्षण प्रदर्शन',completed:'जारी परीक्षा परिणाम',average:'कुल अंकों का प्रतिशत',best:'सर्वश्रेष्ठ परीक्षा प्रतिशत',recent:'हाल के जारी परिणाम',empty:'परिणाम जारी होने के बाद प्रदर्शन दिखाई देगा।',unavailable:'प्रदर्शन की जानकारी उपलब्ध नहीं है।',note:'केवल जारी परिणामों पर आधारित (अधिकतम 1000)। यह पाठ्यक्रम पूर्णता का माप नहीं है।'}} as const;
export default async function StudentPerformance({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale];
 const {data,error}=await loadReleasedResults(account.client);
 if(error||!Array.isArray(data))return <section className="info-panel"><h2>{t.title}</h2><p role="status">{t.unavailable}</p></section>;
 const summary=summarizeReleasedResults(data.slice(0,1000));
 const milestones=earnedMilestones(summary.completed,summary.bestPercentage);
 const awards={en:{title:'Learning milestones',first_result:'First released result',five_results:'Five released results',ten_results:'Ten released results',strong_result:'90% or above in a test',note:'Informational milestones, not academic certificates.'},bn:{title:'শেখার মাইলফলক',first_result:'প্রথম প্রকাশিত ফল',five_results:'পাঁচটি প্রকাশিত ফল',ten_results:'দশটি প্রকাশিত ফল',strong_result:'পরীক্ষায় ৯০% বা বেশি',note:'এগুলি শিক্ষার মাইলফলক, শংসাপত্র নয়।'},hi:{title:'शिक्षण उपलब्धियाँ',first_result:'पहला जारी परिणाम',five_results:'पाँच जारी परिणाम',ten_results:'दस जारी परिणाम',strong_result:'परीक्षा में 90% या अधिक',note:'ये शिक्षण उपलब्धियाँ हैं, प्रमाणपत्र नहीं।'}}[locale];
 const fmt=new Intl.NumberFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{maximumFractionDigits:1});
 const percent=(value:number|null)=>value===null?'—':fmt.format(value)+'%';
 return <section id="student-performance" className="info-panel"><h2>{t.title}</h2><div className="student-metrics"><article><strong>{summary.completed}</strong><span>{t.completed}</span></article><article><strong>{percent(summary.weightedPercentage)}</strong><span>{t.average}</span></article><article><strong>{percent(summary.bestPercentage)}</strong><span>{t.best}</span></article></div>
 {summary.completed===0?<p>{t.empty}</p>:<><h3>{t.recent}</h3><ul className="performance-results">{summary.recent.map(r=><li key={r.assessment_id}><span>{r.title}</span><strong>{fmt.format(r.score)}/{fmt.format(r.total)} · {percent(100*r.score/r.total)}</strong><progress aria-label={r.title} max={r.total} value={Math.max(0,r.score)}/></li>)}</ul></>}<p className="note">{t.note}</p>{milestones.length>0&&<section><h3>{awards.title}</h3><ul className="student-milestones">{milestones.map(id=><li key={id}><span aria-hidden="true">✓</span> {awards[id]}</li>)}</ul><p className="note">{awards.note}</p></section>}</section>;
}
