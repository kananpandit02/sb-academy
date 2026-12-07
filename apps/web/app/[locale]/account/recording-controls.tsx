'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {createBrowserClient} from '@supabase/ssr';
import {reserveRecording,changeRecording,recordingPlayback} from './recording-actions';
const labels={en:{upload:'Upload recording draft',title:'Recording title',file:'MP4 (pilot maximum 6 MiB)',consent:'I confirm that required recording and sharing permissions have been obtained.',busy:'Working…',saved:'Draft uploaded. Publish separately from the recording library.',error:'Action failed. Check permissions and try again.',publish:'Publish recording',revoke:'Revoke recording',watch:'Watch recording',close:'Close player',refresh:'Request fresh playback link',confirm:'Confirm publication or revocation',note:'Playback links expire after five minutes; previously issued links may remain usable until expiry.'},bn:{upload:'রেকর্ডিং খসড়া আপলোড',title:'রেকর্ডিং শিরোনাম',file:'MP4 (পাইলট সর্বোচ্চ ৬ MiB)',consent:'রেকর্ডিং ও শেয়ারের প্রয়োজনীয় অনুমতি পেয়েছি।',busy:'কাজ চলছে…',saved:'খসড়া আপলোড হয়েছে। লাইব্রেরি থেকে প্রকাশ করুন।',error:'কাজটি ব্যর্থ। অনুমতি যাচাই করুন।',publish:'প্রকাশ করুন',revoke:'প্রত্যাহার করুন',watch:'রেকর্ডিং দেখুন',close:'প্লেয়ার বন্ধ করুন',refresh:'নতুন লিংক নিন',confirm:'প্রকাশ বা প্রত্যাহার নিশ্চিত করুন',note:'লিংক পাঁচ মিনিটে মেয়াদ শেষ হয়; পুরনো লিংক ততক্ষণ কাজ করতে পারে।'},hi:{upload:'रिकॉर्डिंग प्रारूप अपलोड करें',title:'रिकॉर्डिंग शीर्षक',file:'MP4 (पायलट अधिकतम 6 MiB)',consent:'रिकॉर्डिंग और साझा करने की आवश्यक अनुमति प्राप्त है।',busy:'कार्य जारी…',saved:'प्रारूप अपलोड हुआ। लाइब्रेरी से प्रकाशित करें।',error:'कार्रवाई विफल। अनुमति जाँचें।',publish:'प्रकाशित करें',revoke:'वापस लें',watch:'रिकॉर्डिंग देखें',close:'प्लेयर बंद करें',refresh:'नया लिंक लें',confirm:'प्रकाशन या वापसी की पुष्टि करें',note:'लिंक पाँच मिनट में समाप्त होते हैं; पहले जारी लिंक तब तक काम कर सकते हैं।'}} as const;
type Locale=keyof typeof labels;
export function RecordingUpload({id,locale}:{id:string;locale:Locale}){
 const t=labels[locale],router=useRouter(),lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 async function submit(form:HTMLFormElement){
 if(lock.current)return;const values=new FormData(form);lock.current=true;setBusy(true);setResult(null);
 try{const file=values.get('file'),title=values.get('title');if(!(file instanceof File)||file.type!=='video/mp4'||file.size<12||file.size>6291456||typeof title!=='string'||values.get('consent')!=='yes'||await file.slice(4,8).text()!=='ftyp')throw Error('file');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)throw Error('config');
 const path=await reserveRecording(id,title,true);if(!path)throw Error('reserve');
 const {error}=await createBrowserClient(url,key).storage.from('class-recordings').upload(path,file,{contentType:'video/mp4',upsert:false});
 if(error)throw Error('upload');form.reset();setResult(true);router.refresh();
 }catch{setResult(false);}finally{lock.current=false;setBusy(false);}
 }
 return <details><summary>{t.upload}</summary><form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><fieldset disabled={busy}><label>{t.title}<input name="title" required maxLength={200}/></label><label>{t.file}<input name="file" type="file" accept="video/mp4,.mp4" required/></label><label><input type="checkbox" name="consent" value="yes" required/>{t.consent}</label></fieldset><button type="submit" disabled={busy}>{busy?t.busy:t.upload}</button>{result!==null&&<p role={result?'status':'alert'}>{result?t.saved:t.error}</p>}</form></details>;
}
export function RecordingPublication({id,locale,published}:{id:string;locale:Locale;published:boolean}){
 const t=labels[locale],router=useRouter(),lock=useRef(false),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[failed,setFailed]=useState(false);
 async function run(){if(lock.current||!confirmed)return;lock.current=true;setBusy(true);setFailed(false);try{if(!await changeRecording(locale,id,published?'revoke':'publish'))throw Error('change');setConfirmed(false);router.refresh();}catch{setFailed(true);}finally{lock.current=false;setBusy(false);}}
 return <div><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>{t.confirm}</label><button type="button" disabled={busy||!confirmed} onClick={()=>void run()}>{busy?t.busy:published?t.revoke:t.publish}</button>{failed&&<p role="alert">{t.error}</p>}</div>;
}
export function RecordingPlayer({id,locale}:{id:string;locale:Locale}){
 const t=labels[locale],lock=useRef(false),[busy,setBusy]=useState(false),[url,setUrl]=useState<string|null>(null),[failed,setFailed]=useState(false);
 async function play(){if(lock.current)return;lock.current=true;setBusy(true);setFailed(false);setUrl(null);try{const r=await recordingPlayback(id);if(!r)throw Error('access');setUrl(r);}catch{setFailed(true);}finally{lock.current=false;setBusy(false);}}
 return <div><button type="button" disabled={busy} onClick={()=>void play()}>{busy?t.busy:url?t.refresh:t.watch}</button>{url&&<><video key={url} src={url} controls playsInline preload="metadata" style={{width:'100%',maxHeight:480,background:'#000'}} onError={()=>setFailed(true)}/><button type="button" onClick={()=>setUrl(null)}>{t.close}</button><p className="note">{t.note}</p></>}{failed&&<p role="alert">{t.error}</p>}</div>;
}
