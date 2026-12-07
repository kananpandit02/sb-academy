import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import AssignmentForm from './assignment-form';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function AssignmentList({locale,account,batches=[]}:{locale:string;account:Account;batches?:{id:string;title:string}[]}){
 const teacher=account.profile.role==='educator';
 const {data,error}=await account.client.from('assignments').select('id,title,instructions,due_at,max_marks').order('created_at',{ascending:false}).limit(50);
 const ids=(data??[]).map(a=>a.id);
 const submissions=ids.length?await account.client.from('assignment_submissions').select('assignment_id,student_id,answer,marks,feedback').in('assignment_id',ids).limit(500):null;
 const format=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>Assignments</h2>{teacher&&<AssignmentForm locale={locale} kind="create" batches={batches}/>}
 {error||submissions?.error?<p role="alert">Assignments temporarily unavailable.</p>:!data?.length?<p>No assignments yet.</p>:data.map(a=>{
 const rows=(submissions?.data??[]).filter(s=>s.assignment_id===a.id);
 return <article key={a.id} style={{borderTop:'1px solid var(--line)',paddingBlock:16}}><h3>{a.title}</h3><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{a.instructions}</p><p>Deadline: {format.format(new Date(a.due_at))} IST · Maximum marks: {a.max_marks}</p>
 {teacher?<><h4>Submissions</h4>{!rows.length?<p>No submissions yet.</p>:rows.map(s=><section key={s.student_id}><p>Student: {s.student_id}</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{s.answer}</p>{s.marks!==null&&<p>Marks: {s.marks} · {s.feedback}</p>}<AssignmentForm locale={locale} kind="grade" id={a.id} student={s.student_id} max={a.max_marks}/></section>)}</>:rows.length?<><p>Submitted</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{rows[0].answer}</p>{rows[0].marks!==null&&<p>Marks: {rows[0].marks}/{a.max_marks} · {rows[0].feedback}</p>}</>:Date.parse(a.due_at)>Date.now()?<AssignmentForm locale={locale} kind="submit" id={a.id}/>:<p>Submission closed.</p>}</article>;
 })}</section>;
}
