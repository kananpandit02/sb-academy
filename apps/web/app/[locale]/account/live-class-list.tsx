import 'server-only';
import StudentClassAttendance from './student-class-attendance';
import {securedLiveClassesEnabled} from '../../../lib/learning/live-class-release-gate';
import RecordingLibrary from './recording-library';
import {RecordingUpload} from './recording-controls';
import ClassJoinButton from './class-join-button';
import ClassAttendance from './class-attendance';
import ClassSessionControls from './class-session-controls';
import ClassManagement from './class-management';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Upcoming live classes','No upcoming classes.','Join class','Class schedule unavailable.'],bn:['আসন্ন লাইভ ক্লাস','কোনো আসন্ন ক্লাস নেই।','ক্লাসে যোগ দিন','ক্লাসের সময়সূচি উপলব্ধ নয়।'],hi:['आगामी लाइव कक्षाएँ','कोई आगामी कक्षा नहीं।','कक्षा में शामिल हों','कक्षा समय-सारणी उपलब्ध नहीं है।']};
export default async function LiveClassList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale];
 const pilot=securedLiveClassesEnabled(),teacher=account.profile.role==='educator';
 const query=account.client.from('live_classes').select(pilot?'id,title,starts_at,ends_at,cancelled_at,revision,actual_started_at,actual_ended_at':'id,title,starts_at,ends_at');
 const now=new Date().toISOString();
 const upcoming=pilot&&teacher?query.or('ends_at.gte.'+now+',and(actual_started_at.not.is.null,actual_ended_at.is.null,cancelled_at.is.null)'):query.gte('ends_at',now);
 const {data,error}=await (pilot&&!teacher?upcoming.is('cancelled_at',null):upcoming).order('starts_at').limit(50);
 const rows=(data??[]) as unknown as {id:string;title:string;starts_at:string;ends_at:string;cancelled_at?:string|null;revision?:number;actual_started_at?:string|null;actual_ended_at?:string|null}[];
 const history=pilot&&teacher?await account.client.from('live_classes').select('id,title,starts_at,ends_at,actual_ended_at,cancelled_at').or('actual_ended_at.not.is.null,cancelled_at.not.is.null').order('starts_at',{ascending:false}).limit(50):null;
 const recordings=pilot&&process.env.NODE_ENV!=='production'&&process.env.RECORDING_PILOT==='true';
 const historyLabels={en:{title:'Class history',empty:'No completed or cancelled classes.',error:'Class history unavailable.'},bn:{title:'ক্লাসের ইতিহাস',empty:'সম্পন্ন বা বাতিল ক্লাস নেই।',error:'ক্লাসের ইতিহাস উপলব্ধ নয়।'},hi:{title:'कक्षा इतिहास',empty:'कोई पूर्ण या रद्द कक्षा नहीं।',error:'कक्षा इतिहास उपलब्ध नहीं है।'}}[locale];
 const cancelled={en:'Cancelled',bn:'বাতিল',hi:'रद्द'}[locale];
 const labels={en:{scheduled:'Scheduled',ongoing:'Ongoing',completed:'Completed',expired:'Scheduled time ended — awaiting closure'},bn:{scheduled:'নির্ধারিত',ongoing:'চলমান',completed:'সম্পন্ন',expired:'নির্ধারিত সময় শেষ — বন্ধ করা বাকি'},hi:{scheduled:'निर्धारित',ongoing:'जारी',completed:'पूर्ण',expired:'निर्धारित समय समाप्त — बंद करना बाकी'}}[locale];
 const format=new Intl.DateTimeFormat(locale==='en'?'en-IN':locale==='bn'?'bn-IN':'hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[3]}</p>:!rows.filter(c=>!pilot||(!c.cancelled_at&&!c.actual_ended_at)).length?<p>{t[1]}</p>:<ul>{rows.filter(c=>!pilot||(!c.cancelled_at&&!c.actual_ended_at)).map(c=><li key={c.id} style={{marginBlock:12}}><strong>{c.title}</strong><p>{format.format(new Date(c.starts_at))} – {format.format(new Date(c.ends_at))} IST</p>{pilot&&teacher&&!c.cancelled_at&&!c.actual_ended_at&&<ClassJoinButton key={c.id+':host:'+c.revision} educator id={c.id} locale={locale}/>}{pilot&&!teacher&&!c.cancelled_at&&!c.actual_ended_at&&Boolean(c.actual_started_at)&&Date.parse(c.ends_at)>Date.now()&&<ClassJoinButton key={c.id+':'+c.revision} id={c.id} locale={locale}/>}{pilot&&<p role="status">{c.cancelled_at?cancelled:c.actual_ended_at?labels.completed:c.actual_started_at?(Date.parse(c.ends_at)>Date.now()?labels.ongoing:labels.expired):labels.scheduled}</p>}{pilot&&teacher&&!c.cancelled_at&&!c.actual_started_at&&!c.actual_ended_at&&typeof c.revision==='number'&&Date.parse(c.starts_at)>Date.now()&&<ClassManagement key={c.id+':'+c.revision} locale={locale} item={{id:c.id,revision:c.revision,starts_at:c.starts_at,ends_at:c.ends_at}}/>}{pilot&&teacher&&!c.cancelled_at&&!c.actual_ended_at&&typeof c.revision==='number'&&(Boolean(c.actual_started_at)||(Date.parse(c.starts_at)<=Date.now()&&Date.parse(c.ends_at)>Date.now()))&&<ClassSessionControls key={c.id+':session:'+c.revision} locale={locale} id={c.id} revision={c.revision} started={Boolean(c.actual_started_at)} canStart={Date.parse(c.starts_at)<=Date.now()&&Date.parse(c.ends_at)>Date.now()} canExtend={Date.parse(c.ends_at)>Date.now()}/>}</li>)}</ul>}{history&&<section><h3>{historyLabels.title}</h3>{history.error?<p role="alert">{historyLabels.error}</p>:!history.data?.length?<p>{historyLabels.empty}</p>:<ul>{history.data.map(c=><li key={c.id}><strong>{c.title}</strong><p>{format.format(new Date(c.starts_at))} IST · {c.cancelled_at?cancelled:labels.completed}</p>{c.actual_ended_at&&!c.cancelled_at&&<><ClassAttendance id={c.id} locale={locale}/>{recordings&&<RecordingUpload id={c.id} locale={locale}/>}</>}</li>)}</ul>}</section>}{pilot&&!teacher&&<StudentClassAttendance locale={locale}/>} {recordings&&<RecordingLibrary locale={locale} account={account}/>}</section>;
}
