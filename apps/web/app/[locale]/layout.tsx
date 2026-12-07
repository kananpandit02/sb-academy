import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { copy, isLocale, locales } from '@sb/i18n';
import '@sb/design-tokens/aurora.css';
import '../globals.css';
import PublicHeader from '../../components/public-header';
export const metadata: Metadata = {title:'SΣB Academy',description:'Teacher-led multilingual mathematics learning.',icons:{icon:'/brand/sb-aurora.svg'},robots:{index:false,follow:false}};
export function generateStaticParams(){return locales.map(locale=>({locale}));}
export default async function LocaleLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){
 const {locale}=await params; if(!isLocale(locale))notFound();
 return <html lang={locale}><body><a className="skip" href="#main">{copy[locale].skip}</a><PublicHeader locale={locale}/>{children}<footer>
  <div>{copy[locale].footer}</div>
  <div style={{fontSize:'0.875rem',marginTop:8}}>© {new Date().getFullYear()} SΣB Academy. {locale==='bn'?'সর্বস্বত্ব সংরক্ষিত।':locale==='hi'?'सर्वाधिकार सुरक्षित।':'All rights reserved.'}</div>
  <div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',columnGap:24,rowGap:4,marginTop:8,fontSize:'0.875rem'}}>
    <span>{locale==='bn'?'প্রতিষ্ঠাতা':locale==='hi'?'संस्थापक':'Founded by'} <a href="https://souravbayen.netlify.app/" target="_blank" rel="noopener noreferrer" style={{fontWeight:600,textUnderlineOffset:3}}>Sourav Bayen <span aria-hidden="true">↗</span></a></span>
    <span>{locale==='bn'?'ডিজাইন ও ডেভেলপমেন্ট':locale==='hi'?'डिज़ाइन एवं विकास':'Designed & Developed by'} <a href="https://kananpanditportfolio.netlify.app/" target="_blank" rel="noopener noreferrer" style={{fontWeight:600,textUnderlineOffset:3}}>Kanan Pandit <span aria-hidden="true">↗</span></a></span>
  </div>
</footer></body></html>;
}
