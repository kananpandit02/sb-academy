import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authConfigured,currentAccount} from '../../../../lib/auth/server';
import {googleLogin,login} from '../../login/actions';
import GoogleButton from '../../login/google-button';
import SubmitButton from '../../login/submit-button';
import PasswordField from '../../login/password-field';
import Portal from '../../login/portal';

export const metadata={title:'Admin • SΣB Academy'};
const words={
 en:['Sign in with Google or your staff email & password, then verify MFA.','Continue with Google','or sign in with email & password','Email address','Password','Show','Hide','Sign in','Signing in…','Check your credentials and try again.','Sign-in is unavailable.','Forgot password?','Connecting to Google…'],
 bn:['Google অথবা স্টাফ ইমেল ও পাসওয়ার্ড দিয়ে লগ ইন করে MFA যাচাই করুন।','Google দিয়ে লগ ইন','অথবা ইমেল ও পাসওয়ার্ড দিয়ে লগ ইন','ইমেল ঠিকানা','পাসওয়ার্ড','দেখুন','লুকান','লগ ইন','লগ ইন হচ্ছে…','তথ্য যাচাই করে আবার চেষ্টা করুন।','লগ ইন এখন বন্ধ।','পাসওয়ার্ড ভুলে গেছেন?','Google-এ কানেক্ট হচ্ছে…'],
 hi:['Google या स्टाफ ईमेल व पासवर्ड से साइन इन करें, फिर MFA सत्यापित करें।','Google से साइन इन करें','या ईमेल व पासवर्ड से साइन इन करें','ईमेल पता','पासवर्ड','दिखाएँ','छिपाएँ','साइन इन','साइन इन हो रहा है…','जानकारी जाँचकर फिर कोशिश करें।','साइन इन उपलब्ध नहीं है।','पासवर्ड भूल गए?','Google से जुड़ रहा है…']
};
export default async function StaffLogin({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const account=await currentAccount();
 if(account){
  if(account.profile.role==='student')redirect('/'+locale+'/student');
  redirect('/'+locale+(account.claims.aal==='aal2'&&['admin','super_admin'].includes(account.profile.role)?'/admin-v1':'/admin-v1/mfa'));
 }
 const w=words[locale],q=await searchParams;
 return <Portal locale={locale} admin>
  <p>{w[0]}</p>
  {!authConfigured()?<p role="status">{w[10]}</p>:<>
   {q.error&&<p role="alert">{w[9]}</p>}
   <form action={googleLogin.bind(null,locale)}>
    <GoogleButton pendingLabel={w[12]}>
     <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.04-3.71 1.04-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
      <path fill="#FBBC05" d="M5.84 14.09a6.62 6.62 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86Z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.65l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.82 6.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/>
     </svg>{w[1]}
    </GoogleButton>
   </form>
   <p style={{textAlign:'center',fontSize:'0.8rem',opacity:0.7,margin:'12px 0'}}>{w[2]}</p>
   <form className="auth-form" action={login.bind(null,locale)}>
    <label>{w[3]}<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
    <PasswordField label={w[4]} show={w[5]} hide={w[6]}/>
    <SubmitButton locale={locale} pending={w[8]}>{w[7]}</SubmitButton>
    <a className="card-link" href={'/'+locale+'/forgot-password'} style={{textAlign:'right',fontSize:'0.8rem'}}>{w[11]}</a>
   </form>
  </>}
 </Portal>;
}
