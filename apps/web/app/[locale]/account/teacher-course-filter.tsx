'use client';
import {useState,type ReactNode} from 'react';
type Entry={id:string;title:string;status:string;body:ReactNode};
const copy={en:{search:'Search assigned courses',all:'All courses',draft:'Draft',published:'Published',archived:'Archived',empty:'No matching courses'},bn:{search:'নির্ধারিত কোর্স খুঁজুন',all:'সব কোর্স',draft:'খসড়া',published:'প্রকাশিত',archived:'সংরক্ষিত',empty:'মিল পাওয়া যায়নি'},hi:{search:'आवंटित पाठ्यक्रम खोजें',all:'सभी पाठ्यक्रम',draft:'प्रारूप',published:'प्रकाशित',archived:'संग्रहीत',empty:'कोई मेल नहीं मिला'}} as const;
export default function TeacherCourseFilter({locale,entries}:{locale:keyof typeof copy;entries:Entry[]}){
 const t=copy[locale],[query,setQuery]=useState(''),[status,setStatus]=useState('all');
 const matches=entries.filter(e=>(status==='all'||e.status===status)&&e.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><div className="teacher-course-filter"><label>{t.search}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>{t.all}<select value={status} onChange={e=>setStatus(e.target.value)}>{(['all','draft','published','archived'] as const).map(s=><option key={s} value={s}>{t[s]}</option>)}</select></label></div><p role="status" className="note">{matches.length}/{entries.length}</p>{!matches.length?<p>{t.empty}</p>:<div className="teacher-course-list">{matches.map(e=><article key={e.id}>{e.body}</article>)}</div>}</>;
}
