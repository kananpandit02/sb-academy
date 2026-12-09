import Link from 'next/link';
import Image from 'next/image';
import {locales,type Locale} from '@sb/i18n';
import ThemeSwitcher from './theme-switcher';
import {publicCopy} from './public-copy';
import {currentAccount} from '../lib/auth/server';
export default async function PublicHeader({locale}:{locale:Locale}){
 const t=publicCopy[locale];
 const account=await currentAccount().catch(()=>null);
 const labels={en:{menu:'Menu',account:'My workspace',login:'Sign in',register:'Sign up',actions:'Account actions'},bn:{menu:'মেনু',account:'আমার ওয়ার্কস্পেস',login:'লগ ইন',register:'নিবন্ধন',actions:'অ্যাকাউন্টের বিকল্প'},hi:{menu:'मेनू',account:'मेरा कार्यक्षेत्र',login:'साइन इन',register:'साइन अप',actions:'खाता विकल्प'}}[locale];
 const links=(['home','courses','educators','about','admission'] as const).map(item=><Link key={item} href={'/'+locale+(item==='home'?'':'/'+item)}>{t[item]}</Link>);
 return <header className="nav signature-header">
  <div className="signature-header-top">
   <Link className="brand" href={'/'+locale}><Image src="/brand/sb-aurora.svg" width={48} height={48} alt="" unoptimized/><span className="brand-lockup"><strong>SΣB</strong><span>ACADEMY</span></span></Link>
   <div className="header-tools"><nav aria-label={t.languages}>{locales.map(l=><Link key={l} href={'/'+l} lang={l} aria-current={l===locale?'true':undefined}>{({en:'EN',bn:'বাংলা',hi:'हिन्दी'})[l]}</Link>)}</nav><ThemeSwitcher label={t.theme} labels={{system:t.system,light:t.light,dark:t.dark}}/></div>
  </div>
  <div className="signature-header-bottom">
   <nav className="primary-nav desktop-nav" aria-label={t.navigation}>{links}</nav>
   <details className="mobile-nav"><summary><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>{labels.menu}</summary><nav aria-label={t.navigation}>{links}</nav></details>
   <nav className="signature-auth" aria-label={labels.actions}>{account?<Link className="signature-signup" href={'/'+locale+'/account'}>{labels.account}</Link>:<><Link className="signature-signin" href={'/'+locale+'/login'}>{labels.login}</Link><Link className="signature-signup" href={'/'+locale+'/register'}>{labels.register}<span aria-hidden="true">↗</span></Link></>}</nav>
  </div>
 </header>;
}
