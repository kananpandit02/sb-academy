import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
import MaterialLibrary from './material-library';
import type {MaterialRow} from './material-editor';
import {MaterialDownload} from './material-controls';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Study materials','No materials available.','Materials temporarily unavailable.'],bn:['পাঠ্যসামগ্রী','কোনো পাঠ্যসামগ্রী নেই।','পাঠ্যসামগ্রী সাময়িকভাবে উপলব্ধ নয়।'],hi:['अध्ययन सामग्री','कोई सामग्री उपलब्ध नहीं है।','सामग्री अस्थायी रूप से उपलब्ध नहीं है।']};
export default async function MaterialList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale];
 const pilot=process.env.NODE_ENV!=='production'&&process.env.MATERIAL_MANAGEMENT_PILOT==='true';
 if(pilot){
 const teacher=account.profile.role==='educator';
 if(account.profile.status!=='active'||(!teacher&&account.profile.role!=='student'))return null;
 const formats=process.env.MATERIAL_FORMATS_PILOT==='true';
 const query=account.client.from('study_materials').select(formats?'id,title,description,category,revision,archived_at,ready,file_format':'id,title,description,category,revision,archived_at,ready');
 const {data,error}=await (teacher?query:query.eq('ready',true).is('archived_at',null)).order('created_at',{ascending:false}).limit(100);
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[2]}</p>:<MaterialLibrary locale={locale} items={(data??[]) as unknown as MaterialRow[]} teacher={teacher} formats={formats}/>}</section>;
 }
 const {data,error}=await account.client.from('study_materials').select('id,title').eq('ready',true).order('created_at',{ascending:false}).limit(100);
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[2]}</p>:!data?.length?<p>{t[1]}</p>:<ul>{data.map(m=><li key={m.id} style={{marginBlock:12}}><strong>{m.title}</strong><MaterialDownload locale={locale} id={m.id}/></li>)}</ul>}</section>;
}
