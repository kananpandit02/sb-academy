'use client';
import {useState,useId,useEffect,useRef} from 'react';
import type {Locale} from '@sb/i18n';
import styles from './cms-homepage.module.css';
const universes=[{id:'aurora',symbol:'Σ',accent:'#F5DFA7',secondary:'#8FCEB3',gold:'#F5DFA7'},{id:'geometry',symbol:'π',accent:'#A7D7C0',secondary:'#F5DFA7',gold:'#F8F6F0'},{id:'calculus',symbol:'∫',accent:'#F5DFA7',secondary:'#A7D7C0',gold:'#F5DFA7'}] as const;
const labels={en:{group:'Choose mathematical universe',aurora:'Aurora',geometry:'Geometry',calculus:'Calculus'},bn:{group:'গণিতের জগৎ নির্বাচন করুন',aurora:'অরোরা',geometry:'জ্যামিতি',calculus:'ক্যালকুলাস'},hi:{group:'गणितीय संसार चुनें',aurora:'ऑरोरा',geometry:'ज्यामिति',calculus:'कलन'}} as const;
export default function MathverseUniverse({locale}:{locale:Locale}){
 const [index,setIndex]=useState(0),id=useId(),u=universes[index],t=labels[locale];
 const [paused,setPaused]=useState(false),[visible,setVisible]=useState(false),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{const node=root.current;if(!node||typeof IntersectionObserver==='undefined')return;const observer=new IntersectionObserver(entries=>setVisible(entries.some(e=>e.isIntersecting)),{threshold:.1});observer.observe(node);return()=>observer.disconnect();},[]);
 const motion={en:{pause:'Pause animation',resume:'Resume animation'},bn:{pause:'অ্যানিমেশন থামান',resume:'অ্যানিমেশন চালু করুন'},hi:{pause:'एनीमेशन रोकें',resume:'एनीमेशन चलाएँ'}}[locale];
 return <div ref={root} className={styles.universePanel} data-motion={paused||!visible?"paused":"running"}><div className={styles.universe} aria-hidden="true" style={{background:'radial-gradient(circle,'+u.accent+'25,transparent 66%)'}}>
 <svg viewBox="0 0 400 400" className={styles.orbits}><g fill="none" strokeWidth="1"><ellipse cx="200" cy="200" rx="176" ry="76" transform="rotate(35 200 200)" stroke={u.accent}/><ellipse cx="200" cy="200" rx="176" ry="76" transform="rotate(-35 200 200)" stroke={u.secondary}/><circle cx="200" cy="200" r="146" stroke={u.accent} strokeDasharray="3 10"/>{u.id==='geometry'?<path d="M200 35 L365 295 L35 295 Z M35 105 L365 105 L200 365 Z" stroke={u.gold}/>:<path d="M30 200 Q115 5 200 200 T370 200 M30 200 Q115 395 200 200 T370 200" stroke={u.gold}/>}</g></svg>
 <span className={styles.sigma} style={{color:u.gold}}>{u.symbol}</span><span className={styles.symbol} style={{top:'14%',left:'25%'}}>∫</span><span className={styles.symbol} style={{top:'72%',left:'76%'}}>π</span><span className={styles.symbol} style={{top:'20%',left:'75%'}}>∞</span><span className={styles.symbol} style={{top:'73%',left:'15%'}}>√</span></div>
 <div className={styles.universeChoices} role="group" aria-labelledby={id}><span id={id} className={styles.srOnly}>{t.group}</span>{universes.map((v,i)=><button key={v.id} type="button" aria-pressed={index===i} onClick={()=>setIndex(i)}>{t[v.id]}</button>)}</div><button type="button" className={styles.motionToggle} onClick={()=>setPaused(v=>!v)}>{paused?motion.resume:motion.pause}</button></div>;
}
