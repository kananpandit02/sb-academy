'use client';
import {useSyncExternalStore} from 'react';
type Theme='system'|'light'|'dark';
const valid=(v:unknown):v is Theme=>v==='system'||v==='light'||v==='dark';
const event='sb-theme-change';
function snapshot():Theme{const v=document.documentElement.dataset.theme;return valid(v)?v:'system';}
function subscribe(notify:()=>void){
 const storage=(e:StorageEvent)=>{if(e.key==='sb-theme'||e.key===null){document.documentElement.dataset.theme=valid(e.newValue)?e.newValue:'system';notify();}};
 window.addEventListener(event,notify);window.addEventListener('storage',storage);
 return()=>{window.removeEventListener(event,notify);window.removeEventListener('storage',storage);};
}
export default function ThemeSwitcher({label,labels,expanded=false}:{label:string;labels:Record<Theme,string>;expanded?:boolean}){
 const theme=useSyncExternalStore(subscribe,snapshot,()=>'system' as Theme);
 function change(value:Theme){if(!valid(value))return;document.documentElement.dataset.theme=value;try{localStorage.setItem('sb-theme',value);}catch{}window.dispatchEvent(new Event(event));}
 return expanded?<fieldset className="appearance-options"><legend>{label}</legend>{(['light','dark','system'] as const).map(v=><button type="button" key={v} aria-pressed={theme===v} onClick={()=>change(v)}><span aria-hidden="true">{v==='light'?'☀':v==='dark'?'☾':'▣'}</span>{labels[v]}</button>)}</fieldset>:<label className="theme-control"><span className="sr-only">{label}</span><select aria-label={label} value={theme} onChange={e=>change(e.target.value as Theme)}>{(['system','light','dark'] as const).map(v=><option key={v} value={v}>{labels[v]}</option>)}</select></label>;
}
