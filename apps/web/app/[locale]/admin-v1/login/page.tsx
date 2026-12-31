import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {authConfigured,currentAccount} from '../../../../lib/auth/server';
import {login} from '../../login/actions';
import SubmitButton from '../../login/submit-button';
import PasswordField from '../../login/password-field';
import Portal from '../../login/portal';

export const metadata={title:'Admin • SΣB Academy'};
const words={
 en:['Use your staff credentials, then verify your identity with MFA.','Email address','Password','Show','Hide','Sign in','Signing in…','Check your credentials and try again.','Sign-in is unavailable.'],
 bn:['স্টাফ অ্যাকাউন্ট দিয়ে লগ ইন করে MFA যাচাই সম্পন্ন করুন।','ইমেল ঠিকানা','পাসওয়ার্ড','দেখুন','লুকান','লগ ইন','লগ ইন হচ্ছে…','তথ্য যাচাই করে আবার চেষ্টা করুন।','লগ ইন এখন বন্ধ।'],
 hi:['स्टाफ खाते से साइन इन करें और MFA से अपनी पहचान की पुष्टि करें।','ईमेल पता','पासवर्ड','दिखाएँ','छिपाएँ','साइन इन','साइन इन हो रहा है…','जानकारी जाँचकर फिर कोशिश करें।','साइन इन उपलब्ध नहीं है।']
};
export default async function StaffLogin({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const account=await currentAccount();
 if(account)redirect('/'+locale+(account.claims.aal==='aal2'&&['admin','super_admin'].includes(account.profile.role)?'/admin-v1':'/account'));
 const w=words[locale],q=await searchParams;
 return <Portal locale={locale} admin>
  <p>{w[0]}</p>
  {!authConfigured()?<p role="status">{w[8]}</p>:<>
   {q.error&&<p role="alert">{w[7]}</p>}
   <form className="auth-form" action={login.bind(null,locale)}>
    <label>{w[1]}<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
    <PasswordField label={w[2]} show={w[3]} hide={w[4]}/>
    <SubmitButton locale={locale} pending={w[6]}>{w[5]}</SubmitButton>
   </form>
  </>}
 </Portal>;
}
