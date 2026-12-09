import 'server-only';
import {assignmentAnalytics,type AssignmentMetricRow} from '../../../lib/learning/assignment-analytics';
const copy={
 en:{title:'Assignment performance',submitted:'Submissions',published:'Published results',pending:'Pending publication',average:'Average score',highest:'Highest',lowest:'Lowest',progress:'Publication progress',partial:'Partial dataset: metrics are limited to displayed submissions.',empty:'No published grades yet.',error:'Analytics temporarily unavailable.'},
 bn:{title:'অ্যাসাইনমেন্টের ফলাফল',submitted:'জমা',published:'প্রকাশিত ফল',pending:'প্রকাশ বাকি',average:'গড় নম্বর',highest:'সর্বোচ্চ',lowest:'সর্বনিম্ন',progress:'ফল প্রকাশের অগ্রগতি',partial:'আংশিক তথ্য: শুধু প্রদর্শিত জমার হিসাব।',empty:'এখনও ফল প্রকাশিত হয়নি।',error:'পরিসংখ্যান সাময়িকভাবে উপলব্ধ নয়।'},
 hi:{title:'असाइनमेंट प्रदर्शन',submitted:'जमा उत्तर',published:'प्रकाशित परिणाम',pending:'प्रकाशन बाकी',average:'औसत अंक',highest:'अधिकतम',lowest:'न्यूनतम',progress:'प्रकाशन प्रगति',partial:'आंशिक डेटा: केवल प्रदर्शित उत्तरों की गणना।',empty:'अभी परिणाम प्रकाशित नहीं हुए हैं।',error:'विश्लेषण अस्थायी रूप से उपलब्ध नहीं है।'}
} as const;
export default function AssignmentAnalyticsPanel({locale,rows,maximum,partial}:{locale:string;rows:AssignmentMetricRow[];maximum:number;partial:boolean}){
 const t=copy[locale as keyof typeof copy]??copy.en;
 let m;try{m=assignmentAnalytics(rows,maximum);}catch{return <p role="alert">{t.error}</p>;}
 const fmt=new Intl.NumberFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{maximumFractionDigits:1});
 const metrics=[{name:t.submitted,value:fmt.format(m.submitted)},{name:t.published,value:fmt.format(m.published)},{name:t.pending,value:fmt.format(m.pending)},{name:t.average,value:m.average===null?'—':fmt.format(m.average)+' / '+fmt.format(maximum)},{name:t.highest,value:m.highest===null?'—':fmt.format(m.highest)+' / '+fmt.format(maximum)},{name:t.lowest,value:m.lowest===null?'—':fmt.format(m.lowest)+' / '+fmt.format(maximum)}];
 return <section className="info-panel excellence-studio excellence-educator"><header className="excellence-hero"><h4>{t.title}</h4></header>{partial&&<p role="status">{t.partial}</p>}<div className="student-metrics excellence-metrics">{metrics.map(v=><article key={v.name}><strong>{v.value}</strong><span>{v.name}</span></article>)}</div>{m.submitted>0&&<label>{t.progress}: {fmt.format(100*m.published/m.submitted)}%<progress style={{width:'100%'}} max={m.submitted} value={m.published}/></label>}{m.published===0&&<p className="note">{t.empty}</p>}</section>;
}
