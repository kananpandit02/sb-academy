import 'server-only';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import {batchManagementEnabled} from '../../../lib/learning/batch-release-gate';
import AssessmentList from './assessment-list';
import AssignmentList from './assignment-list';
import AnnouncementForm from './announcement-form';
import AnnouncementList from './announcement-list';
import {MaterialUpload} from './material-controls';
import MaterialList from './material-list';
import LiveClassList from './live-class-list';
import TeacherCourseFilter from './teacher-course-filter';
import BatchSummary from './batch-summary';
import CourseLifecycle from './course-lifecycle';
import LiveClassForm from './live-class-form';
import SupportCentre from './support-centre';
import AcademicForms from './academic-forms';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
const copy={
 en:{title:'Teacher Studio',intro:'Your assigned courses and teaching batches.',courses:'Assigned courses',batches:'Teaching batches',empty:'No courses assigned yet.',noBatches:'No batches assigned yet.',error:'Teaching information is temporarily unavailable.',capacity:'Capacity',unlimited:'Not specified',draft:'Draft',published:'Published',archived:'Archived'},
 bn:{title:'শিক্ষক স্টুডিও',intro:'আপনার নির্ধারিত কোর্স ও শিক্ষার ব্যাচ।',courses:'নির্ধারিত কোর্স',batches:'শিক্ষার ব্যাচ',empty:'এখনও কোর্স নির্ধারিত হয়নি।',noBatches:'এখনও ব্যাচ নির্ধারিত হয়নি।',error:'শিক্ষার তথ্য সাময়িকভাবে উপলব্ধ নয়।',capacity:'আসনসংখ্যা',unlimited:'নির্ধারিত নয়',draft:'খসড়া',published:'প্রকাশিত',archived:'সংরক্ষিত'},
 hi:{title:'शिक्षक स्टूडियो',intro:'आपके आवंटित पाठ्यक्रम और शिक्षण बैच।',courses:'आवंटित पाठ्यक्रम',batches:'शिक्षण बैच',empty:'अभी कोई पाठ्यक्रम आवंटित नहीं है।',noBatches:'अभी कोई बैच आवंटित नहीं है।',error:'शिक्षण जानकारी अस्थायी रूप से उपलब्ध नहीं है।',capacity:'क्षमता',unlimited:'निर्धारित नहीं',draft:'प्रारूप',published:'प्रकाशित',archived:'संग्रहीत'}
};
export default async function TeacherStudio({locale}:{locale:keyof typeof copy}){
 const a=await privilegedAccount(['educator']);if(!a)return null;
 const t=copy[locale];
 const assigned=await a.client.from('course_educators').select('course_id').eq('educator_id',a.user.id).limit(100);
 const ids=assigned.data?.map(x=>x.course_id)??[];
 const [courses,batches]=ids.length?await Promise.all([
 a.client.from('courses').select('id,title,status,description,academic_level,teaching_locale').in('id',ids).order('title').limit(100),
 a.client.from('batches').select('id,title,course_id,capacity').in('course_id',ids).order('title').limit(100)
 ]):[null,null];
 const error=Boolean(assigned.error||courses?.error||batches?.error);
 const status:Record<string,string>={draft:t.draft,published:t.published,archived:t.archived};
 const labels={en:{overview:'Teaching overview',nav:'Teaching workspace navigation',create:'Create course or batch',assignments:'Assignments',assessments:'Tests & question bank',announcements:'Announcements',classes:'Live classes',materials:'Study materials',limit:'Showing up to 100 assigned records per category',course:'Course'},bn:{overview:'শিক্ষাদানের সারসংক্ষেপ',nav:'শিক্ষাদানের নেভিগেশন',create:'কোর্স বা ব্যাচ তৈরি করুন',assignments:'অ্যাসাইনমেন্ট',assessments:'পরীক্ষা ও প্রশ্নব্যাংক',announcements:'ঘোষণা',classes:'লাইভ ক্লাস',materials:'পাঠ্যসামগ্রী',limit:'প্রতি বিভাগে সর্বাধিক ১০০টি নির্ধারিত রেকর্ড',course:'কোর্স'},hi:{overview:'शिक्षण अवलोकन',nav:'शिक्षण कार्यक्षेत्र नेविगेशन',create:'पाठ्यक्रम या बैच बनाएँ',assignments:'असाइनमेंट',assessments:'परीक्षाएँ और प्रश्न बैंक',announcements:'घोषणाएँ',classes:'लाइव कक्षाएँ',materials:'अध्ययन सामग्री',limit:'प्रति श्रेणी अधिकतम 100 आवंटित रिकॉर्ड',course:'पाठ्यक्रम'}}[locale];
 const batchManagement=batchManagementEnabled();
 const courseRows=courses?.data??[],batchRows=batches?.data??[];
 const publishedBatches=batchRows.filter(b=>courseRows.some(c=>c.id===b.course_id&&c.status==='published'));
 const scheduleLabels={en:{title:'Next scheduled class',empty:'No upcoming scheduled classes.',error:'Class schedule unavailable.',view:'View teaching schedule'},bn:{title:'পরবর্তী নির্ধারিত ক্লাস',empty:'কোনো আসন্ন ক্লাস নেই।',error:'ক্লাসের সময়সূচি উপলব্ধ নয়।',view:'শিক্ষাদানের সময়সূচি দেখুন'},hi:{title:'अगली निर्धारित कक्षा',empty:'कोई आगामी कक्षा नहीं है।',error:'कक्षा समय-सारणी उपलब्ध नहीं है।',view:'शिक्षण समय-सारणी देखें'}}[locale];
 const upcomingQuery=publishedBatches.length?a.client.from('live_classes').select('id,title,starts_at').in('batch_id',publishedBatches.map(b=>b.id)).gte('starts_at',new Date().toISOString()):null;
 const upcoming=upcomingQuery&&!error?await (securedLiveClassesEnabled()?upcomingQuery.is('cancelled_at',null).is('actual_ended_at',null):upcomingQuery).order('starts_at').limit(1):null;
 const nextClass=upcoming?.data?.[0];
 const metrics=[{label:t.courses,value:courseRows.length},{label:t.published,value:courseRows.filter(c=>c.status==='published').length},{label:t.draft,value:courseRows.filter(c=>c.status==='draft').length},{label:t.batches,value:batchRows.length}];
 const sections=[['courses',t.courses],['batches',t.batches],['create',labels.create],['classes',labels.classes],['materials',labels.materials],['assignments',labels.assignments],['assessments',labels.assessments],['announcements',labels.announcements],['evaluation',{en:'Evaluation & results',bn:'মূল্যায়ন ও ফলাফল',hi:'मूल्यांकन और परिणाम'}[locale]]];
 return <section aria-label={t.title} className="student-workspace teacher-workspace learning-command-centre">
 <header className="student-hero teacher-hero"><div><p className="eyebrow">SΣB ACADEMY · {t.title}</p><h2>{{en:'Inspire. Teach. Transform.',bn:'অনুপ্রেরণা দিন। শেখান। বদলে দিন।',hi:'प्रेरित करें। सिखाएँ। बदलाव लाएँ।'}[locale]}</h2><p>{t.intro}</p>{!error&&<a className="student-hero-action" href="#teacher-create">{labels.create} →</a>}</div><svg className="student-hero-art" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="10" y="12" width="80" height="55" rx="8"/><path d="M50 67v20M30 87h40M22 52l17-20 17 12 22-23"/><circle cx="39" cy="32" r="3"/></svg></header>
 {error?<p role="alert">{t.error}</p>:<>
 <section className="info-panel"><h2>{labels.overview}</h2><div className="student-metrics">{metrics.map(m=><article key={m.label}><strong>{m.value}</strong><span>{m.label}</span></article>)}</div><p className="note">{labels.limit}</p></section>
 <section className="info-panel student-tools"><h2>{{en:'Teaching tools',bn:'শিক্ষাদানের উপকরণ',hi:'शिक्षण उपकरण'}[locale]}</h2><nav className="student-resource-nav student-tool-grid" aria-label={labels.nav}>{sections.map(([id,label],i)=><a key={id} href={'#teacher-'+id}><span className="student-tool-symbol" aria-hidden="true">{['▤','◎','＋','▷','▧','✓','≡','◉','✓'][i]}</span><span>{label}</span><span className="student-tool-arrow" aria-hidden="true">↗</span></a>)}</nav></section>
 <section className="info-panel teacher-next-class"><h2>{scheduleLabels.title}</h2>{upcoming?.error?<p role="status">{scheduleLabels.error}</p>:nextClass?<><h3>{nextClass.title}</h3><time dateTime={nextClass.starts_at}>{new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(nextClass.starts_at))} IST</time></>:<p>{scheduleLabels.empty}</p>}<a className="card-link" href="#teacher-classes">{scheduleLabels.view} →</a></section>
 <section id="teacher-courses" className="info-panel"><h2>{t.courses}</h2>{!courseRows.length?<p>{t.empty}</p>:<TeacherCourseFilter locale={locale} entries={courseRows.map(c=>({id:c.id,title:c.title,status:c.status,body:<><p className="note">{status[c.status]??c.status}</p><h3>{c.title}</h3><p>{c.academic_level} · {c.teaching_locale.toUpperCase()}</p>{c.status==='draft'&&<CourseLifecycle locale={locale} course={c} hasBatch={batchRows.some(b=>b.course_id===c.id)}/>}</>}))}/>}</section>
 <section id="teacher-batches" className="info-panel"><h2>{t.batches}</h2>{!batchRows.length?<p>{t.noBatches}</p>:<div className="teacher-course-list">{batchRows.map(b=><article key={b.id}><h3>{b.title}</h3><p>{labels.course}: {courseRows.find(c=>c.id===b.course_id)?.title??'—'}</p><p>{t.capacity}: {b.capacity??t.unlimited}</p>{batchManagement&&<BatchSummary key={b.id+':'+b.title+':'+b.capacity} locale={locale} batch={b} editable={courseRows.some(c=>c.id===b.course_id&&(c.status==='draft'||c.status==='published'))}/>}</article>)}</div>}</section>
 <div id="teacher-create"><AcademicForms locale={locale} courses={courseRows.filter(c=>c.status==='draft').map(c=>({id:c.id,title:c.title}))}/></div>
 <div id="teacher-classes"><LiveClassList locale={locale} account={a}/><LiveClassForm locale={locale} batches={publishedBatches}/></div>
 <div id="teacher-materials"><MaterialList locale={locale} account={a}/><MaterialUpload locale={locale} batches={publishedBatches} multiFormat={process.env.NODE_ENV!=='production'&&process.env.MATERIAL_MANAGEMENT_PILOT==='true'&&process.env.MATERIAL_FORMATS_PILOT==='true'}/></div>
 <div id="teacher-assignments"><AssignmentList locale={locale} account={a} batches={publishedBatches}/></div>
 <div id="teacher-assessments"><AssessmentList locale={locale} account={a} batches={publishedBatches}/></div>
 <div id="teacher-announcements"><AnnouncementList locale={locale} account={a}/><AnnouncementForm locale={locale} batches={publishedBatches}/></div>
 </>}
 <SupportCentre locale={locale} educator/>
 </section>;
}
