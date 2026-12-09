'use client';
import {useState,type ReactNode} from 'react';
const copy={
 en:{title:'Discover your next learning journey.',search:'Search courses',allLevels:'All academic levels',allLanguages:'All languages',empty:'No courses match your search.',count:'Matching courses',clear:'Clear filters',level:'Academic level',language:'Teaching language'},
 bn:{title:'আপনার পরবর্তী শিক্ষার যাত্রা আবিষ্কার করুন।',search:'কোর্স খুঁজুন',allLevels:'সব শিক্ষার স্তর',allLanguages:'সব ভাষা',empty:'আপনার অনুসন্ধানের সঙ্গে কোনো কোর্স মেলেনি।',count:'মিলে যাওয়া কোর্স',clear:'ফিল্টার মুছুন',level:'শিক্ষার স্তর',language:'শিক্ষার ভাষা'},
 hi:{title:'अपनी अगली सीखने की यात्रा खोजें।',search:'पाठ्यक्रम खोजें',allLevels:'सभी शैक्षणिक स्तर',allLanguages:'सभी भाषाएँ',empty:'आपकी खोज से कोई पाठ्यक्रम मेल नहीं खाता।',count:'मेल खाते पाठ्यक्रम',clear:'फ़िल्टर हटाएँ',level:'शैक्षणिक स्तर',language:'शिक्षण भाषा'}
};
export type DiscoveryEntry={id:string;title:string;description:string;level:string;language:string;body:ReactNode};
export default function CourseDiscovery({locale,entries}:{locale:keyof typeof copy;entries:DiscoveryEntry[]}){
 const t=copy[locale], [query,setQuery]=useState(''),[level,setLevel]=useState(''),[language,setLanguage]=useState('');
 const levels=[...new Set(entries.map(c=>c.level))].sort(),languages=[...new Set(entries.map(c=>c.language))].sort();
 const term=query.trim().toLocaleLowerCase();
 const visible=entries.filter(c=>(!level||c.level===level)&&(!language||c.language===language)&&(!term||(c.title+' '+c.description).toLocaleLowerCase().includes(term)));
 return <div className="course-discovery"><header className="discovery-banner"><p className="eyebrow">SΣB ACADEMY</p><h3>{t.title}</h3></header><div className="discovery-filters"><label>{t.search}<input type="search" maxLength={200} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search}/></label><label>{t.level}<select value={level} onChange={e=>setLevel(e.target.value)}><option value="">{t.allLevels}</option>{levels.map(v=><option key={v} value={v}>{v}</option>)}</select></label><label>{t.language}<select value={language} onChange={e=>setLanguage(e.target.value)}><option value="">{t.allLanguages}</option>{languages.map(v=><option key={v} value={v}>{v.toUpperCase()}</option>)}</select></label><button type="button" onClick={()=>{setQuery('');setLevel('');setLanguage('');}}>{t.clear}</button></div><p role="status" className="note">{t.count}: {visible.length}/{entries.length}</p>{visible.length?<div className="discovery-cards">{visible.map(c=><div key={c.id}>{c.body}</div>)}</div>:<p>{t.empty}</p>}</div>;
}
