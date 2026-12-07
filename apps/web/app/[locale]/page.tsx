import CmsHomepage from '../../components/cms-homepage';
import {loadPublishedHomepage} from '../../lib/cms/homepage-server';
import LearningPaths from '../../components/learning-paths';
import { notFound } from 'next/navigation';
import { copy,isLocale } from '@sb/i18n';
export default async function Home({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=copy[locale];
 const published=await loadPublishedHomepage(locale);
 if(published)return <CmsHomepage content={published} locale={locale}/>;
 return <main id="main"><section className="hero"><div className="hero-copy"><p className="eyebrow">{t.tag}</p><h1>{t.title}</h1><p className="description">{t.description}</p><a className="button" href="#paths">{t.cta} <span aria-hidden="true">↗</span></a></div><div className="math" aria-hidden="true"><div className="orbit one"/><div className="orbit two"/><div className="orbit three"/><span className="sigma">Σ</span><span className="symbol s1">∫</span><span className="symbol s2">π</span><span className="symbol s3">∞</span><span className="symbol s4">√</span></div></section><section className="paths" id="paths"><h2>{t.paths}</h2><LearningPaths locale={locale}/><p className="note">{t.note}</p></section></main>;
}
