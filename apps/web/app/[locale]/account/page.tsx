import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../components/public-page';
import {currentAccount} from '../../../lib/auth/server';
import MfaPanel from './mfa-panel';
import {logout} from '../login/actions';
export const dynamic='force-dynamic';
const labels={en:{title:'Your account',pending:'Academic access is unavailable until your account is approved.',active:'Your account is active. Learning portals are under development.',privileged:'Privileged portals are not enabled yet.',logout:'Sign out'},bn:{title:'আপনার অ্যাকাউন্ট',pending:'অ্যাকাউন্ট অনুমোদিত না হওয়া পর্যন্ত শিক্ষার সুবিধা পাওয়া যাবে না।',active:'আপনার অ্যাকাউন্ট সক্রিয়। শিক্ষার পোর্টাল নির্মাণাধীন।',privileged:'বিশেষাধিকারযুক্ত পোর্টাল এখনও চালু হয়নি।',logout:'লগ আউট'},hi:{title:'आपका खाता',pending:'खाते की स्वीकृति तक शैक्षणिक सुविधाएँ उपलब्ध नहीं हैं।',active:'आपका खाता सक्रिय है। शिक्षण पोर्टल विकासाधीन हैं।',privileged:'विशेषाधिकार प्राप्त पोर्टल अभी सक्षम नहीं हैं।',logout:'साइन आउट'}};
export default async function Account({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const account=await currentAccount();if(!account)redirect('/'+locale+'/login');
 const t=labels[locale],p=account.profile;
 const staff=p.status==='active'&&['educator','admin','developer','super_admin'].includes(p.role);
 const factors=staff?await account.client.auth.mfa.listFactors():null;
 const assurance=staff?await account.client.auth.mfa.getAuthenticatorAssuranceLevel():null;
 return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel"><p>{p.status!=='active'?t.pending:p.role==='student'?t.active:t.privileged}</p>{staff&&factors&&!factors.error&&assurance&&!assurance.error&&<MfaPanel locale={locale} factors={factors.data.all.map(f=>({id:f.id,status:f.status,factor_type:f.factor_type}))} assured={assurance.data.currentLevel==='aal2'}/>}<form action={logout.bind(null,locale)}><button className="button" type="submit">{t.logout}</button></form></div></PublicPage>;
}
