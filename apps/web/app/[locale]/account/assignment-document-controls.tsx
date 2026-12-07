'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {createBrowserClient} from '@supabase/ssr';
import {detectMaterialFormat,matchesMaterialHeader,materialFormats} from '../../../lib/learning/material-formats';
import {reserveAssignmentDocument,finishAssignmentDocument,assignmentDocumentDownload} from './assignment-document-actions';
const copy={
 en:{title:'Submit a document or handwritten answer',file:'PDF, JPEG or PNG (maximum 5 MiB)',answer:'Optional explanation',confirm:'I confirm this is my final submission.',submit:'Submit document',busy:'Uploading and submitting…',success:'Submission recorded.',error:'Unable to submit. Check the file, deadline and connection.',download:'Download submitted document',loading:'Preparing download…',downloadError:'Document unavailable.',selected:'Selected file',retry:'If upload succeeded but submission failed, retry with the same file.'},
 bn:{title:'নথি বা হাতে লেখা উত্তর জমা দিন',file:'PDF, JPEG বা PNG (সর্বোচ্চ ৫ MiB)',answer:'ঐচ্ছিক ব্যাখ্যা',confirm:'এটি আমার চূড়ান্ত জমা বলে নিশ্চিত করছি।',submit:'নথি জমা দিন',busy:'আপলোড ও জমা হচ্ছে…',success:'উত্তর জমা হয়েছে।',error:'ফাইল, সময়সীমা ও সংযোগ যাচাই করুন।',download:'জমা দেওয়া নথি ডাউনলোড',loading:'ডাউনলোড প্রস্তুত হচ্ছে…',downloadError:'নথি উপলব্ধ নয়।',selected:'নির্বাচিত ফাইল',retry:'আপলোড হলে কিন্তু জমা না হলে একই ফাইল দিয়ে আবার চেষ্টা করুন।'},
 hi:{title:'दस्तावेज़ या हस्तलिखित उत्तर जमा करें',file:'PDF, JPEG या PNG (अधिकतम 5 MiB)',answer:'वैकल्पिक विवरण',confirm:'मैं पुष्टि करता हूँ कि यह मेरा अंतिम उत्तर है।',submit:'दस्तावेज़ जमा करें',busy:'अपलोड और जमा हो रहा है…',success:'उत्तर जमा हुआ।',error:'फ़ाइल, समय सीमा और कनेक्शन जाँचें।',download:'जमा दस्तावेज़ डाउनलोड करें',loading:'डाउनलोड तैयार हो रहा है…',downloadError:'दस्तावेज़ उपलब्ध नहीं है।',selected:'चुनी गई फ़ाइल',retry:'अपलोड सफल होने पर भी उत्तर जमा न हो तो उसी फ़ाइल से पुनः प्रयास करें।'}
} as const;
function labels(locale:string){return copy[locale as keyof typeof copy]??copy.en;}
export function AssignmentDocumentUpload({locale,id}:{locale:string;id:string}){
 const t=labels(locale),router=useRouter(),lock=useRef(false),uploaded=useRef<{path:string;file:File}|null>(null),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[result,setResult]=useState<'success'|'error'|null>(null);
 async function submit(form:HTMLFormElement){
 if(lock.current)return;const data=new FormData(form),selected=uploaded.current?.file??data.get('file'),answer=data.get('answer');
 if(!(selected instanceof File)||typeof answer!=='string'||answer.length>20000||data.get('confirm')!=='yes'){setResult('error');return;}
 lock.current=true;setBusy(true);setResult(null);
 try{
 const kind=detectMaterialFormat(selected.name,selected.type,selected.size);
 if(!kind||!['pdf','jpg','png'].includes(kind)||selected.size>5242880||!matchesMaterialHeader(kind,new Uint8Array(await selected.slice(0,12).arrayBuffer())))throw Error('file');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)throw Error('config');
 let path:string;
 if(uploaded.current){path=uploaded.current.path;}
 else{
 const reservation=await reserveAssignmentDocument(id,kind);if(!reservation)throw Error('reserve');path=reservation;
 const client=createBrowserClient(url,key);
 const {error}=await client.storage.from('assignment-answers').upload(path,selected,{contentType:materialFormats[kind].mime,upsert:false});
 if(error)throw Error('upload');
 if(file)uploaded.current={path,file};
 }
 if(!await finishAssignmentDocument(locale,id,path,answer))throw Error('submit');
 setResult('success');form.reset();setFile(null);uploaded.current=null;router.refresh();
 }catch{setResult('error');}finally{lock.current=false;setBusy(false);}
 }
 return <details><summary>{t.title}</summary><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><fieldset disabled={busy||result==='success'} style={{display:'grid',gap:12,border:0,padding:0,minWidth:0}}><label>{t.file}<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png" required={!uploaded.current} onChange={e=>{setFile(e.target.files?.[0]??null);setResult(null);}} disabled={!!uploaded.current}/></label>{file&&<p className="note" style={{overflowWrap:'anywhere'}}>{t.selected}: {file.name} · {(file.size/1048576).toFixed(2)} MiB</p>}<label>{t.answer}<textarea name="answer" maxLength={20000} rows={4}/></label><label><input type="checkbox" name="confirm" value="yes" required/>{t.confirm}</label></fieldset><button type="submit" disabled={busy||result==='success'}>{busy?t.busy:t.submit}</button>{result&&<p role={result==='success'?'status':'alert'}>{t[result]}</p>}{result==='error'&&uploaded.current&&<p className="note">{t.retry}</p>}</form></details>;
}
export function AssignmentDocumentDownload({locale,id,student}:{locale:string;id:string;student:string}){
 const t=labels(locale),lock=useRef(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 async function download(){if(lock.current)return;lock.current=true;setBusy(true);setFailed(false);try{const url=await assignmentDocumentDownload(id,student);if(!url)throw Error('download');const link=document.createElement('a');link.href=url;link.rel='noreferrer';link.click();}catch{setFailed(true);}finally{lock.current=false;setBusy(false);}}
 return <div><button type="button" disabled={busy} onClick={()=>void download()}>{busy?t.loading:t.download}</button>{failed&&<p role="alert">{t.downloadError}</p>}</div>;
}
