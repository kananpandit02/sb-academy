import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import {summarizeReleasedResults} from '../../../lib/learning/performance';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'Learning performance',completed:'Released assessments',average:'Overall marks percentage',best:'Best test percentage',recent:'Recent released results',empty:'Your performance will appear after results are released.',unavailable:'Performance information unavailable.',note:'Based on released results only (up to 1000). This is not a course completion or mastery score.'},bn:{title:'শিক্ষার পারফরম্যান্স',completed:'প্রকাশিত পরীক্ষার ফল',average:'মোট নম্বরের শতাংশ',best:'সেরা পরীক্ষার শতাংশ',recent:'সাম্প্রতিক প্রকাশিত ফল',empty:'ফল প্রকাশের পরে পারফরম্যান্স দেখা যাবে।',unavailable:'পারফরম্যান্সের তথ্য উপলব্ধ নয়।',note:'শুধু প্রকাশিত ফলের ভিত্তিতে (সর্বাধিক ১০০০)। এটি কোর্স সম্পূর্ণতার মাপকাঠি নয়।'},hi:{title:'शिक्षण प्रदर्शन',completed:'जारी परीक्षा परिणाम',average:'कुल अंकों का प्रतिशत',best:'सर्वश्रेष्ठ परीक्षा प्रतिशत',recent:'हाल के जारी परिणाम',empty:'परिणाम जारी होने के बाद प्रदर्शन दिखाई देगा।',unavailable:'प्रदर्शन की जानकारी उपलब्ध नहीं है।',note:'केवल जारी परिणामों पर आधारित (अधिकतम 1000)। यह पाठ्यक्रम पूर्णता का माप नहीं है।'}} as const;
export default async function StudentPerformance({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale];
 const {data,error}=await account.client.rpc('student_performance');
 if(error||!Array.isArray(data))return <section className="info-panel"><h2>{t.title}</h2><p role="status">{t.unavailable}</p></section>;
 const summary=summarizeReleasedResults(data.slice(0,1000));
 const fmt=new Intl.NumberFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{maximumFractionDigits:1});
 const percent=(value:number|null)=>value===null?'—':fmt.format(value)+'%';
 return <section id="student-performance" className="info-panel"><h2>{t.title}</h2><div className="student-metrics"><article><strong>{summary.completed}</strong><span>{t.completed}</span></article><article><strong>{percent(summary.weightedPercentage)}</strong><span>{t.average}</span></article><article><strong>{percent(summary.bestPercentage)}</strong><span>{t.best}</span></article></div>
 {summary.completed===0?<p>{t.empty}</p>:<><h3>{t.recent}</h3><ul className="performance-results">{summary.recent.map(r=><li key={r.assessment_id}><span>{r.title}</span><strong>{fmt.format(r.score)}/{fmt.format(r.total)} · {percent(100*r.score/r.total)}</strong><progress aria-label={r.title} max={r.total} value={Math.max(0,r.score)}/></li>)}</ul></>}<p className="note">{t.note}</p></section>;
}
