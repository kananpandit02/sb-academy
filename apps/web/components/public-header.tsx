import Link from 'next/link';
import Image from 'next/image';
import {locales,type Locale} from '@sb/i18n';
import ThemeSwitcher from './theme-switcher';
import {publicCopy} from './public-copy';
import {currentAccount} from '../lib/auth/server';
import {ANDROID_APK_URL,WEB_STUDENT_APP_ENABLED} from '../lib/feature-flags';
export default async function PublicHeader({locale}:{locale:Locale}){
 const t=publicCopy[locale];
 const account=await currentAccount().catch(()=>null);
 const labels={en:{menu:'Menu',account:'My account',login:'Sign in',register:'Register'},bn:{menu:'মেনু',account:'আমার অ্যাকাউন্ট',login:'লগ ইন',register:'নিবন্ধন'},hi:{menu:'मेनू',account:'मेरा खाता',login:'साइन इन',register:'पंजीकरण'}}[locale];
 const canAdmin=account?.claims.aal==='aal2'&&['admin','super_admin'].includes(account.profile.role);
 const links=<>{WEB_STUDENT_APP_ENABLED?<Link className="nav-student" href={'/'+locale+'/student'}>{{en:'Student app',bn:'স্টুডেন্ট অ্যাপ',hi:'छात्र ऐप'}[locale]}</Link>:<a className="nav-student" href={ANDROID_APK_URL}>{{en:'Download App',bn:'অ্যাপ ডাউনলোড',hi:'ऐप डाउनलोड'}[locale]}</a>}{canAdmin?<Link href={'/'+locale+'/admin-v1'}>Admin</Link>:<Link className="nav-admin" href={'/'+locale+'/admin-v1/login'}>{{en:'Admin sign in',bn:'অ্যাডমিন লগ ইন',hi:'एडमिन साइन इन'}[locale]}</Link>}</>;
 return <header className="nav"><Link className="brand" href={'/'+locale}><Image src="/brand/sb-aurora.svg" width={48} height={48} alt="" unoptimized/><span className="brand-lockup"><strong>SΣB</strong><span>ACADEMY</span></span></Link><nav className="primary-nav desktop-nav" aria-label={t.navigation}>{links}</nav><details className="mobile-nav"><summary>{labels.menu}</summary><nav aria-label={t.navigation}>{links}</nav></details><div className="header-tools"><nav aria-label={t.languages}>{locales.map(l=><Link key={l} href={'/'+l} lang={l} aria-current={l===locale?'true':undefined}>{({en:'EN',bn:'বাংলা',hi:'हिन्दी'})[l]}</Link>)}</nav><ThemeSwitcher label={t.theme} labels={{system:t.system,light:t.light,dark:t.dark}}/></div></header>;
}
