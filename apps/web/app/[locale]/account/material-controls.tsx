'use client';
import {useState,useRef} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import ActionButton from '../../../components/action-button';
import {reserveMaterial,finishMaterial,materialDownload} from './material-actions';
const copy={en:['Upload study material','Batch','Title','PDF (maximum 5 MB)','Upload PDF','Uploading…','Material published.','Upload failed. Check your file and permissions.','Download PDF','Preparing download…','Download unavailable.'],bn:['পাঠ্যসামগ্রী আপলোড','ব্যাচ','শিরোনাম','PDF (সর্বোচ্চ ৫ MB)','PDF আপলোড','আপলোড হচ্ছে…','পাঠ্যসামগ্রী প্রকাশিত।','ফাইল ও অনুমতি যাচাই করুন।','PDF ডাউনলোড','ডাউনলোড প্রস্তুত হচ্ছে…','ডাউনলোড উপলব্ধ নয়।'],hi:['अध्ययन सामग्री अपलोड','बैच','शीर्षक','PDF (अधिकतम 5 MB)','PDF अपलोड','अपलोड हो रहा है…','सामग्री प्रकाशित हुई।','फ़ाइल और अनुमति जाँचें।','PDF डाउनलोड','डाउनलोड तैयार हो रहा है…','डाउनलोड उपलब्ध नहीं है।']};
type Locale=keyof typeof copy;
export function MaterialUpload({locale,batches}:{locale:Locale;batches:{id:string;title:string}[]}){
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 async function submit(form:HTMLFormElement){
 if(lock.current)return;lock.current=true;setBusy(true);setResult(null);
 try{const data=new FormData(form),file=data.get('file'),batch=data.get('batch'),title=data.get('title');
 if(!(file instanceof File)||file.size<5||file.size>5242880||file.type!=='application/pdf'||typeof batch!=='string'||typeof title!=='string'||await file.slice(0,5).text()!=='%PDF-')throw Error('invalid');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)throw Error('config');
 const path=await reserveMaterial(batch,title);if(!path)throw Error('reserve');
 const client=createBrowserClient(url,key);
 const {error}=await client.storage.from('study-materials').upload(path,file,{contentType:'application/pdf',upsert:false});
 if(error||!await finishMaterial(locale,path))throw Error('upload');
 form.reset();setResult(true);
 }catch{setResult(false);}finally{lock.current=false;setBusy(false);}
 }
 if(!batches.length)return null;
 return <section className="info-panel"><h2>{t[0]}</h2><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><fieldset disabled={busy} style={{display:'grid',gap:12,border:0,padding:0,minWidth:0}}><label>{t[1]}<select name="batch">{batches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label>{t[2]}<input name="title" required maxLength={200}/></label><label>{t[3]}<input type="file" name="file" accept="application/pdf,.pdf" required/></label></fieldset><ActionButton type="submit" busy={busy} pendingLabel={t[5]}>{t[4]}</ActionButton>{result!==null&&<p role={result?'status':'alert'}>{result?t[6]:t[7]}</p>}</form></section>;
}
export function MaterialDownload({locale,id}:{locale:Locale;id:string}){
 const t=copy[locale],lock=useRef(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 async function download(){if(lock.current)return;lock.current=true;setBusy(true);setFailed(false);try{const url=await materialDownload(id);if(!url)throw Error('download');const a=document.createElement('a');a.href=url;a.rel='noreferrer';a.click();}catch{setFailed(true);}finally{lock.current=false;setBusy(false);}}
 return <div><ActionButton type="button" busy={busy} pendingLabel={t[9]} onClick={download}>{t[8]}</ActionButton>{failed&&<p role="alert">{t[10]}</p>}</div>;
}
