// Shared content contract. Publication and scheduling are enforced server-side.
export const sectionKinds=['hero','learning_paths','featured_courses','test_series','campaign','academic_vision','faq','announcement','founder','developer'] as const;
export type SectionKind=typeof sectionKinds[number];
export type SiteLocale='en'|'bn'|'hi';
export type HomepageSection={id:string;kind:SectionKind;enabled:boolean;order:number;title:string;description:string;ctaLabel?:string;ctaHref?:string;startsAt?:string;endsAt?:string};
export type HomepageContent={schemaVersion:1;sections:HomepageSection[];seo?:{title:string;description:string}};
const idPattern=/^[a-z][a-z0-9_-]{0,63}$/;
const timestampPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const safeText=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
function timestamp(value:unknown):value is string{return typeof value==='string'&&timestampPattern.test(value)&&Number.isFinite(Date.parse(value));}
export function safeContentLink(value:unknown):value is string{
 if(typeof value!=='string'||value.length>1024||/[\s\\\u0000-\u001f\u007f]/.test(value))return false;
 if(value.startsWith('#'))return /^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(value);
 if(value.startsWith('/')&&!value.startsWith('//'))return !/%(?:2f|5c|00)/i.test(value);
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}
}
export function parseHomepageContent(raw:unknown):HomepageContent|null{
 if(!raw||typeof raw!=='object')return null;
 const source=raw as Record<string,unknown>;
 if(source.schemaVersion!==1||!Array.isArray(source.sections)||source.sections.length>40)return null;
 const sections:HomepageSection[]=[];const ids=new Set<string>();
 for(const item of source.sections){
  if(!item||typeof item!=='object')return null;
  const s=item as Record<string,unknown>;
  if(typeof s.id!=='string'||!idPattern.test(s.id)||ids.has(s.id)||typeof s.kind!=='string'||!(sectionKinds as readonly string[]).includes(s.kind)||typeof s.enabled!=='boolean'||typeof s.order!=='number'||!Number.isSafeInteger(s.order)||s.order<0||s.order>1000||!safeText(s.title,180)||!safeText(s.description,4000))return null;
  if((s.ctaLabel===undefined)!==(s.ctaHref===undefined))return null;
  if(s.ctaLabel!==undefined&&(!safeText(s.ctaLabel,80)||!safeContentLink(s.ctaHref)))return null;
  if(s.startsAt!==undefined&&!timestamp(s.startsAt)||s.endsAt!==undefined&&!timestamp(s.endsAt))return null;
  if(typeof s.startsAt==='string'&&typeof s.endsAt==='string'&&Date.parse(s.startsAt)>=Date.parse(s.endsAt))return null;
  ids.add(s.id);
  sections.push({id:s.id,kind:s.kind as SectionKind,enabled:s.enabled,order:s.order,title:s.title.trim(),description:s.description.trim(),...(typeof s.ctaLabel==='string'&&typeof s.ctaHref==='string'?{ctaLabel:s.ctaLabel.trim(),ctaHref:s.ctaHref}:{}),...(typeof s.startsAt==='string'?{startsAt:s.startsAt}:{}),...(typeof s.endsAt==='string'?{endsAt:s.endsAt}:{})});
 }
 const seo=source.seo;
 if(seo!==undefined){if(!seo||typeof seo!=='object')return null;const s=seo as Record<string,unknown>;if(!safeText(s.title,120)||!safeText(s.description,320))return null;return {schemaVersion:1,sections,seo:{title:s.title.trim(),description:s.description.trim()}};}
 return {schemaVersion:1,sections};
}
export function visibleHomepageSections(content:HomepageContent,now=new Date()):HomepageSection[]{
 const time=now.getTime();if(!Number.isFinite(time))return [];
 return content.sections.filter(s=>s.enabled&&(!s.startsAt||Date.parse(s.startsAt)<=time)&&(!s.endsAt||Date.parse(s.endsAt)>time)).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
}
