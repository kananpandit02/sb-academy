import 'server-only';
import ClassSessionControls from './class-session-controls';
import ClassManagement from './class-management';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Upcoming live classes','No upcoming classes.','Join class','Class schedule unavailable.'],bn:['আসন্ন লাইভ ক্লাস','কোনো আসন্ন ক্লাস নেই।','ক্লাসে যোগ দিন','ক্লাসের সময়সূচি উপলব্ধ নয়।'],hi:['आगामी लाइव कक्षाएँ','कोई आगामी कक्षा नहीं।','कक्षा में शामिल हों','कक्षा समय-सारणी उपलब्ध नहीं है।']};
export default async function LiveClassList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale];
 const pilot=process.env.NODE_ENV!=='production'&&process.env.LIVE_CLASS_PILOT==='true',teacher=account.profile.role==='educator';
 const query=account.client.from('live_classes').select(pilot?'id,title,starts_at,ends_at,meet_url,cancelled_at,revision,actual_started_at,actual_ended_at':'id,title,starts_at,ends_at,meet_url');
 const now=new Date().toISOString();
 const upcoming=pilot&&teacher?query.or('ends_at.gte.'+now+',and(actual_started_at.not.is.null,actual_ended_at.is.null,cancelled_at.is.null)'):query.gte('ends_at',now);
 const {data,error}=await (pilot&&!teacher?upcoming.is('cancelled_at',null):upcoming).order('starts_at').limit(50);
 const rows=(data??[]) as unknown as {id:string;title:string;starts_at:string;ends_at:string;meet_url:string;cancelled_at?:string|null;revision?:number;actual_started_at?:string|null;actual_ended_at?:string|null}[];
 const cancelled={en:'Cancelled',bn:'বাতিল',hi:'रद्द'}[locale];
 const labels={en:{scheduled:'Scheduled',ongoing:'Ongoing',completed:'Completed',expired:'Scheduled time ended — awaiting closure'},bn:{scheduled:'নির্ধারিত',ongoing:'চলমান',completed:'সম্পন্ন',expired:'নির্ধারিত সময় শেষ — বন্ধ করা বাকি'},hi:{scheduled:'निर्धारित',ongoing:'जारी',completed:'पूर्ण',expired:'निर्धारित समय समाप्त — बंद करना बाकी'}}[locale];
 const format=new Intl.DateTimeFormat(locale==='en'?'en-IN':locale==='bn'?'bn-IN':'hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[3]}</p>:!rows.length?<p>{t[1]}</p>:<ul>{rows.map(c=><li key={c.id} style={{marginBlock:12}}><strong>{c.title}</strong><p>{format.format(new Date(c.starts_at))} – {format.format(new Date(c.ends_at))} IST</p>{!c.cancelled_at&&!c.actual_ended_at&&(!pilot||teacher||Boolean(c.actual_started_at)&&Date.parse(c.ends_at)>Date.now())&&/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(c.meet_url)&&<a className="button" href={c.meet_url} target="_blank" rel="noopener noreferrer">{t[2]}</a>}{pilot&&<p role="status">{c.cancelled_at?cancelled:c.actual_ended_at?labels.completed:c.actual_started_at?(Date.parse(c.ends_at)>Date.now()?labels.ongoing:labels.expired):labels.scheduled}</p>}{pilot&&teacher&&!c.cancelled_at&&!c.actual_started_at&&!c.actual_ended_at&&typeof c.revision==='number'&&Date.parse(c.starts_at)>Date.now()&&<ClassManagement key={c.id+':'+c.revision} locale={locale} item={{id:c.id,revision:c.revision,starts_at:c.starts_at,ends_at:c.ends_at}}/>}{pilot&&teacher&&!c.cancelled_at&&!c.actual_ended_at&&typeof c.revision==='number'&&(Boolean(c.actual_started_at)||(Date.parse(c.starts_at)<=Date.now()&&Date.parse(c.ends_at)>Date.now()))&&<ClassSessionControls key={c.id+':session:'+c.revision} locale={locale} id={c.id} revision={c.revision} started={Boolean(c.actual_started_at)} canStart={Date.parse(c.starts_at)<=Date.now()&&Date.parse(c.ends_at)>Date.now()} canExtend={Date.parse(c.ends_at)>Date.now()}/>}</li>)}</ul>}</section>;
}
