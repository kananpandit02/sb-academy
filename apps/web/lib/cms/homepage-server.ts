import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {privilegedAccount} from '../auth/privileged-access';
import {trustedAuthBackend} from '../auth/otp-server';
import {readDeviceCredential} from '../auth/device-credential';
import {deviceManagementEnabled} from '../auth/device-release-gate';
import {parseHomepageContent,type HomepageContent,type SiteLocale} from './homepage-content';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isLocale(value:unknown):value is SiteLocale{return value==='en'||value==='bn'||value==='hi';}
export function homepageCmsEnabled(){
 return deviceManagementEnabled() && (process.env.NODE_ENV==='production'
  ? process.env.HOMEPAGE_CMS_ENABLED==='true'
  : process.env.HOMEPAGE_CMS_PILOT==='true');
}
export type HomepageVersion={id:string;content:HomepageContent;createdAt:string};
export async function loadPublishedHomepage(locale:SiteLocale):Promise<HomepageContent|null>{
 if(!homepageCmsEnabled()||!isLocale(locale))return null;
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return null;
  // Anonymous client by design; staff sessions must never expose drafts publicly.
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}});
  const publication=await client.from('homepage_publications').select('version_id').eq('locale',locale).maybeSingle();
  if(publication.error||!publication.data)return null;
  const version=await client.from('homepage_versions').select('content').eq('locale',locale).eq('id',publication.data.version_id).maybeSingle();
  if(version.error||!version.data)return null;
  return parseHomepageContent(version.data.content);
 }catch{return null;}
}
async function editor(){return homepageCmsEnabled()?privilegedAccount(['admin','super_admin']):null;}
async function editorSession(account:NonNullable<Awaited<ReturnType<typeof editor>>>) {
 const session=account.claims.sessionId;
 const workspace=account.profile.role;
 const digest=await readDeviceCredential();
 if(!session||!uuid.test(session)||!digest||(workspace!=='admin'&&workspace!=='super_admin'))return null;
 return {p_actor:account.user.id,p_session:session,p_workspace:workspace,p_digest:digest};
}
export async function listHomepageVersions(locale:SiteLocale):Promise<{publishedId:string|null;versions:HomepageVersion[]}|null>{
 try{
  if(!isLocale(locale))return null;
  const account=await editor();if(!account)return null;
  const [publication,history]=await Promise.all([
   account.client.from('homepage_publications').select('version_id').eq('locale',locale).maybeSingle(),
   account.client.from('homepage_versions').select('id,content,created_at').eq('locale',locale).order('created_at',{ascending:false}).limit(50)
  ]);
  if(publication.error||history.error||!history.data)return null;
  const versions:HomepageVersion[]=[];
  for(const row of history.data){const content=parseHomepageContent(row.content);if(content&&typeof row.id==='string'&&uuid.test(row.id))versions.push({id:row.id,content,createdAt:row.created_at});}
  return {publishedId:publication.data?.version_id??null,versions};
 }catch{return null;}
}
export async function saveHomepageDraft(locale:unknown,raw:unknown):Promise<string|null>{
 try{
  if(!isLocale(locale))return null;
  const account=await editor(),content=parseHomepageContent(raw);
  if(!account||!content)return null;
  const session=await editorSession(account);if(!session)return null;
  const result=await trustedAuthBackend().rpc('sb_save_homepage_draft',{...session,p_locale:locale,p_content:content});
  return !result.error&&typeof result.data==='string'&&uuid.test(result.data)?result.data:null;
 }catch{return null;}
}
export async function publishHomepageVersion(locale:unknown,id:unknown,expected:unknown):Promise<boolean>{
 try{
  if(!isLocale(locale)||typeof id!=='string'||!uuid.test(id)||(expected!==null&&(typeof expected!=='string'||!uuid.test(expected))))return false;
  const account=await editor();if(!account)return false;
  const version=await account.client.from('homepage_versions').select('content').eq('locale',locale).eq('id',id).maybeSingle();
  if(version.error||!version.data||!parseHomepageContent(version.data.content))return false;
  const session=await editorSession(account);if(!session)return false;
  const result=await trustedAuthBackend().rpc('sb_publish_homepage',{...session,p_locale:locale,p_version:id,p_expected_version:expected});
  return !result.error&&result.data===true;
 }catch{return false;}
}
