'use client';
import {useState,useEffect,useTransition,useRef} from 'react';
import {useRouter} from 'next/navigation';
const copy={en:{refresh:'Refresh class status',auto:'Auto-refresh while viewing (every 60 seconds, for 10 minutes)',busy:'Refreshing…'},bn:{refresh:'ক্লাসের অবস্থা রিফ্রেশ করুন',auto:'দেখার সময় স্বয়ংক্রিয় রিফ্রেশ (৬০ সেকেন্ড অন্তর, ১০ মিনিট)',busy:'রিফ্রেশ হচ্ছে…'},hi:{refresh:'कक्षा स्थिति रीफ्रेश करें',auto:'देखते समय स्वतः रीफ्रेश (हर 60 सेकंड, 10 मिनट)',busy:'रीफ्रेश हो रहा है…'}} as const;
export default function ClassStatusRefresh({locale}:{locale:keyof typeof copy}){
 const t=copy[locale],router=useRouter(),[auto,setAuto]=useState(false),[pending,startTransition]=useTransition(),root=useRef<HTMLDivElement>(null),busy=useRef(false);
 useEffect(()=>{busy.current=pending;},[pending]);
 useEffect(()=>{if(!auto)return;const until=Date.now()+600000;const timer=window.setInterval(()=>{if(Date.now()>=until){setAuto(false);return;}const rect=root.current?.getBoundingClientRect();if(document.visibilityState==='visible'&&rect&&rect.bottom>0&&rect.top<window.innerHeight&&!busy.current&&!document.activeElement?.closest('form,button,input,select,textarea'))startTransition(()=>router.refresh());},60000);return()=>window.clearInterval(timer);},[auto,router]);
 return <div ref={root} className="live-refresh"><button type="button" disabled={pending} onClick={()=>startTransition(()=>router.refresh())}>{pending?t.busy:t.refresh}</button><label><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);e.currentTarget.blur();}}/>{t.auto}</label></div>;
}
