import {type Locale} from '@sb/i18n';
import {homepageCmsEnabled,listHomepageVersions} from '../../../lib/cms/homepage-server';
import {defaultHomepageContent} from '../../../lib/cms/homepage-defaults';
import CmsEditor from './cms-editor';
export default async function CmsStudio({locale}:{locale:Locale}){
 if(!homepageCmsEnabled())return null;
 const data=await listHomepageVersions(locale);
 if(!data)return <p role="status">{{en:'Content Studio is temporarily unavailable.',bn:'কনটেন্ট স্টুডিও সাময়িকভাবে অনুপলব্ধ।',hi:'कंटेंट स्टूडियो अस्थायी रूप से उपलब्ध नहीं है।'}[locale]}</p>;
 const fallback=defaultHomepageContent(locale);
 const initial=data.versions.find(v=>v.id===data.publishedId)?.content??data.versions[0]?.content??fallback;
 return <CmsEditor locale={locale} versions={data.versions} publishedId={data.publishedId} initial={initial}/>;
}
