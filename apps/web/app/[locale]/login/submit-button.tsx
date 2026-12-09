'use client';
import ActionButton from '../../../components/action-button';
import {useState,useEffect,useRef} from 'react';
import TurnstileWidget,{siteKey} from './turnstile';
import {useFormStatus} from 'react-dom';
import type {ReactNode} from 'react';
export default function SubmitButton({children,pending,locale,required=false}:{children:ReactNode;pending:string;locale:'en'|'bn'|'hi';required?:boolean}){
 const status=useFormStatus(),[token,setToken]=useState(''),[cycle,setCycle]=useState(0);
 const root=useRef<HTMLDivElement>(null),locked=useRef(false),wasPending=useRef(false);
 const needsCaptcha=required||Boolean(siteKey);
 useEffect(()=>{
  const form=root.current?.closest('form');if(!form)return;
  function guard(event:SubmitEvent){if(locked.current||status.pending||(needsCaptcha&&!token)){event.preventDefault();return;}locked.current=true;}
  form.addEventListener('submit',guard);
  return ()=>form.removeEventListener('submit',guard);
 },[status.pending,needsCaptcha,token]);
 useEffect(()=>{if(status.pending){wasPending.current=true;return;}if(wasPending.current){wasPending.current=false;locked.current=false;setToken('');setCycle(n=>n+1);}},[status.pending]);
 const unavailable={en:'Security verification is currently unavailable.',bn:'নিরাপত্তা যাচাই এখন উপলব্ধ নয়।',hi:'सुरक्षा सत्यापन अभी उपलब्ध नहीं है।'}[locale];
 return <div ref={root} className="login-submit-controls"><TurnstileWidget key={cycle} locale={locale} onToken={setToken}/>{required&&!siteKey&&<p role="alert" className="login-alert">{unavailable}</p>}<input type="hidden" name="captchaToken" value={token}/><ActionButton type="submit" disabled={needsCaptcha&&!token} busy={status.pending} pendingLabel={pending}>{children}</ActionButton></div>;
}
