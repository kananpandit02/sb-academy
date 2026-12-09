import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import SubmitButton from './submit-button';
import {authConfigured} from '../../../lib/auth/server';
import {login} from './actions';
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
const premium={
 en:{home:'Back to home',kicker:'YOUR LEARNING SPACE',signup:'Create an account',newAccount:'New to the academy?',security:'Secure account access',privacy:'We use authentication and privacy controls to help protect your account.',tag:'Great minds begin with curiosity.'},
 bn:{home:'প্রথম পাতায় ফিরুন',kicker:'আপনার শিক্ষার স্থান',signup:'অ্যাকাউন্ট তৈরি করুন',newAccount:'অ্যাকাডেমিতে নতুন?',security:'নিরাপদ অ্যাকাউন্ট অ্যাক্সেস',privacy:'আপনার অ্যাকাউন্ট সুরক্ষায় আমরা যাচাইকরণ ও গোপনীয়তা নিয়ন্ত্রণ ব্যবহার করি।',tag:'কৌতূহল থেকেই মহান চিন্তার শুরু।'},
 hi:{home:'मुखपृष्ठ पर लौटें',kicker:'आपका शिक्षण स्थान',signup:'खाता बनाएँ',newAccount:'अकादमी में नए हैं?',security:'सुरक्षित खाता पहुँच',privacy:'हम आपके खाते की सुरक्षा में मदद के लिए प्रमाणीकरण और गोपनीयता नियंत्रण का उपयोग करते हैं।',tag:'महान विचार जिज्ञासा से शुरू होते हैं।'}
};
export default async function Login({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=copy[locale],e=extra[locale],p=premium[locale],q=await searchParams,ready=authConfigured();
 return <main id="main" tabIndex={-1} className="login-shell executive-login">
 <aside className="login-brand"><img src="/brand/sb-aurora.svg" width="72" height="72" alt=""/><p className="eyebrow">SΣB ACADEMY</p><div className="auth-orbits" aria-hidden="true"><span/><span/><span/><b>Σ</b></div><p className="login-tagline">{p.tag}</p><p className="executive-brand-note">{p.security}</p><div className="login-symbol" aria-hidden="true">∑</div></aside>
 <section className="login-card"><a className="executive-home" href={'/'+locale}>← {p.home}</a><p className="auth-kicker">{p.kicker}</p><h1>{e.welcome}</h1><p className="note">{e.intro}</p>
 {!ready?<p role="status" className="login-status">{t.unavailable}</p>:<>
 {q.error&&<p id="login-error" className="login-alert" role="alert">{t.error}</p>}
 <form className="auth-form" aria-describedby={q.error?"login-error":undefined} action={login.bind(null,locale)}>
 <label>{t.email}<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
 <PasswordField label={t.password} show={e.show} hide={e.hide}/>
 <label className="onboard-choice"><input type="checkbox" name="remember" value="yes"/>{{en:'Keep me signed in on this device',bn:'এই ডিভাইসে লগ ইন থাকুন',hi:'इस डिवाइस पर साइन इन रखें'}[locale]}</label><SubmitButton locale={locale} pending={e.pending} required={process.env.AUTH_CAPTCHA_REQUIRED==='true'}>{t.submit}</SubmitButton>
 </form><a className="card-link" href={'/'+locale+'/forgot-password'}>{{en:'Forgot password? (preview)',bn:'পাসওয়ার্ড ভুলে গেছেন? (প্রিভিউ)',hi:'पासवर्ड भूल गए? (पूर्वावलोकन)'}[locale]}</a></>}
 <p className="login-status" role="status">{t.closed}</p><div className="executive-signup"><p>{p.newAccount}</p><a className="executive-outline" href={'/'+locale+'/register'}>{p.signup} ↗</a></div><div className="executive-security"><strong>{p.security}</strong><p>{p.privacy}</p></div>
 </section></main>;
}
