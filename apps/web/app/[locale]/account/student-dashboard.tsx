import 'server-only';
import AssessmentList from './assessment-list';
import AssignmentList from './assignment-list';
import AnnouncementList from './announcement-list';
import MaterialList from './material-list';
import LiveClassList from './live-class-list';
import EnrollmentButton from './enrollment-button';
import type {currentAccount} from '../../../lib/auth/server';
const copy={
 en:{title:'Student workspace',welcome:'Welcome to your learning journey',courses:'Available courses',enrollments:'Your enrollments',empty:'No published courses yet.',noEnrollment:'You have no enrollments yet.',unavailable:'Academic information is temporarily unavailable.',level:'Academic level',language:'Teaching language',status:'Enrollment status',batch:'Batch'},
 bn:{title:'শিক্ষার্থী ওয়ার্কস্পেস',welcome:'আপনার শেখার যাত্রায় স্বাগতম',courses:'উপলব্ধ কোর্স',enrollments:'আপনার ভর্তি',empty:'এখনও কোনো প্রকাশিত কোর্স নেই।',noEnrollment:'এখনও কোনো ভর্তি নেই।',unavailable:'শিক্ষার তথ্য সাময়িকভাবে উপলব্ধ নয়।',level:'শিক্ষার স্তর',language:'শিক্ষার ভাষা',status:'ভর্তির অবস্থা',batch:'ব্যাচ'},
 hi:{title:'विद्यार्थी कार्यक्षेत्र',welcome:'आपकी सीखने की यात्रा में स्वागत है',courses:'उपलब्ध पाठ्यक्रम',enrollments:'आपके नामांकन',empty:'अभी कोई प्रकाशित पाठ्यक्रम नहीं है।',noEnrollment:'अभी कोई नामांकन नहीं है।',unavailable:'शैक्षणिक जानकारी अस्थायी रूप से उपलब्ध नहीं है।',level:'शैक्षणिक स्तर',language:'शिक्षण भाषा',status:'नामांकन स्थिति',batch:'बैच'}
};
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function StudentDashboard({locale,account}:{locale:keyof typeof copy;account:Account}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=copy[locale],client=account.client;
 const [catalog,enrollments]=await Promise.all([
 client.from('courses').select('id,title,description,academic_level,teaching_locale,is_free').eq('status','published').order('title').limit(50),
 client.from('enrollments').select('batch_id,status,batches(title)').eq('student_id',account.user.id).order('created_at',{ascending:false}).limit(50)
 ]);
 const languages:Record<string,string>={en:'English',bn:'বাংলা',hi:'हिन्दी'};
 const statuses:Record<string,Record<string,string>>={en:{pending:'Pending',approved:'Approved',rejected:'Rejected',withdrawn:'Withdrawn'},bn:{pending:'অপেক্ষমাণ',approved:'অনুমোদিত',rejected:'প্রত্যাখ্যাত',withdrawn:'প্রত্যাহৃত'},hi:{pending:'लंबित',approved:'स्वीकृत',rejected:'अस्वीकृत',withdrawn:'वापस लिया गया'}};
 return <section style={{display:'grid',gap:20}} aria-label={t.title}>
 <header className="info-panel"><p className="eyebrow">SΣB ACADEMY</p><h2>{t.title}</h2><p>{t.welcome}{account.profile.display_name?' — '+account.profile.display_name:''}.</p></header>
 <AnnouncementList locale={locale} account={account}/><AssignmentList locale={locale} account={account}/><AssessmentList locale={locale} account={account}/><LiveClassList locale={locale} account={account}/><MaterialList locale={locale} account={account}/><section className="info-panel"><h2>{t.enrollments}</h2>{enrollments.error?<p role="alert">{t.unavailable}</p>:!enrollments.data.length?<p>{t.noEnrollment}</p>:<ul>{enrollments.data.map(e=><li key={e.batch_id}>{(Array.isArray(e.batches)?e.batches[0]?.title:(e.batches as {title?:string}|null)?.title)??t.batch} — {statuses[locale][e.status]??t.status}</li>)}</ul>}</section>
 <section className="info-panel"><h2>{t.courses}</h2>{catalog.error?<p role="alert">{t.unavailable}</p>:!catalog.data.length?<p>{t.empty}</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:16}}>{catalog.data.map(c=><article key={c.id} style={{border:'1px solid currentColor',borderRadius:16,padding:16}}><h3>{c.title}</h3><p>{c.description}</p><p className="note">{t.level}: {c.academic_level} · {t.language}: {languages[c.teaching_locale]??c.teaching_locale}</p>{c.is_free&&<EnrollmentButton locale={locale} id={c.id}/>}</article>)}</div>}</section>
 </section>;
}
