import 'server-only';
import {type Locale} from '@sb/i18n';
import {certificatesEnabled} from '../../../lib/learning/certificate-release-gate';
import type {currentAccount} from '../../../lib/auth/server';
import StudentCertificateCriteria from './student-certificate-criteria';

type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={
 en:{title:'My certificates',empty:'No certificates have been issued.',error:'Certificate records are unavailable.',issued:'Issued',revoked:'Revoked',completed:'Completed',pdf:'Download certificate PDF'},
 bn:{title:'আমার শংসাপত্র',empty:'এখনও কোনো শংসাপত্র দেওয়া হয়নি।',error:'শংসাপত্রের তথ্য উপলব্ধ নয়।',issued:'প্রদান',revoked:'বাতিল',completed:'সম্পন্ন',pdf:'শংসাপত্রের PDF ডাউনলোড করুন'},
 hi:{title:'मेरे प्रमाणपत्र',empty:'अभी कोई प्रमाणपत्र जारी नहीं हुआ है।',error:'प्रमाणपत्र रिकॉर्ड उपलब्ध नहीं हैं।',issued:'जारी',revoked:'रद्द',completed:'पूर्ण',pdf:'प्रमाणपत्र PDF डाउनलोड करें'},
};
export default async function StudentCertificates({account,locale}:{account:Account;locale:Locale}){
 if(!certificatesEnabled()||account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale];
 const {data,error}=await account.client.from('learning_certificates')
  .select('id,resource_title,issued_at,revoked_at,completion_date,course_id')
  .eq('student_id',account.user.id).order('issued_at',{ascending:false}).limit(50);
 const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Asia/Kolkata'});
 return <section className="info-panel" id="student-certificates">
  <h2>{t.title}</h2>
  {error||!data?<p role="alert">{t.error}</p>:!data.length?<p>{t.empty}</p>:<ul>{data.map(c=><li key={c.id}>
   <h3>{c.resource_title}</h3>
   <p>{t.issued} {date.format(new Date(c.issued_at))}{c.revoked_at?' · '+t.revoked:''}</p>
   {c.completion_date&&<p>{t.completed} {date.format(new Date(c.completion_date+'T00:00:00Z'))}</p>}
   {!c.revoked_at&&c.course_id&&c.completion_date&&<a className="button" href={`/${locale}/account/certificates/${c.id}`}>{t.pdf}</a>}
  </li>)}</ul>}
  <StudentCertificateCriteria locale={locale}/>
 </section>;
}
