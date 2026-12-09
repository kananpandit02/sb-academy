import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { copy, isLocale, locales } from '@sb/i18n';
import '@sb/design-tokens/aurora.css';
import '../globals.css';
import DeveloperFooter from '../../components/developer-footer';
import CmsAnnouncement from '../../components/cms-announcement';
import PublicHeader from '../../components/public-header';
export const metadata: Metadata = {title:'SΣB Academy',description:'Teacher-led multilingual mathematics learning.',icons:{icon:'/brand/sb-aurora.svg'},robots:{index:false,follow:false}};
export function generateStaticParams(){return locales.map(locale=>({locale}));}
export default async function LocaleLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){
 const {locale}=await params; if(!isLocale(locale))notFound();
 return <html lang={locale} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('sb-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark'||t==='system')?t:'system'}catch(e){}"}}/></head><body><a className="skip" href="#main">{copy[locale].skip}</a><CmsAnnouncement locale={locale}/><PublicHeader locale={locale}/>{children}<DeveloperFooter locale={locale}/></body></html>;
}
