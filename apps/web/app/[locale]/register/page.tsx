import {notFound} from 'next/navigation';
import {productionAuthPageEnabled,publishedConsentVersions} from '../../../lib/auth/production-request';
import {isLocale} from '@sb/i18n';
import Wizard from './wizard';
import {labels} from './copy';
export const dynamic='force-dynamic';
export default async function Register({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();
 const production=await productionAuthPageEnabled(true);
 return <main id="main" tabIndex={-1} className="login-shell executive-login smart-enrollment"><aside className="login-brand"><img src="/brand/sb-aurora.svg" width="72" height="72" alt=""/><p className="eyebrow">SΣB ACADEMY</p><div className="auth-orbits" aria-hidden="true"><span/><span/><span/><b>Σ</b></div><p className="login-tagline">{labels[locale].tag}</p></aside>{process.env.NODE_ENV==='production'&&!production?<section className="login-card onboarding-card"><h1>{{en:'Registration temporarily unavailable',bn:'এই পরিষেবা সাময়িকভাবে অনুপলব্ধ',hi:'यह सेवा अस्थायी रूप से अनुपलब्ध है'}[locale]}</h1><p role="status">{{en:'This service is not yet enabled. Please do not enter personal details or passwords in a preview.',bn:'এই পরিষেবা এখনও চালু হয়নি। প্রিভিউতে ব্যক্তিগত তথ্য বা পাসওয়ার্ড দেবেন না।',hi:'यह सेवा अभी सक्षम नहीं है। पूर्वावलोकन में निजी जानकारी या पासवर्ड न दें।'}[locale]}</p><a className="card-link" href={'/'+locale+'/login'}>{{en:'Return to sign in',bn:'লগ ইন পৃষ্ঠায় ফিরুন',hi:'साइन इन पर लौटें'}[locale]}</a></section>:<Wizard locale={locale} production={production} policyVersions={production?publishedConsentVersions():null} pilot={process.env.NODE_ENV!=='production'&&process.env.AUTH_INTEGRATION_TEST_ONLY==='true'}/>}</main>;
}
