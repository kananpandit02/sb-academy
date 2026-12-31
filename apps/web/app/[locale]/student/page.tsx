import {isLocale} from '@sb/i18n';
import {notFound,redirect} from 'next/navigation';
import {currentAccount} from '../../../lib/auth/server';
import {dashboard} from '../../../lib/v1/student-server';
import {WEB_STUDENT_APP_ENABLED} from '../../../lib/feature-flags';
import AndroidAppGate from '../../../components/android-app-gate';
import Student from './student';

export const metadata={title:'Student • SΣB Academy'};
export default async function StudentPage({params}:{params:Promise<{locale:string}>}) {
 const {locale}=await params;
 if(!isLocale(locale)) notFound();
 if(!WEB_STUDENT_APP_ENABLED) return <AndroidAppGate locale={locale}/>;
 const account=await currentAccount();
 if(account){
  const data=await dashboard();
  if(!data)return <main id="main" className="sb-access"><h1>Student workspace</h1>
    <p>Check your student workspace, account access and connection.</p>
    <a href={'/'+locale+'/account'}>Open account & workspace settings →</a></main>;
  return <Student {...data} locale={locale} online/>;
 }
 redirect('/'+locale+'/login');
}
