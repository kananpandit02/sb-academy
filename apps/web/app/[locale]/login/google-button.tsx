'use client';
import {useFormStatus} from 'react-dom';
import type {ReactNode} from 'react';

export default function GoogleButton({children,pendingLabel}:{children:ReactNode;pendingLabel:string}){
 const {pending}=useFormStatus();
 return <>
  <button type="submit" className="aurora-google" disabled={pending} aria-busy={pending} style={pending?{opacity:0.78,cursor:'wait'}:undefined}>
   {pending?<span aria-hidden="true" style={{width:19,height:19,borderRadius:'9999px',border:'2.5px solid rgba(83,52,200,0.22)',borderTopColor:'#5334C8',display:'inline-block',animation:'sb-spin 0.75s linear infinite'}}/>:children}
   {pending?pendingLabel:null}
  </button>
  {pending&&<div role="status" aria-live="polite" style={{position:'fixed',inset:0,zIndex:9999,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:14,background:'rgba(9,13,30,0.72)',backdropFilter:'blur(8px)',color:'#fff'}}>
   <style>{`@keyframes sb-spin{to{transform:rotate(360deg)}}`}</style>
   <div style={{position:'relative',width:84,height:84,display:'grid',placeItems:'center'}}>
    <div style={{position:'absolute',inset:0,borderRadius:'9999px',border:'3px solid rgba(147,51,234,0.25)',borderTopColor:'#38BDF8',borderRightColor:'#EC4899',animation:'sb-spin 1.1s linear infinite'}}/>
    <img src="/brand/sb-aurora.svg" alt="" width={54} height={54}/>
   </div>
   <strong style={{fontSize:'0.95rem',letterSpacing:'0.01em'}}>{pendingLabel}</strong>
  </div>}
 </>;
}
