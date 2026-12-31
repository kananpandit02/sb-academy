import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import {currentAccount,primaryAccount} from '../../../../lib/auth/server';
import {acceptInvitation} from '../team/actions';
import {logout} from '../../login/actions';
import Portal from '../../login/portal';
import MfaPanel from '../../account/mfa-panel';
import {FormActionButton} from '../../../../components/action-button';

export const dynamic='force-dynamic';
export const metadata={title:'Admin Security • SΣB Academy'};

export default async function AdminMfaPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const primary=await primaryAccount();
 if(!primary)redirect('/'+locale+'/admin-v1/login');
 const account=await currentAccount();
 if(!account)redirect('/'+locale+'/admin-v1/login');

 const p=account.profile;
 if(p.role==='student')redirect('/'+locale+'/student');

 const assured=account.claims.aal==='aal2';
 const staff=p.status==='active'&&['admin','super_admin'].includes(p.role);
 const {data:team}=p.status==='active'?await primary.client.rpc('sb_admin_team',{op:'mine'}):{data:null};

 if(staff&&assured&&team!=='invited'){
  redirect('/'+locale+'/admin-v1');
 }

 const factors=account.user.factors??[];
 const labels={
  en:{sub:'Verify your authenticator code to open the Admin Control Center.',invite:'Accept admin invitation',wait:'Verify MFA to accept your invitation.',signout:'Sign out',signingOut:'Signing out…'},
  bn:{sub:'অ্যাডমিন কন্ট্রোল সেন্টারে ঢুকতে আপনার অথেন্টিকেটর কোড যাচাই করুন।',invite:'অ্যাডমিন আমন্ত্রণ গ্রহণ করুন',wait:'আমন্ত্রণ গ্রহণ করতে MFA যাচাই করুন।',signout:'সাইন আউট',signingOut:'সাইন আউট হচ্ছে…'},
  hi:{sub:'एडमिन कंट्रोल सेंटर खोलने के लिए अपना ऑथेंटिकेटर कोड सत्यापित करें।',invite:'एडमिन आमंत्रण स्वीकार करें',wait:'आमंत्रण स्वीकार करने के लिए MFA सत्यापित करें।',signout:'साइन आउट',signingOut:'साइन आउट हो रहा है…'}
 }[locale];

 return <Portal locale={locale} admin>
  <p>{labels.sub}</p>
  {team==='invited'&&<section style={{marginBottom:12}}>
   {assured?<form action={acceptInvitation.bind(null,locale)}><button className="button">{labels.invite}</button></form>:<p>{labels.wait}</p>}
  </section>}
  <MfaPanel locale={locale} factors={factors.map(f=>({id:f.id,status:f.status,factor_type:f.factor_type}))} assured={assured}/>
  <form action={logout.bind(null,locale)} style={{marginTop:14}}>
   <FormActionButton type="submit" pendingLabel={labels.signingOut}>{labels.signout}</FormActionButton>
  </form>
 </Portal>;
}
