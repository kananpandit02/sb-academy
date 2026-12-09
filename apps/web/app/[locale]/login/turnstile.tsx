'use client';
import Script from 'next/script';
import {useEffect,useRef,useState} from 'react';
type Locale='en'|'bn'|'hi';
type Turnstile={render:(el:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void;reset:(id:string)=>void};
const api=()=> (window as unknown as {turnstile?:Turnstile}).turnstile;
export const siteKey=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY??'';
const labels={en:['Security verification','Verification complete','Verification unavailable or expired. Retry.','Retry'],bn:['নিরাপত্তা যাচাই','যাচাই সম্পূর্ণ','যাচাই ব্যর্থ বা মেয়াদ শেষ। আবার চেষ্টা করুন।','আবার চেষ্টা করুন'],hi:['सुरक्षा सत्यापन','सत्यापन पूरा','सत्यापन विफल या समाप्त। फिर प्रयास करें।','फिर प्रयास करें']};
export default function TurnstileWidget({locale,onToken}:{locale:Locale;onToken:(token:string)=>void}){
 const el=useRef<HTMLDivElement>(null),id=useRef<string|null>(null),callback=useRef(onToken);
 const [ready,setReady]=useState(false),[status,setStatus]=useState<'waiting'|'ok'|'error'>('waiting'),[retry,setRetry]=useState(0);
 useEffect(()=>{callback.current=onToken;},[onToken]);
 useEffect(()=>{if(!ready||!siteKey||!el.current)return;const client=api();if(!client){callback.current('');setStatus('error');return;}
 let active=true;setStatus('waiting');callback.current('');const clear=()=>{if(active){callback.current('');setStatus('error');}};
 try{id.current=client.render(el.current,{sitekey:siteKey,theme:'auto',size:'flexible',language:locale==='bn'?'auto':locale,'response-field':false,callback:(token:string)=>{if(active&&typeof token==='string'&&token.length>0){callback.current(token);setStatus('ok');}else if(active){clear();}},'expired-callback':clear,'error-callback':clear,'timeout-callback':clear});}catch{clear();}
 return ()=>{active=false;callback.current('');if(id.current!==null){client.remove(id.current);id.current=null;}};
 },[ready,retry,locale]);
 if(!siteKey)return null;
 const t=labels[locale];
 return <div className="turnstile-shell" aria-busy={status==='waiting'}><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={()=>setReady(true)} onError={()=>{callback.current('');setStatus('error');}}/><div className="turnstile-native" ref={el}/><small className={status==='error'?'turnstile-error':'sr-only'} role="status">{t[status==='ok'?1:status==='error'?2:0]}</small>{status==='error'&&<button type="button" className="onboard-back" onClick={()=>{setStatus('waiting');callback.current('');if(api()){setReady(true);setRetry(n=>n+1);}else window.location.reload();}}>{t[3]}</button>}</div>;
}
