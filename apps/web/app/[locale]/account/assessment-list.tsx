import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import AssessmentForm from './assessment-form';
import AssessmentBuilder from './assessment-builder';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function AssessmentList({locale,account,batches=[]}:{locale:string;account:Account;batches?:{id:string;title:string}[]}){
 const c=account.client,teacher=account.profile.role==='educator';
 const [assessments,series,attempts]=await Promise.all([c.from('assessments').select('*').order('opens_at',{ascending:false}).limit(50),c.from('test_series').select('*').limit(100),c.from('assessment_attempts').select('*').limit(500)]);
 const bank=teacher?await c.rpc('list_question_bank'):null;
 const ids=(assessments.data??[]).map(a=>a.id),tids=(attempts.data??[]).map(t=>t.id);
 const [questions,answers]=await Promise.all([ids.length?c.from('assessment_questions').select('*').in('assessment_id',ids).order('position').limit(5000):null,tids.length?c.from('assessment_answers').select('*').in('attempt_id',tids).limit(5000):null]);
 const fmt=(v:string)=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
 return <section className="info-panel"><h2>Assessments &amp; test series</h2>{teacher&&<AssessmentBuilder locale={locale} batches={batches} series={series.data??[]} bank={bank?.data??[]}/>}
 {bank?.error||assessments.error||series.error||attempts.error||questions?.error||answers?.error?<p role="alert">Assessment information unavailable.</p>:(assessments.data??[]).map(a=>{
 const qs=(questions?.data??[]).filter(q=>q.assessment_id===a.id),ts=(attempts.data??[]).filter(t=>t.assessment_id===a.id),t=ts[0];
 const total=qs.reduce((n,q)=>n+q.marks,0);
 return <article key={a.id} style={{borderTop:'1px solid var(--line)',paddingBlock:16}}><h3>{a.title}</h3><p>{(series.data??[]).find(s=>s.id===a.series_id)?.title??'Independent test'} · {a.duration_minutes} minutes · {fmt(a.opens_at)} – {fmt(a.closes_at)}</p>
 {teacher?<><p>{a.published?'Published':'Draft'} · {qs.length} questions · {total} marks</p><ol>{qs.map(q=><li key={q.id}>{q.prompt} ({q.marks} marks)</li>)}</ol>{!a.published&&<AssessmentForm locale={locale} kind="publish" label="Publish reviewed draft"><input type="hidden" name="id" value={a.id}/></AssessmentForm>}
 {ts.filter(t=>t.submitted_at).map(t=><div key={t.id}><h4>Student {t.student_id}</h4><p>Score: {t.score??'Awaiting grading'}</p>{(answers?.data??[]).filter(x=>x.attempt_id===t.id).map(x=>{const q=qs.find(q=>q.id===x.question_id);return <div key={x.question_id}><p>{q?.prompt}: {x.answer} · {x.marks??'Ungraded'}</p>{q&&Array.isArray(q.options)&&!q.options.length&&<AssessmentForm locale={locale} kind="grade" label="Save marks"><input type="hidden" name="id" value={t.id}/><input type="hidden" name="question" value={q.id}/><label>Marks<input type="number" name="marks" min={0} max={q.marks} required/></label></AssessmentForm>}</div>;})}</div>)}</>:!t?<>{Date.now()>=Date.parse(a.opens_at)&&Date.now()<Date.parse(a.closes_at)?<AssessmentForm locale={locale} kind="start" label="Start exam"><input type="hidden" name="id" value={a.id}/></AssessmentForm>:<p>Exam not open.</p>}</>:t.submitted_at?<p>Submitted · Score: {t.score===null?'Awaiting grading':t.score+' / '+total}</p>:Date.now()>=Date.parse(t.deadline)?<p>Attempt expired.</p>:<><p>Submit by {fmt(t.deadline)}. Only one final submission is permitted.</p><AssessmentForm locale={locale} kind="submit" label="Submit final exam"><input type="hidden" name="id" value={t.id}/>{qs.map(q=><div key={q.id}><p>{q.position}. {q.prompt} ({q.marks} marks)</p>{Array.isArray(q.options)&&q.options.length?q.options.map((o:string,i:number)=><label key={i}><input type="radio" name={'q:'+q.id} value={i}/>{o}</label>):<textarea name={'q:'+q.id} maxLength={10000} aria-label={q.prompt}/>}</div>)}</AssessmentForm></>}
 </article>;})}</section>;
}
