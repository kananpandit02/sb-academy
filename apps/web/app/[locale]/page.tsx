import type {Metadata} from 'next';
import CmsHomepage from '../../components/cms-homepage';
import {loadPublishedHomepage} from '../../lib/cms/homepage-server';
import {defaultHomepageContent} from '../../lib/cms/homepage-defaults';
import { notFound } from 'next/navigation';
import { copy,isLocale } from '@sb/i18n';
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{
 const {locale}=await params;if(!isLocale(locale))notFound();
 const published=await loadPublishedHomepage(locale);
 const title=published?.seo?.title??'SΣB Academy';
 const description=published?.seo?.description??copy[locale].description;
 return {title,description,openGraph:{title,description,type:'website'},twitter:{card:'summary',title,description},robots:{index:false,follow:false}};
}
export default async function Home({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();
 const published=await loadPublishedHomepage(locale);
 return <CmsHomepage content={published??defaultHomepageContent(locale)} locale={locale}/>;
}
