import Link from 'next/link';
import Image from 'next/image';
import {locales,type Locale} from '@sb/i18n';
import ThemeSwitcher from './theme-switcher';
import {publicCopy} from './public-copy';
import {currentAccount} from '../lib/auth/server';
export default async function PublicHeader({locale}:{locale:Locale}){
 const t=publicCopy[locale];
 const account=await currentAccount().catch(()=>null);
 const labels={en:{menu:'Menu',account:'My account',login:'Sign in',register:'Register'},bn:{menu:'মেনু',account:'আমার অ্যাকাউন্ট',login:'লগ ইন',register:'নিবন্ধন'},hi:{menu:'मेनू',account:'मेरा खाता',login:'साइन इन',register:'पंजीकरण'}}[locale];
 const links=<>{(['home','courses','educators','about','admission'] as const).map(item=><Link key={item} href={'/'+locale+(item==='home'?'':'/'+item)}>{t[item]}</Link>)}{account?<Link href={'/'+locale+'/account'}>{labels.account}</Link>:<><Link href={'/'+locale+'/login'}>{labels.login}</Link><Link href={'/'+locale+'/register'}>{labels.register}</Link></>}</>;
 return <header className="nav"><Link className="brand" href={'/'+locale}><Image src="/brand/sb-aurora.svg" width={48} height={48} alt="" unoptimized/><span className="brand-lockup"><strong>SΣB</strong><span>ACADEMY</span></span></Link><nav className="primary-nav desktop-nav" aria-label={t.navigation}>{links}</nav><details className="mobile-nav"><summary>{labels.menu}</summary><nav aria-label={t.navigation}>{links}</nav></details><div className="header-tools"><nav aria-label={t.languages}>{locales.map(l=><Link key={l} href={'/'+l} lang={l} aria-current={l===locale?'true':undefined}>{({en:'EN',bn:'বাংলা',hi:'हिन्दी'})[l]}</Link>)}</nav><ThemeSwitcher label={t.theme} labels={{system:t.system,light:t.light,dark:t.dark}}/></div></header>;
}
