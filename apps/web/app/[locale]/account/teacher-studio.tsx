import 'server-only';
import AssessmentList from './assessment-list';
import AssignmentList from './assignment-list';
import AnnouncementForm from './announcement-form';
import AnnouncementList from './announcement-list';
import {MaterialUpload} from './material-controls';
import MaterialList from './material-list';
import LiveClassList from './live-class-list';
import CourseLifecycle from './course-lifecycle';
import LiveClassForm from './live-class-form';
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
 return <section aria-label={t.title} style={{display:'grid',gap:18,marginBlock:20}}><header className="info-panel"><p className="eyebrow">SΣB ACADEMY</p><h2>{t.title}</h2><p>{t.intro}</p></header>{error?<p role="alert">{t.error}</p>:<><section className="info-panel"><h2>{t.courses}</h2>{!courses?.data?.length?<p>{t.empty}</p>:<ul>{courses.data.map(c=><li key={c.id}>{c.title} — {status[c.status]??c.status}{c.status==='draft'&&<CourseLifecycle locale={locale} course={c} hasBatch={Boolean(batches?.data?.some(b=>b.course_id===c.id))}/>}</li>)}</ul>}</section><section className="info-panel"><h2>{t.batches}</h2>{!batches?.data?.length?<p>{t.noBatches}</p>:<ul>{batches.data.map(b=><li key={b.id}>{b.title} — {t.capacity}: {b.capacity??t.unlimited}</li>)}</ul>}</section><AnnouncementList locale={locale} account={a}/><AssignmentList locale={locale} account={a} batches={(batches?.data??[]).filter(b=>courses?.data?.some(c=>c.id===b.course_id&&c.status==='published'))}/><AssessmentList locale={locale} account={a} batches={(batches?.data??[]).filter(b=>courses?.data?.some(c=>c.id===b.course_id&&c.status==='published'))}/><AnnouncementForm locale={locale} batches={(batches?.data??[]).filter(b=>courses?.data?.some(c=>c.id===b.course_id&&c.status==='published'))}/><LiveClassList locale={locale} account={a}/><LiveClassForm locale={locale} batches={(batches?.data??[]).filter(b=>courses?.data?.some(c=>c.id===b.course_id&&c.status==='published'))}/><MaterialList locale={locale} account={a}/><MaterialUpload locale={locale} batches={(batches?.data??[]).filter(b=>courses?.data?.some(c=>c.id===b.course_id&&c.status==='published'))}/><AcademicForms locale={locale} courses={(courses?.data??[]).filter(c=>c.status==='draft').map(c=>({id:c.id,title:c.title}))}/></>}</section>;
}
