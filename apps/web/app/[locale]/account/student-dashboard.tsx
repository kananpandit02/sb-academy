import 'server-only';
import {advancedResultsEnabled} from '../../../lib/learning/advanced-results-release-gate';
import {advancedStudentExamEnabled} from '../../../lib/learning/advanced-exam-release-gate';
import {independentSeriesEnabled} from '../../../lib/learning/test-series-release-gate';
import {AdvancedStudentResults} from './advanced-results';
import AssessmentList from './assessment-list';
import AdvancedStudentExamCatalog from './advanced-student-exam-catalog';
import IndependentSeriesCatalog from './independent-series-catalog';
import IndependentSeriesProgress from './independent-series-progress';
import AssignmentList from './assignment-list';
import AssignmentNotifications from './assignment-notifications';
import AnnouncementList from './announcement-list';
import MaterialList from './material-list';
import LiveClassList from './live-class-list';
import SupportCentre from './support-centre';
import StudentProfile from './student-profile';
import StudentCertificates from './student-certificates';
import StudentAgenda from './student-agenda';
import StudentPerformance from './student-performance';
import PurchaseHistory from './purchase-history';
import EntitlementSummary from './entitlement-summary';
import CourseDiscovery from './course-discovery';
import CourseOffer,{type CourseOfferData} from './course-offer';
import type {currentAccount} from '../../../lib/auth/server';
const copy={
 en:{title:'Student workspace',welcome:'Welcome to your learning journey',courses:'Available courses',enrollments:'My courses',empty:'No published courses yet.',noEnrollment:'You have no enrollments yet.',unavailable:'Academic information is temporarily unavailable.',level:'Academic level',language:'Teaching language',status:'Enrollment status',batch:'Batch'},
 bn:{title:'শিক্ষার্থী ওয়ার্কস্পেস',welcome:'আপনার শেখার যাত্রায় স্বাগতম',courses:'উপলব্ধ কোর্স',enrollments:'আমার কোর্স',empty:'এখনও কোনো প্রকাশিত কোর্স নেই।',noEnrollment:'এখনও কোনো ভর্তি নেই।',unavailable:'শিক্ষার তথ্য সাময়িকভাবে উপলব্ধ নয়।',level:'শিক্ষার স্তর',language:'শিক্ষার ভাষা',status:'ভর্তির অবস্থা',batch:'ব্যাচ'},
 hi:{title:'विद्यार्थी कार्यक्षेत्र',welcome:'आपकी सीखने की यात्रा में स्वागत है',courses:'उपलब्ध पाठ्यक्रम',enrollments:'मेरे पाठ्यक्रम',empty:'अभी कोई प्रकाशित पाठ्यक्रम नहीं है।',noEnrollment:'अभी कोई नामांकन नहीं है।',unavailable:'शैक्षणिक जानकारी अस्थायी रूप से उपलब्ध नहीं है।',level:'शैक्षणिक स्तर',language:'शिक्षण भाषा',status:'नामांकन स्थिति',batch:'बैच'}
};
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function StudentDashboard({locale,account}:{locale:keyof typeof copy;account:Account}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=copy[locale],client=account.client;
 const [catalog,enrollments]=await Promise.all([
 client.from('courses').select('id,title,description,academic_level,teaching_locale,is_free').eq('status','published').order('title').limit(50),
 client.from('enrollments').select('batch_id,status,batches(title,course_id)').eq('student_id',account.user.id).order('created_at',{ascending:false}).limit(50)
 ]);
 const seriesEnabled=independentSeriesEnabled();
 const advancedExamPilot=advancedStudentExamEnabled();
 const seriesLabel={en:'Test series',bn:'টেস্ট সিরিজ',hi:'टेस्ट सीरीज़'}[locale];
 const overview={en:{heading:'Learning overview',approved:'My courses',pending:'Pending approvals',catalog:'Available courses',limited:'Showing up to 50 records per category',nav:'Jump to learning resources',announcements:'Announcements',assignments:'Assignments',assessments:'Tests & results',classes:'Live classes',materials:'Study materials'},bn:{heading:'শিক্ষার সারসংক্ষেপ',approved:'আমার কোর্স',pending:'অনুমোদনের অপেক্ষায়',catalog:'উপলব্ধ কোর্স',limited:'প্রতি বিভাগে সর্বাধিক ৫০টি রেকর্ড দেখানো হচ্ছে',nav:'শিক্ষার উপকরণে যান',announcements:'ঘোষণা',assignments:'অ্যাসাইনমেন্ট',assessments:'পরীক্ষা ও ফলাফল',classes:'লাইভ ক্লাস',materials:'পাঠ্যসামগ্রী'},hi:{heading:'शिक्षण अवलोकन',approved:'मेरे पाठ्यक्रम',pending:'स्वीकृति लंबित',catalog:'उपलब्ध पाठ्यक्रम',limited:'प्रति श्रेणी अधिकतम 50 रिकॉर्ड दिखाए जा रहे हैं',nav:'शिक्षण संसाधनों पर जाएँ',announcements:'घोषणाएँ',assignments:'असाइनमेंट',assessments:'परीक्षा एवं परिणाम',classes:'लाइव कक्षाएँ',materials:'अध्ययन सामग्री'}}[locale];
 const activeCourses=new Set(enrollments.error?[]:enrollments.data.filter(e=>e.status==='approved').map(e=>{const b=Array.isArray(e.batches)?e.batches[0]:e.batches;return (b as {course_id?:string}|null)?.course_id;}).filter(Boolean));
 const metrics=[{label:overview.approved,value:enrollments.error?null:activeCourses.size},{label:overview.pending,value:enrollments.error?null:enrollments.data.filter(e=>e.status==='pending').length},{label:overview.catalog,value:catalog.error?null:catalog.data.length}];
 const courseNames=new Map((catalog.data??[]).map(c=>[c.id,c.title]));
 const enrollmentGroups=['approved','pending','rejected','withdrawn'];
 const pilot=process.env.NODE_ENV!=='production'&&process.env.COMMERCE_PILOT==='true';
 const offers:CourseOfferData[]=catalog.error?[]:catalog.data;
 if(pilot&&offers.length){const commercial=await client.from('courses').select('id,access_model,price_paise').in('id',offers.map(c=>c.id));if(!commercial.error&&commercial.data){const byId=new Map(commercial.data.map(row=>[row.id,row]));for(const offer of offers){const details=byId.get(offer.id);if(details){offer.access_model=details.access_model;offer.price_paise=details.price_paise;}}}}
 const statuses:Record<string,Record<string,string>>={en:{pending:'Awaiting approval',approved:'Enrolled',rejected:'Rejected',withdrawn:'Withdrawn'},bn:{pending:'অনুমোদনের অপেক্ষায়',approved:'ভর্তি হয়েছে',rejected:'প্রত্যাখ্যাত',withdrawn:'প্রত্যাহৃত'},hi:{pending:'स्वीकृति लंबित',approved:'नामांकित',rejected:'अस्वीकृत',withdrawn:'वापस लिया गया'}};
 return <section className="student-workspace learning-command-centre" aria-label={t.title}>
 <header className="student-hero"><div><p className="eyebrow">SΣB ACADEMY · {t.title}</p><h2>{t.welcome}{account.profile.display_name?' — '+account.profile.display_name:''}.</h2><p>{{en:'Every equation is a new opportunity to discover.',bn:'প্রতিটি সমীকরণ নতুন আবিষ্কারের সুযোগ।',hi:'हर समीकरण एक नई खोज का अवसर है।'}[locale]}</p><a className="student-hero-action" href={activeCourses.size?'#student-enrollments':'#student-catalog'}>{activeCourses.size?t.enrollments:t.courses} <span aria-hidden="true">→</span></a></div><svg className="student-hero-art" aria-hidden="true" viewBox="0 0 180 160"><circle cx="90" cy="80" r="58" fill="none" stroke="currentColor" opacity=".35"/><ellipse cx="90" cy="80" rx="82" ry="31" transform="rotate(-35 90 80)" fill="none" stroke="currentColor" opacity=".65"/><ellipse cx="90" cy="80" rx="82" ry="31" transform="rotate(35 90 80)" fill="none" stroke="currentColor" opacity=".65"/><text x="90" y="104" textAnchor="middle" fontSize="68" fill="currentColor" fontFamily="serif">Σ</text></svg></header>
 <section className="info-panel student-overview"><h2>{overview.heading}</h2><div className="student-metrics">{metrics.map(m=><article key={m.label}><strong>{m.value===null?'—':m.value}</strong><span>{m.label}</span></article>)}</div><p className="note">{overview.limited}</p></section>
 <section className="info-panel student-tools"><h2>{overview.nav}</h2> <nav className="student-resource-nav student-tool-grid" aria-label={overview.nav}>{([['enrollments',t.enrollments],['catalog',t.courses],['classes',overview.classes],['materials',overview.materials],['assignments',overview.assignments],['assessments',overview.assessments],...(seriesEnabled?[['test-series',seriesLabel]]:[]),['announcements',overview.announcements],['support',{en:'Help & Support',bn:'সহায়তা ও সমর্থন',hi:'सहायता एवं समर्थन'}[locale]]]).map(([id,label])=><a key={id} href={'#student-'+id}><span className="student-tool-symbol" aria-hidden="true">{{enrollments:"▤",catalog:"▦",classes:"▷",materials:"▧",assignments:"✓",assessments:"≡","test-series":"∑",announcements:"◉"}[id]??"→"}</span><span>{label}</span><span className="student-tool-arrow" aria-hidden="true">↗</span></a>)}</nav></section>
 <StudentAgenda locale={locale} account={account}/>
 <EntitlementSummary locale={locale} account={account}/>
 <AssignmentNotifications locale={locale} account={account}/>
 <StudentPerformance locale={locale} account={account}/>{advancedExamPilot&&advancedResultsEnabled()&&<AdvancedStudentResults/>}
 <PurchaseHistory locale={locale} account={account}/>
 <StudentCertificates locale={locale} account={account}/>
 <StudentProfile locale={locale} account={account}/>
 <SupportCentre locale={locale}/>

 {seriesEnabled&&<><IndependentSeriesCatalog locale={locale}/><IndependentSeriesProgress locale={locale} account={account}/></>}
 <div id="student-announcements"><AnnouncementList locale={locale} account={account}/></div><div id="student-assignments"><AssignmentList locale={locale} account={account}/></div><div id="student-assessments"><AssessmentList locale={locale} account={account}/>{advancedExamPilot&&<AdvancedStudentExamCatalog locale={locale} recoveryEnabled={process.env.NODE_ENV!=='production'&&process.env.ADVANCED_EXAM_RECOVERY_PILOT==='true'} attachmentEnabled={process.env.NODE_ENV!=='production'&&process.env.ADVANCED_EXAM_ATTACHMENT_PILOT==='true'}/>}</div><div id="student-classes"><LiveClassList locale={locale} account={account}/></div><div id="student-materials"><MaterialList locale={locale} account={account}/></div><section id="student-enrollments" className="info-panel"><h2>{t.enrollments}</h2>{enrollments.error?<p role="alert">{t.unavailable}</p>:!enrollments.data.length?<p>{t.noEnrollment}</p>:<div className="student-enrollment-cards">{[...enrollments.data].sort((a,b)=>{const rank=(status:string)=>{const n=enrollmentGroups.indexOf(status);return n<0?99:n;};return rank(a.status)-rank(b.status);}).map(e=>{const batch=(Array.isArray(e.batches)?e.batches[0]:e.batches) as {title?:string;course_id?:string}|null;const course=batch?.course_id?courseNames.get(batch.course_id):undefined;return <article key={e.batch_id} className="student-enrollment-card"><div><h3>{course??batch?.title??t.batch}</h3>{course&&batch?.title&&<p className="note">{t.batch}: {batch.title}</p>}</div><span className="student-enrollment-status" data-status={e.status}>{statuses[locale][e.status]??t.status}</span>{e.status==='approved'&&<a href="#student-materials">{{en:'Study materials',bn:'পাঠ্যসামগ্রী',hi:'अध्ययन सामग्री'}[locale]} →</a>}</article>;})}</div>}</section>
 <section id="student-catalog" className="info-panel"><h2>{t.courses}</h2>{catalog.error?<p role="alert">{t.unavailable}</p>:!catalog.data.length?<p>{t.empty}</p>:<CourseDiscovery locale={locale} entries={offers.map(c=>({id:c.id,title:c.title,description:c.description,level:c.academic_level,language:c.teaching_locale,body:<CourseOffer key={c.id} course={c} locale={locale} enrolled={activeCourses.has(c.id)}/>}))}/>}</section>
 </section>;
}
