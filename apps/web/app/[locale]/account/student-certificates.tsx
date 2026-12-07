import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'My certificates',empty:'No certificates have been issued.',error:'Certificate records unavailable.',issued:'Issued',revoked:'Revoked',valid:'Issued record',note:'Certificate issuance and public verification are not enabled in this pilot.'},bn:{title:'আমার শংসাপত্র',empty:'এখনও কোনো শংসাপত্র দেওয়া হয়নি।',error:'শংসাপত্রের তথ্য উপলব্ধ নয়।',issued:'প্রদান',revoked:'বাতিল',valid:'প্রদত্ত রেকর্ড',note:'এই পাইলটে শংসাপত্র প্রদান ও সর্বজনীন যাচাই চালু হয়নি।'},hi:{title:'मेरे प्रमाणपत्र',empty:'अभी कोई प्रमाणपत्र जारी नहीं हुआ है।',error:'प्रमाणपत्र रिकॉर्ड उपलब्ध नहीं हैं।',issued:'जारी',revoked:'रद्द',valid:'जारी रिकॉर्ड',note:'इस पायलट में प्रमाणपत्र जारी करना और सार्वजनिक सत्यापन सक्षम नहीं हैं।'}} as const;
export default async function StudentCertificates({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(process.env.NODE_ENV==='production'||process.env.CERTIFICATE_PILOT!=='true'||account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale],{data,error}=await account.client.from('learning_certificates').select('id,resource_title,issued_at,revoked_at').eq('student_id',account.user.id).order('issued_at',{ascending:false}).limit(50);
 const fmt=new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});
 return <section className="info-panel" id="student-certificates"><h2>{t.title}</h2>{error||!data?<p role="status">{t.error}</p>:!data.length?<p>{t.empty}</p>:<ul>{data.map(c=><li key={c.id}><h3>{c.resource_title}</h3><p>{t.issued}: {fmt.format(new Date(c.issued_at))} · {c.revoked_at?t.revoked:t.valid}</p><p className="note" style={{overflowWrap:'anywhere'}}>{c.id}</p></li>)}</ul>}<p className="note">{t.note}</p></section>;
}
