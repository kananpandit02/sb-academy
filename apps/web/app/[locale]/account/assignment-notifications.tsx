import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import AssignmentNotificationRead from './assignment-notification-read';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:{title:'Result notifications',unread:'Unread',event:'Assignment result published',view:'View assignment results',empty:'No result notifications yet.',limited:'Showing the latest 20 notifications.',failed:'Notifications temporarily unavailable.'},bn:{title:'ফলাফলের বিজ্ঞপ্তি',unread:'অপঠিত',event:'অ্যাসাইনমেন্টের ফল প্রকাশিত',view:'অ্যাসাইনমেন্টের ফল দেখুন',empty:'এখনও ফলাফলের বিজ্ঞপ্তি নেই।',limited:'সর্বশেষ ২০টি বিজ্ঞপ্তি দেখানো হচ্ছে।',failed:'বিজ্ঞপ্তি সাময়িকভাবে উপলব্ধ নয়।'},hi:{title:'परिणाम सूचनाएँ',unread:'अपठित',event:'असाइनमेंट परिणाम प्रकाशित',view:'असाइनमेंट परिणाम देखें',empty:'अभी कोई परिणाम सूचना नहीं है।',limited:'नवीनतम 20 सूचनाएँ दिखाई जा रही हैं।',failed:'सूचनाएँ अस्थायी रूप से उपलब्ध नहीं हैं।'}};
export default async function AssignmentNotifications({locale,account}:{locale:keyof typeof copy;account:Account}){
 if(account.profile.role!=='student'||account.profile.status!=='active'||process.env.NODE_ENV==='production'||process.env.ASSIGNMENT_LIFECYCLE_PILOT!=='true'||process.env.ASSIGNMENT_GRADE_PILOT!=='true'||process.env.ASSIGNMENT_NOTIFICATION_PILOT!=='true')return null;
 const t=copy[locale],c=account.client;
 const [inbox,unread]=await Promise.all([c.from('assignment_result_notifications').select('id,assignment_id,published_at,read_at').eq('student_id',account.user.id).order('published_at',{ascending:false}).order('id',{ascending:false}).limit(20),c.from('assignment_result_notifications').select('id',{count:'exact',head:true}).eq('student_id',account.user.id).is('read_at',null)]);
 if(inbox.error||unread.error)return <section className="info-panel" id="student-notifications"><h2>{t.title}</h2><p role="alert">{t.failed}</p></section>;
 const ids=[...new Set(inbox.data.map(n=>n.assignment_id))];
 const assignments=ids.length?await c.from('assignments').select('id,title').in('id',ids):null;
 if(assignments?.error)return <section className="info-panel" id="student-notifications"><h2>{t.title}</h2><p role="alert">{t.failed}</p></section>;
 const titles=new Map((assignments?.data??[]).map(a=>[a.id,a.title]));
 const fmt=new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel" id="student-notifications"><h2>{t.title}</h2><p role="status">{t.unread}: {unread.count??'—'}</p>{!inbox.data.length?<p>{t.empty}</p>:<ul style={{display:'grid',gap:12,paddingInlineStart:20}}>{inbox.data.map(n=><li key={n.id}><strong>{t.event}{!n.read_at?' · '+t.unread:''}</strong>{titles.has(n.assignment_id)&&<p>{titles.get(n.assignment_id)}</p>}<p><time dateTime={n.published_at}>{fmt.format(new Date(n.published_at))} IST</time></p><a href="#student-assignments">{t.view}</a>{!n.read_at&&<AssignmentNotificationRead locale={locale} id={n.id}/>}</li>)}</ul>}{inbox.data.length===20&&<p className="note">{t.limited}</p>}</section>;
}
