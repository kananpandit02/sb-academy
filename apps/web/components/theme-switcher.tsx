'use client';
import {useEffect,useState} from 'react';
type Theme='system'|'light'|'dark';
const valid=(v:string|null):v is Theme=>v==='system'||v==='light'||v==='dark';
export default function ThemeSwitcher({label,labels}:{label:string;labels:Record<Theme,string>}){
 const [theme,setTheme]=useState<Theme>('system');
 useEffect(()=>{try{const v=localStorage.getItem('sb-theme');if(valid(v)){setTheme(v);document.documentElement.dataset.theme=v;}}catch{}},[]);
 function change(value:Theme){setTheme(value);document.documentElement.dataset.theme=value;try{localStorage.setItem('sb-theme',value)}catch{}}
 return <label className="theme-control"><span className="sr-only">{label}</span><select aria-label={label} value={theme} onChange={e=>change(e.target.value as Theme)}>{(['system','light','dark'] as const).map(v=><option key={v} value={v}>{labels[v]}</option>)}</select></label>;
}
