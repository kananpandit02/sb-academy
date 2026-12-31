import {isLocale} from '@sb/i18n';
import {notFound,redirect} from 'next/navigation';
import {currentAccount} from '../../../../lib/auth/server';
import {manageTeam} from './actions';
import Team from './team';

export default async function TeamPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const a=await currentAccount();
 if(!a) redirect('/'+locale+'/admin-v1/login');
 if(a.profile.role!=='super_admin'||a.claims.aal!=='aal2'||a.profile.status!=='active')notFound();
 const members=await manageTeam('list');
 if(!members)return <main className="sb-access" id="main"><h1>Team management unavailable</h1><p>Check database setup and access.</p><a href={'/'+locale+'/admin-v1'}>Back to Admin</a></main>;
 return <Team origin={new URL(process.env.AUTH_SITE_URL||'https://sb-academy-official.netlify.app').origin} locale={locale} initial={members}/>;
}
