import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {LockKeyhole} from 'lucide-react';
import {authConfigured,currentAccount} from '../../../lib/auth/server';
import {WEB_STUDENT_APP_ENABLED} from '../../../lib/feature-flags';
import AndroidAppGate from '../../../components/android-app-gate';
import {googleLogin} from './actions';
import GoogleButton from './google-button';
import Portal from './portal';

export const metadata={title:'Student • SΣB Academy'};
const words={
 en:['Use the same Google account as in the Android app to see your tests and results.','Continue with Google','Your first sign-in creates your student profile.','Google sign-in is unavailable. Please try again later.','Sign-in failed. Please try again.','Connecting to Google…'],
 bn:['পরীক্ষা ও ফলাফল দেখতে Android অ্যাপের একই Google অ্যাকাউন্ট ব্যবহার করো।','Google দিয়ে লগ ইন','প্রথমবার লগ ইন করলে তোমার স্টুডেন্ট প্রোফাইল তৈরি হবে।','Google লগ ইন এখন বন্ধ। পরে চেষ্টা করো।','লগ ইন হয়নি। আবার চেষ্টা করো।','Google-এ কানেক্ট হচ্ছে…'],
 hi:['अपने टेस्ट और नतीजे देखने के लिए Android ऐप वाला Google खाता इस्तेमाल करें।','Google से साइन इन करें','पहली बार साइन इन करने पर आपकी प्रोफ़ाइल बन जाएगी।','Google साइन इन अभी उपलब्ध नहीं है।','साइन इन नहीं हुआ। फिर कोशिश करें।','Google से जुड़ रहा है…']
};
export default async function Login({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{error?:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const account=await currentAccount();
 if(account){
  if(['admin','super_admin'].includes(account.profile.role))redirect('/'+locale+'/admin-v1');
  if(WEB_STUDENT_APP_ENABLED)redirect('/'+locale+(account.profile.role==='student'?'/student':'/account'));
 }
 if(!WEB_STUDENT_APP_ENABLED)return <AndroidAppGate locale={locale}/>;
 const w=words[locale],q=await searchParams;
 return <Portal locale={locale}>
  <p>{w[0]}</p>
  {!authConfigured()||process.env.AUTH_GOOGLE_ENABLED==='false'?<p role="status">{w[3]}</p>:<>
   {q.error&&<p role="alert">{w[4]}</p>}
   <form action={googleLogin.bind(null,locale)}>
    <GoogleButton pendingLabel={w[5]}>
     <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.04-3.71 1.04-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
      <path fill="#FBBC05" d="M5.84 14.09a6.62 6.62 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86Z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.65l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.82 6.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/>
     </svg>{w[1]}
    </GoogleButton>
   </form>
   <small><LockKeyhole size={15}/>{w[2]}</small>
  </>}
 </Portal>;
}
