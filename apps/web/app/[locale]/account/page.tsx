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
import {discoverWorkspaces} from '../../../lib/auth/workspace-memberships';
import {isWorkspaceRole} from '../../../lib/auth/workspace-cookie';
import {validateCurrentDevice} from '../../../lib/auth/device-session';
import {logout} from '../login/actions';
export const dynamic='force-dynamic';
const labels={en:{title:'Your account',pending:'Academic access is unavailable until your account is approved.',active:'Your account is active. Learning portals are under development.',privileged:'Your staff workspace is being prepared.',logout:'Sign out'},bn:{title:'আপনার অ্যাকাউন্ট',pending:'অ্যাকাউন্ট অনুমোদিত না হওয়া পর্যন্ত শিক্ষার সুবিধা পাওয়া যাবে না।',active:'আপনার অ্যাকাউন্ট সক্রিয়। শিক্ষার পোর্টাল নির্মাণাধীন।',privileged:'আপনার স্টাফ ওয়ার্কস্পেস প্রস্তুত করা হচ্ছে।',logout:'লগ আউট'},hi:{title:'आपका खाता',pending:'खाते की स्वीकृति तक शैक्षणिक सुविधाएँ उपलब्ध नहीं हैं।',active:'आपका खाता सक्रिय है। शिक्षण पोर्टल विकासाधीन हैं।',privileged:'आपका स्टाफ कार्यक्षेत्र तैयार किया जा रहा है।',logout:'साइन आउट'}};
export default async function Account({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{deviceStatus?:string|string[],workspaceError?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();
 const primary=await primaryAccount();if(!primary)redirect('/'+locale+'/login');
 const t=labels[locale];
 const {deviceStatus,workspaceError}=await searchParams;
 const account=await currentAccount();
 if(!account){
  const role=primary.profile.role;
  if(!isWorkspaceRole(role))redirect('/'+locale+'/login');
  return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel account-workspace"><WorkspaceSwitcher locale={locale} current={role} available={[]} denied reset/></div></PublicPage>;
 }
 const p=account.profile;
 const student=p.status==='active'&&p.role==='student';
 const staff=p.status==='active'&&['educator','admin','developer','super_admin'].includes(p.role);
 const factors=staff?await account.client.auth.mfa.listFactors():null;
 const assurance=staff?await account.client.auth.mfa.getAuthenticatorAssuranceLevel():null;
 const readyForWorkspace=student||Boolean(staff&&assurance&&!assurance.error&&assurance.data.currentLevel==='aal2');
 const pilot=process.env.NODE_ENV!=='production'&&process.env.AUTH_DEVICE_MANAGEMENT_PILOT==='true';
 const admitted=!pilot||!readyForWorkspace||await validateCurrentDevice();
 if(!admitted)return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel account-workspace"><p role="alert">{{en:'Register this device before opening your workspace.',bn:'ওয়ার্কস্পেস খোলার আগে এই ডিভাইস নিবন্ধন করুন।',hi:'कार्यक्षेत्र खोलने से पहले इस डिवाइस को पंजीकृत करें।'}[locale]}</p><DevicePanel locale={locale} status={typeof deviceStatus==='string'?deviceStatus:undefined}/><form action={logout.bind(null,locale)}><FormActionButton type="submit" pendingLabel={{en:"Signing out…",bn:"লগ আউট হচ্ছে…",hi:"साइन आउट हो रहा है…"}[locale]}>{t.logout}</FormActionButton></form></div></PublicPage>;
 const workspaces=await discoverWorkspaces();
 return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel account-workspace">{workspaces&&isWorkspaceRole(p.role)&&<WorkspaceSwitcher locale={locale} current={p.role} available={workspaces.available} denied={workspaceError==='1'}/>} {student&&<StudentDashboard locale={locale} account={account}/>} {!(student||(staff&&factors&&!factors.error&&assurance&&!assurance.error))&&<p>{p.status!=='active'?t.pending:p.role==='student'?t.active:t.privileged}</p>}{staff&&factors&&!factors.error&&assurance&&!assurance.error&&<MfaPanel locale={locale} factors={factors.data.all.map(f=>({id:f.id,status:f.status,factor_type:f.factor_type}))} assured={assurance.data.currentLevel==='aal2'}/>}{staff&&p.role==='educator'&&assurance&&!assurance.error&&assurance.data.currentLevel==='aal2'&&<TeacherStudio locale={locale}/>}{staff&&assurance&&!assurance.error&&assurance.data.currentLevel==='aal2'&&(p.role==='admin'||p.role==='developer'||p.role==='super_admin')&&<OperationsWorkspace locale={locale} role={p.role}/>}{(student||(staff&&assurance&&!assurance.error&&assurance.data.currentLevel==='aal2'))&&<DevicePanel locale={locale} status={typeof deviceStatus==='string'?deviceStatus:undefined}/>}<form action={logout.bind(null,locale)}><FormActionButton type="submit" pendingLabel={{en:'Signing out securely…',bn:'নিরাপদে লগ আউট হচ্ছে…',hi:'सुरक्षित रूप से साइन आउट हो रहा है…'}[locale]}>{t.logout}</FormActionButton></form></div></PublicPage>;
}
