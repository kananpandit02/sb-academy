import {copy,type Locale} from '@sb/i18n';
import {cmsPilotEnabled,listHomepageVersions} from '../../../lib/cms/homepage-server';
import type {HomepageContent} from '../../../lib/cms/homepage-content';
import CmsEditor from './cms-editor';
export default async function CmsStudio({locale}:{locale:Locale}){
 if(!cmsPilotEnabled())return null;
 const data=await listHomepageVersions(locale);
 if(!data)return <p role="status">Content Studio is unavailable. Check the pilot database and administrator permissions.</p>;
 const t=copy[locale];
 const fallback:HomepageContent={schemaVersion:1,sections:[{id:'hero',kind:'hero',enabled:true,order:10,title:t.title,description:t.description,ctaLabel:t.cta,ctaHref:'#paths'},{id:'paths',kind:'learning_paths',enabled:true,order:20,title:t.paths,description:t.note}]};
 const initial=data.versions.find(v=>v.id===data.publishedId)?.content??data.versions[0]?.content??fallback;
 return <CmsEditor locale={locale} versions={data.versions} publishedId={data.publishedId} initial={initial}/>;
}
