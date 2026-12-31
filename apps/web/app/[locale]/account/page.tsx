import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {FormActionButton} from '../../../components/action-button';
import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../components/public-page';
import {currentAccount,primaryAccount} from '../../../lib/auth/server';
import OperationsWorkspace from './operations-workspace';
import TeacherStudio from './teacher-studio';
import StudentDashboard from './student-dashboard';
import MfaPanel from './mfa-panel';
import DevicePanel from './device-panel';
import WorkspaceSwitcher from './workspace-switcher';
import WorkspaceShell from './workspace-shell';
import {discoverWorkspaces} from '../../../lib/auth/workspace-memberships';
import {isWorkspaceRole} from '../../../lib/auth/workspace-cookie';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {acceptInvitation} from '../admin-v1/team/actions';
import {logout} from '../login/actions';
import {WEB_STUDENT_APP_ENABLED} from '../../../lib/feature-flags';
export const dynamic='force-dynamic';
const labels={en:{title:'Your account',pending:'Academic access is unavailable. Check your registration or account status.',active:'Your account is active. Learning portals are under development.',privileged:'Your staff workspace is being prepared.',logout:'Sign out'},bn:{title:'আপনার অ্যাকাউন্ট',pending:'শিক্ষার সুবিধা এখন পাওয়া যাচ্ছে না। আপনার নিবন্ধন বা অ্যাকাউন্টের অবস্থা যাচাই করুন।',active:'আপনার অ্যাকাউন্ট সক্রিয়। শিক্ষার পোর্টাল নির্মাণাধীন।',privileged:'আপনার স্টাফ ওয়ার্কস্পেস প্রস্তুত করা হচ্ছে।',logout:'লগ আউট'},hi:{title:'आपका खाता',pending:'शैक्षणिक पहुँच उपलब्ध नहीं है। अपना पंजीकरण या खाते की स्थिति जाँचें।',active:'आपका खाता सक्रिय है। शिक्षण पोर्टल विकासाधीन हैं।',privileged:'आपका स्टाफ कार्यक्षेत्र तैयार किया जा रहा है।',logout:'साइन आउट'}};
export default async function Account({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{deviceStatus?:string|string[],workspaceError?:string,invite?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();
 const primary=await primaryAccount();if(!primary)redirect('/'+locale+(WEB_STUDENT_APP_ENABLED?'/login':'/student'));
 const t=labels[locale];
 const {deviceStatus,workspaceError,invite}=await searchParams;
 const [account,workspaces]=await Promise.all([currentAccount(),discoverWorkspaces()]);
 if(!account){
  const role=primary.profile.role;
  if(!WEB_STUDENT_APP_ENABLED&&role==='student')redirect('/'+locale+'/student');
  if(!isWorkspaceRole(role))redirect('/'+locale+'/login');
  return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel account-workspace"><WorkspaceSwitcher locale={locale} current={role} available={[]} denied reset/></div></PublicPage>;
 }
 const p=account.profile;
 if(!WEB_STUDENT_APP_ENABLED&&p.role==='student')redirect('/'+locale+'/student');
 const student=p.status==='active'&&p.role==='student';
 const staff=p.status==='active'&&['educator','admin','developer','super_admin'].includes(p.role);
 const {data:team}=p.status==='active'?await primary.client.rpc('sb_admin_team',{op:'mine'}):{data:null};
 const inviteText={
  en:['Admin invitation','Verify MFA to accept your invitation.','Accept admin invitation','Invitation unavailable. Ask for a new invitation.'],
  bn:['অ্যাডমিন আমন্ত্রণ','আমন্ত্রণ গ্রহণ করতে MFA যাচাই করুন।','আমন্ত্রণ গ্রহণ করুন','আমন্ত্রণ পাওয়া যায়নি। নতুন আমন্ত্রণের অনুরোধ করুন।'],
  hi:['एडमिन आमंत्रण','आमंत्रण स्वीकार करने के लिए MFA पूरा करें।','आमंत्रण स्वीकार करें','आमंत्रण उपलब्ध नहीं है। नया आमंत्रण माँगें।']
 }[locale];
 const assured=account.claims.aal==='aal2';
 const factors=account.user.factors??[];
 if(staff&&assured&&(p.role==='admin'||p.role==='super_admin')&&team!=='invited'){
  redirect('/'+locale+'/admin-v1');
 }
 const readyForWorkspace=student||(staff&&assured);
 const pilot=deviceManagementEnabled();
 const admitted=!pilot||!readyForWorkspace||await validateCurrentDevice();
 if(!admitted)return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel account-workspace"><p role="alert">{{en:'Register this device before opening your workspace.',bn:'ওয়ার্কস্পেস খোলার আগে এই ডিভাইস নিবন্ধন করুন।',hi:'कार्यक्षेत्र खोलने से पहले इस डिवाइस को पंजीकृत करें।'}[locale]}</p><DevicePanel locale={locale} status={typeof deviceStatus==='string'?deviceStatus:undefined}/><form action={logout.bind(null,locale)}><FormActionButton type="submit" pendingLabel={{en:"Signing out…",bn:"লগ আউট হচ্ছে…",hi:"साइन आउट हो रहा है…"}[locale]}>{t.logout}</FormActionButton></form></div></PublicPage>;
 const switcher=workspaces&&isWorkspaceRole(p.role)?<WorkspaceSwitcher locale={locale} current={p.role} available={workspaces.available} denied={workspaceError==='1'}/>:null;
 if(!isWorkspaceRole(p.role))redirect('/'+locale+'/login');
 return <WorkspaceShell locale={locale} role={p.role} showAcademic={readyForWorkspace} switcher={switcher} security={<>{(student||(staff&&assured))&&<DevicePanel locale={locale} status={typeof deviceStatus==='string'?deviceStatus:undefined}/>}<form action={logout.bind(null,locale)}><FormActionButton type="submit" pendingLabel={{en:'Signing out securely…',bn:'নিরাপদে লগ আউট হচ্ছে…',hi:'सुरक्षित रूप से साइन आउट हो रहा है…'}[locale]}>{t.logout}</FormActionButton></form></>}>
 {student&&<StudentDashboard locale={locale} account={account}/>}
 {!student&&!staff&&<p>{p.status!=='active'?t.pending:p.role==='student'?t.active:t.privileged}</p>}
 {invite==='failed'&&<p role="alert">{inviteText[3]}</p>}
 {team==='invited'&&<section className="info-panel"><h2>{inviteText[0]}</h2>
 {assured?<form action={acceptInvitation.bind(null,locale)}><button className="button">{inviteText[2]}</button></form>:<p>{inviteText[1]}</p>}</section>}
 {(staff||team==='invited'||team==='member')&&<MfaPanel locale={locale} factors={factors.map(f=>({id:f.id,status:f.status,factor_type:f.factor_type}))} assured={assured}/>}
 {staff&&p.role==='educator'&&assured&&<TeacherStudio locale={locale}/>}
 {staff&&assured&&(p.role==='admin'||p.role==='developer'||p.role==='super_admin')&&<OperationsWorkspace locale={locale} role={p.role}/>}
 </WorkspaceShell>;
}
