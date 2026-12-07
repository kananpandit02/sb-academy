import {notFound} from 'next/navigation';
import {isLocale} from '@sb/i18n';
import PublicPage from '../../../components/public-page';
import {publicCopy} from '../../../components/public-copy';
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!isLocale(locale))notFound();const t=publicCopy[locale];return <PublicPage label={t.admission} title={t.admissionTitle}><article className="info-panel"><p>{t.admissionBody}</p></article></PublicPage>}
