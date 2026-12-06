import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../components/public-page';
import {authConfigured} from '../../../lib/auth/server';
import {login} from './actions';
export const dynamic='force-dynamic';
const copy={
en:{title:'Sign in',email:'Email address',password:'Password',submit:'Sign in',closed:'For invited test accounts only. Public registration is closed.',error:'Unable to sign in. Check your details and try again.',unavailable:'Authentication is not configured.'},
bn:{title:'লগ ইন',email:'ইমেল ঠিকানা',password:'পাসওয়ার্ড',submit:'লগ ইন',closed:'শুধুমাত্র আমন্ত্রিত পরীক্ষামূলক অ্যাকাউন্টের জন্য। নিবন্ধন বন্ধ।',error:'লগ ইন সম্ভব হয়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',unavailable:'লগ ইন ব্যবস্থা প্রস্তুত নয়।'},
hi:{title:'साइन इन',email:'ईमेल पता',password:'पासवर्ड',submit:'साइन इन',closed:'केवल आमंत्रित परीक्षण खातों के लिए। सार्वजनिक पंजीकरण बंद है।',error:'साइन इन नहीं हो सका। विवरण जाँचकर फिर प्रयास करें।',unavailable:'प्रमाणीकरण अभी तैयार नहीं है।'}
};
export default async function Login({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=copy[locale],q=await searchParams,ready=authConfigured();
 return <PublicPage label="SΣB Academy" title={t.title}><div className="info-panel"><p>{t.closed}</p>{!ready?<p role="status">{t.unavailable}</p>:<form className="auth-form" action={login.bind(null,locale)}>{q.error&&<p role="alert">{t.error}</p>}<label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>{t.password}<input name="password" type="password" autoComplete="current-password" required maxLength={1024}/></label><button className="button" type="submit">{t.submit}</button></form>}</div></PublicPage>;
}
