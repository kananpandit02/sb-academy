import {type Locale} from '@sb/i18n';
import {cmsPilotEnabled,listHomepageVersions} from '../../../lib/cms/homepage-server';
import {defaultHomepageContent} from '../../../lib/cms/homepage-defaults';
import CmsEditor from './cms-editor';
export default async function CmsStudio({locale}:{locale:Locale}){
 if(!cmsPilotEnabled())return null;
 const data=await listHomepageVersions(locale);
 if(!data)return <p role="status">Content Studio is unavailable. Check the pilot database and administrator permissions.</p>;
 const fallback=defaultHomepageContent(locale);
 const initial=data.versions.find(v=>v.id===data.publishedId)?.content??data.versions[0]?.content??fallback;
 return <CmsEditor locale={locale} versions={data.versions} publishedId={data.publishedId} initial={initial}/>;
}
