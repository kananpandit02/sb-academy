import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../components/public-page';
import LearningPaths from '../../../components/learning-paths';
import {publicCopy} from '../../../components/public-copy';
export default async function Courses({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!isLocale(locale))notFound();const t=publicCopy[locale];return <PublicPage label={t.courses} title={t.catalogue}><p className="note">{t.planned}</p><LearningPaths locale={locale}/></PublicPage>}
