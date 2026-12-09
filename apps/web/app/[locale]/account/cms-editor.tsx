'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {sectionKinds,parseHomepageContent,visibleHomepageSections,type HomepageContent,type HomepageSection,type SiteLocale} from '../../../lib/cms/homepage-content';
import {saveCmsDraft,publishCmsVersion} from './cms-actions';
import ActionButton from '../../../components/action-button';
type Version={id:string;content:HomepageContent;createdAt:string};
export default function CmsEditor({locale,versions,publishedId,initial}:{locale:SiteLocale;versions:Version[];publishedId:string|null;initial:HomepageContent}){
 const router=useRouter();
 const operation=useRef(false);
 const [sections,setSections]=useState(initial.sections);
 const [seoTitle,setSeoTitle]=useState(initial.seo?.title??''),[seoDescription,setSeoDescription]=useState(initial.seo?.description??'');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState(false);
 const [savedId,setSavedId]=useState<string|null>(null);
 const [selected,setSelected]=useState('');
 const [previewDate,setPreviewDate]=useState('');
 const [publicationBase,setPublicationBase]=useState(publishedId);
 const publicationChanged=publicationBase!==publishedId;
 const change=(id:string,patch:Partial<HomepageSection>)=>{setSections(old=>old.map(s=>s.id===id?{...s,...patch}:s));setSavedId(null);setMessage('');};
 function add(){if(sections.length>=40)return;setSections(old=>[...old,{id:'section-'+crypto.randomUUID(),kind:'campaign',enabled:true,order:Math.min(1000,(old.at(-1)?.order??0)+10),title:'New section',description:'Enter content'}]);setSavedId(null);}
 function remove(id:string){setSections(old=>old.filter(s=>s.id!==id));setSavedId(null);}
 function load(id:string){const v=versions.find(x=>x.id===id);if(!v)return;setPublicationBase(publishedId);setSections(v.content.sections);setSeoTitle(v.content.seo?.title??'');setSeoDescription(v.content.seo?.description??'');setSavedId(v.id);setMessage('Version loaded. Changes will create a new draft.');}
 const normalized=()=>parseHomepageContent({schemaVersion:1,...(seoTitle||seoDescription?{seo:{title:seoTitle,description:seoDescription}}:{}),sections:sections.map(s=>{const {ctaLabel,ctaHref,startsAt,endsAt,...rest}=s;return {...rest,...(ctaLabel||ctaHref?{ctaLabel:ctaLabel??'',ctaHref:ctaHref??''}:{}),...(startsAt?{startsAt}:{}),...(endsAt?{endsAt}:{})};})});
 async function save(){if(operation.current)return;const content=normalized();if(!content){setMessage('Check section fields, links and UTC dates.');return;}operation.current=true;setBusy(true);try{const id=await saveCmsDraft(locale,content);setSavedId(id);setMessage(id?'Draft saved.':'Draft could not be saved.');if(id)router.refresh();}catch{setMessage('Draft could not be saved.');}finally{operation.current=false;setBusy(false);}}
 async function publish(){if(operation.current||!savedId||publicationChanged||!window.confirm('Publish this saved version? This replaces the current pilot homepage.'))return;operation.current=true;setBusy(true);try{const ok=await publishCmsVersion(locale,savedId,publicationBase);setMessage(ok?'Version published.':'Publication failed or another administrator published first. Refresh and review.');if(ok){setPublicationBase(savedId);setSavedId(null);router.refresh();}}catch{setMessage('Publication failed.');}finally{operation.current=false;setBusy(false);}}
 function resetToPublished(){if(operation.current)return;const version=versions.find(v=>v.id===publishedId);const content=version?.content??initial;setSections(content.sections);setSeoTitle(content.seo?.title??'');setSeoDescription(content.seo?.description??'');setSavedId(null);setSelected(version?.id??'');setPublicationBase(publishedId);setMessage('Editor reloaded from the current published version.');}
 const valid=normalized();
 const previewTime=previewDate?new Date(previewDate):new Date();
 const previewTimeValid=Number.isFinite(previewTime.getTime());
 const visibleCount=valid?visibleHomepageSections(valid).length:0;
 return <section className="info-panel" aria-labelledby="cms-heading" style={{display:'grid',gap:16}}>
 <header><p className="eyebrow">SΣB ACADEMY · CMS PILOT</p><h2 id="cms-heading">Homepage Content Studio</h2><p>Content locale: {locale.toUpperCase()}. Save an immutable draft before publishing.</p></header>
 {publicationChanged&&<p role="alert">Another version is now published. Review the current publication before publishing another version.</p>}
 <div className="note">{sections.length} sections · {visibleCount} currently visible · {savedId?'Saved version':'Unsaved editor'} </div>
 <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Reload the published content and discard unsaved edits?'))resetToPublished();}}>Reload published content</button>
 <label>Version history<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);load(e.target.value);}}><option value="">Choose a version</option>{versions.map(v=><option key={v.id} value={v.id}>{new Date(v.createdAt).toLocaleString()} {v.id===publishedId?'(Published)':v.id.slice(0,8)}</option>)}</select></label>
 <fieldset disabled={busy} style={{display:'grid',gap:10,minWidth:0}}><legend>Search and social metadata</legend><label>SEO title<input maxLength={120} value={seoTitle} onChange={e=>{setSeoTitle(e.target.value);setSavedId(null);}}/></label><label>SEO description<textarea maxLength={320} rows={3} value={seoDescription} onChange={e=>{setSeoDescription(e.target.value);setSavedId(null);}}/></label><p className="note">Leave both blank to use default metadata. Search indexing remains disabled during the pilot.</p></fieldset>
 {sections.map(s=><fieldset key={s.id} disabled={busy} style={{display:'grid',gap:10,minWidth:0,border:'1px solid currentColor',borderRadius:12,padding:14}}><legend>{s.kind} · {s.id.slice(0,18)}</legend>
 <label>Section type<select value={s.kind} onChange={e=>change(s.id,{kind:e.target.value as HomepageSection['kind']})}>{sectionKinds.map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Title<input maxLength={180} value={s.title} onChange={e=>change(s.id,{title:e.target.value})}/></label>
 <label>Description<textarea rows={4} maxLength={4000} value={s.description} onChange={e=>change(s.id,{description:e.target.value})}/></label>
 <label>Display order<input type="number" min={0} max={1000} value={s.order} onChange={e=>change(s.id,{order:Number(e.target.value)})}/></label>
 <label><input type="checkbox" checked={s.enabled} onChange={e=>change(s.id,{enabled:e.target.checked})}/> Visible</label>
 <label>Button label<input maxLength={80} value={s.ctaLabel??''} onChange={e=>change(s.id,{ctaLabel:e.target.value})}/></label>
 <label>Button link<input maxLength={1024} value={s.ctaHref??''} onChange={e=>change(s.id,{ctaHref:e.target.value})}/></label>
 <label>Start (UTC ISO, optional)<input placeholder="2027-01-01T00:00:00Z" value={s.startsAt??''} onChange={e=>change(s.id,{startsAt:e.target.value})}/></label>
 <label>End (UTC ISO, optional)<input placeholder="2027-02-01T00:00:00Z" value={s.endsAt??''} onChange={e=>change(s.id,{endsAt:e.target.value})}/></label>
 <button type="button" onClick={()=>remove(s.id)}>Remove section</button></fieldset>)}
 <div style={{display:'flex',flexWrap:'wrap',gap:10}}><button type="button" disabled={busy||sections.length>=40} onClick={add}>Add section</button><button type="button" disabled={!valid||busy} onClick={()=>setPreview(!preview)}>{preview?'Hide preview':'Preview content'}</button><ActionButton type="button" busy={busy} disabled={!valid} pendingLabel="Working…" onClick={save}>Save draft</ActionButton><ActionButton type="button" disabled={!savedId||busy||publicationChanged} pendingLabel="Publishing…" onClick={publish}>Publish saved version</ActionButton></div>
 {message&&<p role="status">{message}</p>}
 {preview&&valid&&<section aria-label="Content preview"><h3>Visible sections · preview only</h3><label>Preview at local date and time (optional)<input type="datetime-local" value={previewDate} onChange={e=>setPreviewDate(e.target.value)}/></label><p className="note">Preview time affects this preview only, not publication or scheduling.</p>{!previewTimeValid&&<p role="alert">Choose a valid preview date.</p>}{visibleHomepageSections(valid,previewTime).map(s=><article key={s.id} className="info-panel"><h4>{s.title}</h4><p style={{whiteSpace:'pre-wrap'}}>{s.description}</p>{s.ctaLabel&&<p>{s.ctaLabel} · {s.ctaHref}</p>}</article>)}</section>}
 </section>;
}
