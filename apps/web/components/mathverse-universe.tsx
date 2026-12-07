'use client';
import {useState,useId} from 'react';
import type {Locale} from '@sb/i18n';
import styles from './cms-homepage.module.css';
const universes=[{id:'aurora',symbol:'Σ',accent:'#a78bfa',secondary:'#67e8f9',gold:'#fcd58b'},{id:'geometry',symbol:'π',accent:'#67e8f9',secondary:'#a7f3d0',gold:'#e0f2fe'},{id:'calculus',symbol:'∫',accent:'#f9a8d4',secondary:'#c4b5fd',gold:'#fde68a'}] as const;
const labels={en:{group:'Choose mathematical universe',aurora:'Aurora',geometry:'Geometry',calculus:'Calculus'},bn:{group:'গণিতের জগৎ নির্বাচন করুন',aurora:'অরোরা',geometry:'জ্যামিতি',calculus:'ক্যালকুলাস'},hi:{group:'गणितीय संसार चुनें',aurora:'ऑरोरा',geometry:'ज्यामिति',calculus:'कलन'}} as const;
export default function MathverseUniverse({locale}:{locale:Locale}){
 const [index,setIndex]=useState(0),id=useId(),u=universes[index],t=labels[locale];
 return <div className={styles.universePanel}><div className={styles.universe} aria-hidden="true" style={{background:'radial-gradient(circle,'+u.accent+'25,transparent 66%)'}}>
 <svg viewBox="0 0 400 400" className={styles.orbits}><g fill="none" strokeWidth="1"><ellipse cx="200" cy="200" rx="176" ry="76" transform="rotate(35 200 200)" stroke={u.accent}/><ellipse cx="200" cy="200" rx="176" ry="76" transform="rotate(-35 200 200)" stroke={u.secondary}/><circle cx="200" cy="200" r="146" stroke={u.accent} strokeDasharray="3 10"/>{u.id==='geometry'?<path d="M200 35 L365 295 L35 295 Z M35 105 L365 105 L200 365 Z" stroke={u.gold}/>:<path d="M30 200 Q115 5 200 200 T370 200 M30 200 Q115 395 200 200 T370 200" stroke={u.gold}/>}</g></svg>
 <span className={styles.sigma} style={{color:u.gold}}>{u.symbol}</span><span className={styles.symbol} style={{top:'14%',left:'25%'}}>∫</span><span className={styles.symbol} style={{top:'72%',left:'76%'}}>π</span><span className={styles.symbol} style={{top:'20%',left:'75%'}}>∞</span><span className={styles.symbol} style={{top:'73%',left:'15%'}}>√</span></div>
 <div className={styles.universeChoices} role="group" aria-labelledby={id}><span id={id} className={styles.srOnly}>{t.group}</span>{universes.map((v,i)=><button key={v.id} type="button" aria-pressed={index===i} onClick={()=>setIndex(i)}>{t[v.id]}</button>)}</div></div>;
}
