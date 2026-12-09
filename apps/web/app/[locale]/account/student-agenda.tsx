import 'server-only';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import {assignmentLifecycleEnabled} from '../../../lib/learning/assignment-release-gate';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'Upcoming academic activities',class:'Live class',assignment:'Assignment deadline',exam:'Exam opens',empty:'No upcoming activities in the next 7 days.',error:'Some activities could not be loaded.',note:'Upcoming dates only; check the full resource lists for current activities.'},bn:{title:'আসন্ন শিক্ষামূলক কার্যক্রম',class:'লাইভ ক্লাস',assignment:'অ্যাসাইনমেন্টের সময়সীমা',exam:'পরীক্ষা শুরু',empty:'আগামী ৭ দিনে কোনো আসন্ন কার্যক্রম নেই।',error:'কিছু কার্যক্রম লোড করা যায়নি।',note:'চলমান কার্যক্রমের জন্য সম্পূর্ণ তালিকা দেখুন।'},hi:{title:'आगामी शैक्षणिक गतिविधियाँ',class:'लाइव कक्षा',assignment:'असाइनमेंट की समय-सीमा',exam:'परीक्षा शुरू',empty:'अगले 7 दिनों में कोई आगामी गतिविधि नहीं है।',error:'कुछ गतिविधियाँ लोड नहीं हो सकीं।',note:'वर्तमान गतिविधियों के लिए पूरी सूची देखें।'}} as const;
export default async function StudentAgenda({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale],now=new Date(),start=now.toISOString(),end=new Date(now.getTime()+7*86400000).toISOString(),c=account.client;
 const classQuery=c.from('live_classes').select('id,title,starts_at').gte('starts_at',start).lt('starts_at',end);
 const pilot=securedLiveClassesEnabled();
 const assignmentQuery=c.from('assignments').select('id,title,due_at').gte('due_at',start).lt('due_at',end);
 const assignmentPilot=assignmentLifecycleEnabled();
 const [classes,assignments,exams]=await Promise.all([
 (pilot?classQuery.is('cancelled_at',null):classQuery).order('starts_at').limit(20),
 (assignmentPilot?assignmentQuery.eq('lifecycle','published'):assignmentQuery).order('due_at').limit(20),
 c.from('assessments').select('id,title,opens_at').eq('published',true).gte('opens_at',start).lt('opens_at',end).order('opens_at').limit(20)
 ]);
 const activities=[...(classes.data??[]).map(r=>({id:'class-'+r.id,title:r.title,at:r.starts_at,label:t.class,href:'#student-classes'})),...(assignments.data??[]).map(r=>({id:'assignment-'+r.id,title:r.title,at:r.due_at,label:t.assignment,href:'#student-assignments'})),...(exams.data??[]).map(r=>({id:'exam-'+r.id,title:r.title,at:r.opens_at,label:t.exam,href:'#student-assessments'}))].filter(r=>Number.isFinite(Date.parse(r.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(0,10);
 const failed=classes.error||assignments.error||exams.error;
 const fmt=new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel" id="student-agenda"><h2>{t.title}</h2>{failed&&<p role="status">{t.error}</p>}{!failed&&!activities.length&&<p>{t.empty}</p>}<ul className="student-agenda-list">{activities.map(r=><li key={r.id}><small>{r.label}</small><a href={r.href}>{r.title}</a><time dateTime={r.at}>{fmt.format(new Date(r.at))} IST</time></li>)}</ul><p className="note">{t.note}</p></section>;
}
