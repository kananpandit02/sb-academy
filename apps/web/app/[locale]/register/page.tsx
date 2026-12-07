import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import Wizard from './wizard';
import {labels} from './copy';
export default async function Register({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();
 return <main id="main" className="login-shell"><aside className="login-brand"><img src="/brand/sb-aurora.svg" width="72" height="72" alt=""/><p className="eyebrow">SΣB ACADEMY</p><div className="auth-orbits" aria-hidden="true"><span/><span/><span/><b>Σ</b></div><p className="login-tagline">{labels[locale].tag}</p></aside><Wizard locale={locale}/></main>;
}
