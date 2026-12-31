import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import SubmitButton from './submit-button';
import {authConfigured} from '../../../lib/auth/server';
import {googleLogin,login} from './actions';
import PasswordField from './password-field';
export const dynamic='force-dynamic';
const copy={
en:{title:'Sign in',email:'Email address',password:'Password',submit:'Sign in',closed:'For invited test accounts only. Public registration is closed.',error:'Unable to sign in. Check your details and try again.',unavailable:'Authentication is not configured.'},
bn:{title:'লগ ইন',email:'ইমেল ঠিকানা',password:'পাসওয়ার্ড',submit:'লগ ইন',closed:'শুধুমাত্র আমন্ত্রিত পরীক্ষামূলক অ্যাকাউন্টের জন্য। নিবন্ধন বন্ধ।',error:'লগ ইন সম্ভব হয়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',unavailable:'লগ ইন ব্যবস্থা প্রস্তুত নয়।'},
hi:{title:'साइन इन',email:'ईमेल पता',password:'पासवर्ड',submit:'साइन इन',closed:'केवल आमंत्रित परीक्षण खातों के लिए। सार्वजनिक पंजीकरण बंद है।',error:'साइन इन नहीं हो सका। विवरण जाँचकर फिर प्रयास करें।',unavailable:'प्रमाणीकरण अभी तैयार नहीं है।'}
};
const extra={
en:{welcome:'Welcome back.',intro:'Continue your learning journey.',show:'Show',hide:'Hide',pending:'Signing in…',security:'Secure account authentication',tag:'Beyond the Blackboard. Beyond Boundaries.'},
bn:{welcome:'স্বাগতম।',intro:'আপনার শেখার যাত্রা চালিয়ে যান।',show:'দেখুন',hide:'লুকান',pending:'লগ ইন হচ্ছে…',security:'নিরাপদ অ্যাকাউন্ট যাচাইকরণ',tag:'শ্রেণিকক্ষের বাইরে, সীমানার বাইরে।'},
hi:{welcome:'स्वागत है।',intro:'अपनी सीखने की यात्रा जारी रखें।',show:'दिखाएँ',hide:'छिपाएँ',pending:'साइन इन हो रहा है…',security:'सुरक्षित खाता प्रमाणीकरण',tag:'कक्षा से परे, सीमाओं से परे।'}
};
export default async function Login({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=copy[locale],e=extra[locale],q=await searchParams,ready=authConfigured();
 return <main id="main" className="login-shell">
 <aside className="login-brand"><img src="/brand/sb-aurora.svg" width="72" height="72" alt=""/><p className="eyebrow">SΣB ACADEMY</p><div className="auth-orbits" aria-hidden="true"><span/><span/><span/><b>Σ</b></div><p className="login-tagline">{e.tag}</p><div className="login-symbol" aria-hidden="true">∑</div></aside>
 <section className="login-card"><p className="auth-kicker">SΣB ACADEMY</p><h1>{e.welcome}</h1><p className="note">{e.intro}</p>
 {!ready?<p role="status" className="login-status">{t.unavailable}</p>:<>
 {q.error&&<p className="login-alert" role="alert">{t.error}</p>}
 {process.env.AUTH_GOOGLE_ENABLED!=='false'&&<form action={googleLogin.bind(null,locale)}><button type="submit" className="aurora-google"><b aria-hidden="true">G</b>{{en:'Continue with Google',bn:'Google দিয়ে লগ ইন',hi:'Google से साइन इन करें'}[locale]}</button></form>}
 <div className="aurora-divider">{{en:'Staff & invited email accounts',bn:'স্টাফ ও আমন্ত্রিত ইমেল অ্যাকাউন্ট',hi:'स्टाफ और आमंत्रित ईमेल खाते'}[locale]}</div>
 <form className="auth-form" action={login.bind(null,locale)}>
 <label>{t.email}<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
 <PasswordField label={t.password} show={e.show} hide={e.hide}/>
 <SubmitButton locale={locale} pending={e.pending}>{t.submit}</SubmitButton>
 </form></>}
 <a className="card-link" href={'/'+locale+'/student'}>{{en:'Browse tests',bn:'পরীক্ষা দেখুন',hi:'टेस्ट देखें'}[locale]} →</a><p className="auth-security">{e.security}</p>
 </section></main>;
}
