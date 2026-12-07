import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'Purchase history',empty:'No purchases yet.',unavailable:'Purchase history is unavailable.',course:'Course',series:'Test series',status:{created:'Created',pending:'Payment pending',paid:'Paid',failed:'Failed',cancelled:'Cancelled',refunded:'Refunded',partially_refunded:'Partially refunded',review:'Under review'}},bn:{title:'কেনাকাটার ইতিহাস',empty:'এখনও কোনো কেনাকাটা নেই।',unavailable:'কেনাকাটার তথ্য উপলব্ধ নয়।',course:'কোর্স',series:'টেস্ট সিরিজ',status:{created:'তৈরি হয়েছে',pending:'পেমেন্ট অপেক্ষমাণ',paid:'পরিশোধিত',failed:'ব্যর্থ',cancelled:'বাতিল',refunded:'ফেরত',partially_refunded:'আংশিক ফেরত',review:'পর্যালোচনাধীন'}},hi:{title:'खरीद इतिहास',empty:'अभी कोई खरीद नहीं है।',unavailable:'खरीद इतिहास उपलब्ध नहीं है।',course:'पाठ्यक्रम',series:'टेस्ट सीरीज़',status:{created:'बनाया गया',pending:'भुगतान लंबित',paid:'भुगतान हुआ',failed:'विफल',cancelled:'रद्द',refunded:'वापस किया गया',partially_refunded:'आंशिक वापसी',review:'समीक्षा में'}}} as const;
export default async function PurchaseHistory({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(process.env.NODE_ENV==='production'||process.env.COMMERCE_PILOT!=='true'||account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale],lang=locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN';
 const result=await account.client.from('purchase_orders').select('id,course_id,series_id,payable_paise,status,created_at,courses(title),test_series(title)').eq('student_id',account.user.id).order('created_at',{ascending:false}).limit(50);
 const money=new Intl.NumberFormat(lang,{style:'currency',currency:'INR'});
 const date=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'Asia/Kolkata'});
 return <section id="student-purchases" className="info-panel"><h2>{t.title}</h2>{result.error||!result.data?<p role="status">{t.unavailable}</p>:!result.data.length?<p>{t.empty}</p>:<div style={{display:'grid',gap:12}}>{result.data.map(o=>{
 const relation=o.course_id?o.courses:o.test_series;
 const title=(Array.isArray(relation)?relation[0]:relation) as {title?:string}|null;
 const status=t.status[o.status as keyof typeof t.status]??t.unavailable;
 return <article key={o.id} style={{border:'1px solid var(--line)',borderRadius:12,padding:14}}><h3>{title?.title??(o.course_id?t.course:t.series)}</h3><p>{money.format(o.payable_paise/100)} · {status}</p><p className="note">{date.format(new Date(o.created_at))} · {o.id.slice(0,8)}</p></article>;
 })}</div>}</section>;
}
