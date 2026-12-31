import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { isLocale } from '@sb/i18n';
import DeveloperFooter from '../../../components/developer-footer';
import CmsAnnouncement from '../../../components/cms-announcement';
import PublicHeader from '../../../components/public-header';

export default async function AccountLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 return <><CmsAnnouncement locale={locale}/><PublicHeader locale={locale}/>{children}<DeveloperFooter locale={locale}/></>;
}
