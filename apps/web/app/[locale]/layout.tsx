import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { notFound } from 'next/navigation';
import { copy, isLocale, locales } from '@sb/i18n';
import '@sb/design-tokens/aurora.css';
import '../globals.css';
import '../aurora.css';
const sans = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' });
export const metadata: Metadata = {title:'SΣB Academy',description:'Teacher-led multilingual mathematics learning.',icons:{icon:'/brand/sb-aurora.svg'},robots:{index:false,follow:false}};
export function generateStaticParams(){return locales.map(locale=>({locale}));}
export default async function LocaleLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){
 const {locale}=await params; if(!isLocale(locale))notFound();
 return <html lang={locale} className={sans.variable}><body style={{background:'#070b1a'}}><a className="skip" href="#main">{copy[locale].skip}</a>{children}</body></html>;
}
