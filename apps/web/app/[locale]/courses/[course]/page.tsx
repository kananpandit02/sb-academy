import Link from 'next/link';
import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../../components/public-page';
import {getPaths,pathIds} from '../../../../components/learning-paths';
import {publicCopy} from '../../../../components/public-copy';
export function generateStaticParams(){return pathIds.map(course=>({course}));}
export default async function Course({params}:{params:Promise<{locale:string;course:string}>}){const {locale,course}=await params;if(!isLocale(locale))notFound();const item=getPaths(locale).find(p=>p.id===course);if(!item)notFound();const t=publicCopy[locale];return <PublicPage label={t.courses} title={item.title}><article className="info-panel"><p className="note">{t.planned}</p><p>{item.description}</p><p>{t.admissionBody}</p><Link className="button" href={'/'+locale+'/courses'}>{t.back}</Link></article></PublicPage>}
