import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import AssessmentForm from './assessment-form';
import ExamAttempt from './exam-attempt';
import AssessmentBuilder from './assessment-builder';
import AdvancedQuestionBuilder from './advanced-question-builder';
import AdvancedQuestionLibrary from './advanced-question-library';
import QuestionBankWorkspace from './question-bank-workspace';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
export default async function AssessmentList({locale,account,batches=[]}:{locale:string;account:Account;batches?:{id:string;title:string}[]}){
 const c=account.client,teacher=account.profile.role==='educator';
 const [assessments,series,attempts]=await Promise.all([c.from('assessments').select('*').order('opens_at',{ascending:false}).limit(50),c.from('test_series').select('*').limit(100),c.from('assessment_attempts').select('id,assessment_id,student_id,deadline,submitted_at').limit(500)]);
 const bank=teacher?await c.rpc('list_question_bank'):null;
 const ids=(assessments.data??[]).map(a=>a.id),tids=(attempts.data??[]).map(t=>t.id);
 const [questions,answers]=await Promise.all([ids.length?c.from('assessment_questions').select('*').in('assessment_id',ids).order('position').limit(5000):null,tids.length?c.from('assessment_answers').select('attempt_id,question_id,answer').in('attempt_id',tids).limit(5000):null]);
 const [scores,marks,performance]=await Promise.all([c.rpc('visible_assessment_scores'),c.rpc('visible_answer_marks'),teacher?null:c.rpc('student_performance')]);
 const scoreMap=new Map<string,number|null>((scores.data??[]).map((x:{attempt_id:string;score:number|null})=>[x.attempt_id,x.score]));
 const markMap=new Map<string,number|null>((marks.data??[]).map((x:{attempt_id:string;question_id:string;marks:number|null})=>[x.attempt_id+':'+x.question_id,x.marks]));
 const fmt=(v:string)=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
 return <section className="info-panel"><h2>Assessments &amp; test series</h2>{teacher&&process.env.NODE_ENV!=='production'&&process.env.QUESTION_BANK_MANAGEMENT_PILOT==='true'&&<QuestionBankWorkspace locale={locale}/>}{teacher&&process.env.NODE_ENV!=='production'&&process.env.ADVANCED_QUESTION_PILOT==='true'&&<><AdvancedQuestionBuilder locale={locale}/><AdvancedQuestionLibrary locale={locale}/></>}{teacher&&<AssessmentBuilder locale={locale} batches={batches} series={series.data??[]} bank={bank?.data??[]}/>}
 {scores.error||marks.error||performance?.error||bank?.error||assessments.error||series.error||attempts.error||questions?.error||answers?.error?<p role="alert">Assessment information unavailable.</p>:(assessments.data??[]).map(a=>{
 const qs=(questions?.data??[]).filter(q=>q.assessment_id===a.id),ts=(attempts.data??[]).filter(t=>t.assessment_id===a.id),t=ts[0];
 const total=qs.reduce((n,q)=>n+q.marks,0);
 return <article key={a.id} style={{borderTop:'1px solid var(--line)',paddingBlock:16}}><h3>{a.title}</h3><p>{(series.data??[]).find(s=>s.id===a.series_id)?.title??'Independent test'} · {a.duration_minutes} minutes · {fmt(a.opens_at)} – {fmt(a.closes_at)}</p>
 {teacher?<><p>{a.published?'Published':'Draft'} · {qs.length} questions · {total} marks</p><ol>{qs.map(q=><li key={q.id}>{q.prompt} ({q.marks} marks)</li>)}</ol>{!a.published&&<AssessmentForm locale={locale} kind="publish" label="Publish reviewed draft"><input type="hidden" name="id" value={a.id}/></AssessmentForm>}
 {a.published&&<p>{a.results_released_at?'Results released':'Results withheld until educator release'}</p>}{a.published&&!a.results_released_at&&Date.now()>=Date.parse(a.closes_at)&&<AssessmentForm locale={locale} kind="release" label="Finalize expired attempts and release graded results"><input type="hidden" name="id" value={a.id}/></AssessmentForm>}{ts.filter(t=>t.submitted_at).map(t=><div key={t.id}><h4>Student {t.student_id}</h4><p>Score: {scoreMap.get(t.id)??'Awaiting grading'}</p>{(answers?.data??[]).filter(x=>x.attempt_id===t.id).map(x=>{const q=qs.find(q=>q.id===x.question_id);return <div key={x.question_id}><p>{q?.prompt}: {x.answer} · {markMap.get(x.attempt_id+':'+x.question_id)??'Ungraded'}</p>{!a.results_released_at&&q&&Array.isArray(q.options)&&!q.options.length&&<AssessmentForm locale={locale} kind="grade" label="Save marks"><input type="hidden" name="id" value={t.id}/><input type="hidden" name="question" value={q.id}/><label>Marks<input type="number" name="marks" min={0} max={q.marks} required/></label></AssessmentForm>}</div>;})}</div>)}</>:!t?<>{Date.now()>=Date.parse(a.opens_at)&&Date.now()<Date.parse(a.closes_at)?<AssessmentForm locale={locale} kind="start" label="Start exam"><input type="hidden" name="id" value={a.id}/></AssessmentForm>:<p>Exam not open.</p>}</>:t.submitted_at?<p>Submitted · {a.results_released_at?'Score: '+(scoreMap.get(t.id)??'Awaiting grading')+' / '+total:'Results not released yet'}</p>: <ExamAttempt key={t.id} locale={locale} id={t.id} deadline={t.deadline} questions={qs} initial={Object.fromEntries((answers?.data??[]).filter(x=>x.attempt_id===t.id).map(x=>[x.question_id,x.answer]))}/>}
 </article>;})}{!teacher&&!performance?.error&&<section><h3>Your released results</h3>{!performance?.data?.length?<p>No released results yet.</p>:<><p>Completed graded assessments: {performance.data.length}</p><ul>{performance.data.map((r:{assessment_id:string;title:string;score:number;total:number})=><li key={r.assessment_id}>{r.title}: {r.score}/{r.total} ({Math.round(100*r.score/Math.max(1,r.total))}%)</li>)}</ul></>}</section>}</section>;
}
