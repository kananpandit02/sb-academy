import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import SubmitButton from './submit-button';
import {authConfigured} from '../../../lib/auth/server';
import {login,sendEmailCode,verifyEmailCode,googleLogin} from './actions';
export const dynamic='force-dynamic';
const copy={
en:{title:'Sign in',email:'Email address',password:'Password',submit:'Sign in',closed:'For invited test accounts only. Public registration is closed.',error:'Unable to sign in. Check your details and try again.',unavailable:'Authentication is not configured.'},
bn:{title:'লগ ইন',email:'ইমেল ঠিকানা',password:'পাসওয়ার্ড',submit:'লগ ইন',closed:'শুধুমাত্র আমন্ত্রিত পরীক্ষামূলক অ্যাকাউন্টের জন্য। নিবন্ধন বন্ধ।',error:'লগ ইন সম্ভব হয়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',unavailable:'লগ ইন ব্যবস্থা প্রস্তুত নয়।'},
hi:{title:'साइन इन',email:'ईमेल पता',password:'पासवर्ड',submit:'साइन इन',closed:'केवल आमंत्रित परीक्षण खातों के लिए। सार्वजनिक पंजीकरण बंद है।',error:'साइन इन नहीं हो सका। विवरण जाँचकर फिर प्रयास करें।',unavailable:'प्रमाणीकरण अभी तैयार नहीं है।'}
};
export default async function Login({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string;sent?:string;method?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=copy[locale],q=await searchParams,ready=authConfigured();
 const extra={en:{otp:'Email verification code',send:'Send code',verify:'Verify code',code:'Verification code',sent:'If eligible, you will receive a code. Enter the same email and the code below.',google:'Continue with Google'},bn:{otp:'ইমেল যাচাই কোড',send:'কোড পাঠান',verify:'কোড যাচাই করুন',code:'যাচাই কোড',sent:'যোগ্য হলে ইমেলে কোড পাবেন। একই ইমেল ও কোড লিখুন।',google:'Google দিয়ে লগ ইন'},hi:{otp:'ईमेल सत्यापन कोड',send:'कोड भेजें',verify:'कोड सत्यापित करें',code:'सत्यापन कोड',sent:'पात्र होने पर कोड मिलेगा। वही ईमेल और कोड दर्ज करें।',google:'Google से साइन इन'}}[locale];
 const otpEnabled=process.env.AUTH_EMAIL_OTP_ENABLED==='true';
 const password=!otpEnabled||q.method==='password'||(q.error&&!q.sent&&q.method!=='otp');
 const base='/'+locale+'/login';
 const pending={en:'Please wait…',bn:'অপেক্ষা করুন…',hi:'कृपया प्रतीक्षा करें…'}[locale];
 return <main id="main" className="login-shell">
 <aside className="login-brand"><img src="/brand/sb-aurora.svg" width="72" height="72" alt=""/><p className="eyebrow">SΣB ACADEMY</p><h1>Beyond the Blackboard.<br/>Beyond Boundaries.</h1><div className="login-symbol" aria-hidden="true">∑</div></aside>
 <section className="login-card"><h2>{t.title}</h2><p className="note">{t.closed}</p>
 {!ready?<p role="status">{t.unavailable}</p>:<>
 {otpEnabled&&<nav className="login-tabs" aria-label={t.title}><a href={base+'?method=otp'} aria-current={!password?'page':undefined}>{extra.otp}</a><a href={base+'?method=password'} aria-current={password?'page':undefined}>{t.password}</a></nav>}
 {q.error&&<p className="login-alert" role="alert">{t.error}</p>}
 {password?<form className="auth-form" action={login.bind(null,locale)}><label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>{t.password}<input name="password" type="password" autoComplete="current-password" required maxLength={1024}/></label><SubmitButton pending={pending}>{t.submit}</SubmitButton></form>:q.sent?<><p className="login-status" role="status">{extra.sent}</p><form className="auth-form" action={verifyEmailCode.bind(null,locale)}><label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>{extra.code}<input name="token" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" required maxLength={8}/></label><SubmitButton pending={pending}>{extra.verify}</SubmitButton></form><a className="card-link" href={base+'?method=otp'}>{extra.send}</a></>:<form className="auth-form" action={sendEmailCode.bind(null,locale)}><label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><SubmitButton pending={pending}>{extra.send}</SubmitButton></form>}
 {process.env.AUTH_GOOGLE_ENABLED==='true'&&<form className="auth-method" action={googleLogin.bind(null,locale)}><SubmitButton pending={pending}>{extra.google}</SubmitButton></form>}</>}
 </section></main>;
}
