'use client';
import {isMaterialFormat,materialFormats} from '../../../lib/learning/material-formats';
import {useState} from 'react';
import MaterialEditor,{categories,materialLabels,type MaterialRow} from './material-editor';
import {MaterialDownload} from './material-controls';
type Locale=keyof typeof materialLabels;
const extra={en:{status:'Status',all:'All statuses',limit:'Search covers the latest 100 accessible resources.'},bn:{status:'অবস্থা',all:'সব অবস্থা',limit:'সাম্প্রতিক ১০০টি উপলব্ধ সামগ্রীতে অনুসন্ধান।'},hi:{status:'स्थिति',all:'सभी स्थितियाँ',limit:'खोज नवीनतम 100 उपलब्ध संसाधनों तक सीमित है।'}} as const;
export default function MaterialLibrary({locale,items,teacher,formats=false}:{locale:Locale;items:MaterialRow[];teacher:boolean;formats?:boolean}){
 const t=materialLabels[locale],x=extra[locale], [search,setSearch]=useState(''),[category,setCategory]=useState('all'),[status,setStatus]=useState('all'),[format,setFormat]=useState('all');
 const fileType=(m:MaterialRow)=>isMaterialFormat(m.file_format)?m.file_format:'pdf';
 const formatLabel={en:'File type',bn:'ফাইলের ধরন',hi:'फ़ाइल प्रकार'}[locale];
 const state=(m:MaterialRow)=>m.archived_at?'archived':m.ready?'active':'draft';
 const q=search.trim().normalize('NFKC').toLocaleLowerCase();
 const visible=items.filter(m=>(teacher||state(m)==='active')&&(category==='all'||m.category===category)&&(status==='all'||state(m)===status)&&(!formats||format==='all'||fileType(m)===format)&&(!q||(m.title+' '+m.description).normalize('NFKC').toLocaleLowerCase().includes(q)));
 return <div className="material-library"><div className="discovery-filters"><label>{t.search}<input type="search" maxLength={200} value={search} onChange={e=>setSearch(e.target.value)}/></label><label>{t.category}<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">{t.all}</option>{categories.map(c=><option key={c} value={c}>{t[c]}</option>)}</select></label>{formats&&<label>{formatLabel}<select value={format} onChange={e=>setFormat(e.target.value)}><option value="all">{x.all}</option>{Object.keys(materialFormats).map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>}{teacher&&<label>{x.status}<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{x.all}</option>{(['active','archived','draft'] as const).map(s=><option key={s} value={s}>{t[s]}</option>)}</select></label>}</div><p role="status">{visible.length} / {items.length}</p>{!visible.length?<p>{t.empty}</p>:<ul className="resource-list">{visible.map(m=><li key={m.id} className="resource-card"><div className="resource-file-icon" aria-hidden="true">{fileType(m).toUpperCase()}</div><div className="resource-card-body"><h4>{m.title}</h4><p className="note">{t[m.category]} · {t[state(m)]} · {fileType(m).toUpperCase()}</p>{m.description&&<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.description}</p>}{m.ready&&!m.archived_at&&<MaterialDownload locale={locale} id={m.id} format={fileType(m)}/>}{teacher&&<MaterialEditor key={m.id+':'+m.revision} locale={locale} item={m}/>}</div></li>)}</ul>}<p className="note">{x.limit}</p></div>;
}
