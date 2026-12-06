import Link from 'next/link';
import Image from 'next/image';
import type {Locale} from '@sb/i18n';
import {locales} from '@sb/i18n';
import ThemeSwitcher from './theme-switcher';
import {publicCopy} from './public-copy';
export default function PublicHeader({locale}:{locale:Locale}){
 const t=publicCopy[locale];
 return <header className="nav"><Link className="brand" href={'/'+locale}><Image src="/brand/sb-aurora.svg" width={48} height={48} alt="" unoptimized/><span className="brand-lockup"><strong>SΣB</strong><span>ACADEMY</span></span></Link><nav className="primary-nav" aria-label={t.navigation}>{(['home','courses','educators','about','admission'] as const).map(item=><Link key={item} href={'/'+locale+(item==='home'?'':'/'+item)}>{t[item]}</Link>)}<Link href={'/'+locale+'/login'}>{({en:'Sign in',bn:'লগ ইন',hi:'साइन इन'})[locale]}</Link></nav><div className="header-tools"><nav aria-label={t.languages}>{locales.map(l=><Link key={l} href={'/'+l} lang={l} aria-current={l===locale?'true':undefined}>{({en:'EN',bn:'বাংলা',hi:'हिन्दी'})[l]}</Link>)}</nav><ThemeSwitcher label={t.theme} labels={{system:t.system,light:t.light,dark:t.dark}}/></div></header>;
}
