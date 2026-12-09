import 'server-only';
import {assignmentLifecycleEnabled,assignmentGradeEnabled} from '../../../lib/learning/assignment-release-gate';
import type {currentAccount} from '../../../lib/auth/server';
import AssignmentForm from './assignment-form';
import AssignmentAnalyticsPanel from './assignment-analytics-panel';
import AssignmentGradingWorkspace from './assignment-grading-workspace';
import {AssignmentDocumentUpload,AssignmentDocumentDownload} from './assignment-document-controls';
import {AssignmentDraftForm,AssignmentEditor,type AssignmentRow} from './assignment-editor';
type ListRow=Omit<AssignmentRow,'lifecycle'|'revision'>&Partial<Pick<AssignmentRow,'lifecycle'|'revision'>>;
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function AssignmentList({locale,account,batches=[]}:{locale:string;account:Account;batches?:{id:string;title:string}[]}){
 const teacher=account.profile.role==='educator';
 const lifecycleEnabled=assignmentLifecycleEnabled();
 const {data:raw,error}=await account.client.from('assignments').select(lifecycleEnabled?'id,title,instructions,due_at,max_marks,lifecycle,revision':'id,title,instructions,due_at,max_marks').order('created_at',{ascending:false}).limit(50);
 const data=raw as unknown as ListRow[]|null;
 const grading=assignmentGradeEnabled();
 const documents=lifecycleEnabled&&process.env.NODE_ENV!=='production'&&process.env.ASSIGNMENT_DOCUMENT_PILOT==='true';
 const ids=(data??[]).map(a=>a.id);
 const submissions=ids.length?await account.client.from('assignment_submissions').select('assignment_id,student_id,answer,marks,feedback').in('assignment_id',ids).limit(500):null;
 const attachments=documents&&ids.length?await account.client.from('assignment_attachments').select('assignment_id,student_id,file_format').in('assignment_id',ids).not('finalized_at','is',null).limit(500):null;
 const attached=new Map((attachments?.data??[]).map(d=>[d.assignment_id+':'+d.student_id,d.file_format]));
 const attachmentNotice={en:'Some document submissions could not be loaded. Refresh before grading.',bn:'কিছু নথি লোড করা যায়নি। মূল্যায়নের আগে রিফ্রেশ করুন।',hi:'कुछ दस्तावेज़ लोड नहीं हुए। मूल्यांकन से पहले रीफ्रेश करें।'}[locale as 'en'|'bn'|'hi']??'Document submissions unavailable.';
 const documentIncomplete=Boolean(attachments?.error)||(attachments?.data?.length??0)>=500;
 const truncated=teacher&&(submissions?.data?.length??0)>=500;
 const t={en:{draft:'Draft',published:'Published',archived:'Archived',limit:'Showing up to 500 submissions. Editing is restricted until all submissions can be checked.',title:'Assignments'},bn:{draft:'খসড়া',published:'প্রকাশিত',archived:'আর্কাইভ',limit:'সর্বাধিক ৫০০টি জমা দেখানো হচ্ছে। সব জমা যাচাই না হওয়া পর্যন্ত সম্পাদনা সীমিত।',title:'অ্যাসাইনমেন্ট'},hi:{draft:'प्रारूप',published:'प्रकाशित',archived:'संग्रहित',limit:'अधिकतम 500 उत्तर दिख रहे हैं। सभी उत्तर जाँचे जाने तक संपादन सीमित है।',title:'असाइनमेंट'}}[locale as 'en'|'bn'|'hi']??{draft:'Draft',published:'Published',archived:'Archived',limit:'Showing up to 500 submissions.',title:'Assignments'};
 const format=new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>{t.title}</h2>{teacher&&(lifecycleEnabled?<AssignmentDraftForm locale={locale} batches={batches}/>:<AssignmentForm locale={locale} kind="create" batches={batches}/>)}{truncated&&<p role="status">{t.limit}</p>}{documentIncomplete&&<p role="alert">{attachmentNotice}</p>}
 {error||submissions?.error?<p role="alert">Assignments temporarily unavailable.</p>:!data?.length?<p>No assignments yet.</p>:data.map(a=>{
 const rows=(submissions?.data??[]).filter(s=>s.assignment_id===a.id);
 return <article key={a.id} style={{borderTop:'1px solid var(--line)',paddingBlock:16}}><h3>{a.title}</h3>{lifecycleEnabled&&a.lifecycle&&<p className="note">{t[a.lifecycle]}</p>}<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{a.instructions}</p><p>Deadline: {format.format(new Date(a.due_at))} IST · Maximum marks: {a.max_marks}</p>
 {lifecycleEnabled&&teacher&&a.lifecycle&&typeof a.revision==='number'&&<AssignmentEditor key={a.id+':'+a.revision} locale={locale} item={a as AssignmentRow} hasSubmissions={truncated||rows.length>0}/>}
 {teacher&&grading&&<AssignmentAnalyticsPanel locale={locale} rows={rows.map(s=>({student_id:s.student_id,marks:s.marks}))} maximum={a.max_marks} partial={truncated}/>}
 {teacher?<><h4>Submissions</h4>{!rows.length?<p>No submissions yet.</p>:rows.map(s=><section key={s.student_id}><p>Student: {s.student_id}</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{s.answer}</p>{s.marks!==null&&<p>Marks: {s.marks} · {s.feedback}</p>}{documents&&attached.has(a.id+':'+s.student_id)&&<AssignmentDocumentDownload locale={locale} id={a.id} student={s.student_id}/>}{!grading&&!documentIncomplete&&<AssignmentForm locale={locale} kind="grade" id={a.id} student={s.student_id} max={a.max_marks}/>}</section>)}{grading&&!documentIncomplete&&rows.length>0&&a.lifecycle!=='draft'&&<AssignmentGradingWorkspace locale={locale} id={a.id} max={a.max_marks} submissions={rows.map(s=>({student_id:s.student_id,marks:s.marks}))} canPublish={a.lifecycle==='archived'||(a.lifecycle==='published'&&Date.parse(a.due_at)<=Date.now())}/>}</>:rows.length?<><p>Submitted</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{rows[0].answer}</p>{documents&&attached.has(a.id+':'+rows[0].student_id)&&<AssignmentDocumentDownload locale={locale} id={a.id} student={rows[0].student_id}/>}{rows[0].marks!==null&&<p>Marks: {rows[0].marks}/{a.max_marks} · {rows[0].feedback}</p>}</>:(!lifecycleEnabled||a.lifecycle==='published')&&Date.parse(a.due_at)>Date.now()?<><AssignmentForm locale={locale} kind="submit" id={a.id}/>{documents&&!documentIncomplete&&<AssignmentDocumentUpload locale={locale} id={a.id}/>}</>:<p>Submission closed.</p>}</article>;
 })}</section>;
}
