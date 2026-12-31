'use client';
import {useEffect,useState,useRef} from 'react';
import {manageVideos} from './actions';
import {youtubeId,validVideo,type VideoRow} from '../../../lib/video-library';
import {playlists} from '../../../lib/academy-channel';
import styles from './videos.module.css';

const empty={grade:'',category:'',chapter:''};
const statuses=['pending','published','hidden','removed'] as const;
const fields=['grade','category','chapter'] as const;
export default function VideoManager({series,students,pricing}:{
 series:{id:string;title:string;priceInr:number;isPublished:boolean}[];
 students:{id:string;name:string;email:string;unlockedSeriesIds:string[]}[];
 pricing:()=>void;
}){
 const [pkg,choose]=useState('');
 const [member,setMember]=useState('');
 const [until,setUntil]=useState('');
 const [library,setLibrary]=useState<Awaited<ReturnType<typeof manageVideos>>>();
 const [status,filter]=useState<VideoRow['status']>('pending');
 const [draft,edit]=useState<VideoRow>();
 const [link,setLink]=useState('');
 const [query,search]=useState('');
 const [message,notify]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function run(command:Parameters<typeof manageVideos>[0]){
   if(lock.current)return;
   lock.current=true;
   setBusy(true);
   try{
     const result=await manageVideos(command);
     setLibrary(result);
     notify(result.message);
     if(command.kind==='save'){
       edit(undefined);filter(command.row.status);search('');
       if(!command.row.package_ids.includes(pkg))choose('');
     }
     if(command.kind==='sync'||command.kind==='playlist'){filter('pending');choose('');search('');}
   }catch{notify('Could not complete this action. Check video settings, duplicate IDs and admin access.');}
   finally{lock.current=false;setBusy(false);}
 }
 useEffect(()=>{void run({kind:'auto'});},[]);
 useEffect(()=>{
   if(!library?.enabled||draft)return;
   const timer=setInterval(()=>void run({kind:'auto'}),900000);
   return ()=>clearInterval(timer);
 },[library?.enabled,draft]);
 const rows=library?.rows??[];
 const creating=draft?.video_id==='';
 const items=rows.filter(r=>(!pkg||r.package_ids.includes(pkg))&&r.status===status&&[r.title,r.video_id,...r.placements.flatMap(p=>Object.values(p))]
   .join(' ').toLowerCase().includes(query.toLowerCase()));
 return <div className={styles.library} aria-busy={busy}>
  <p role="status">{busy?'Working…':message}</p>
  {!library&&<button disabled={busy} onClick={()=>run({kind:'load'})}>Reload video library</button>}
  {library&&!draft&&<>
   <fieldset disabled={busy}>
    <legend>Video packages</legend>
    <div className={styles.row}>
     <select aria-label="Filter by package" value={pkg} onChange={e=>{choose(e.target.value);setMember('');filter('published');}}>
      <option value="">All videos</option>
      {series.map(s=><option key={s.id} value={s.id}>{s.title} · ₹{s.priceInr}{s.isPublished?'':' · Draft'}</option>)}
     </select>
     <button onClick={pricing}>Create package or edit pricing</button>
    </div>
    {pkg&&<>
     <p>Video validity for new purchases and grants. Existing purchases and test access stay unchanged.</p>
     <div className={styles.row}>
      {[0,30,90,365].map(days=><button key={days}
       aria-pressed={(library.terms.find(t=>t.series_id===pkg)?.days??0)===days}
       onClick={()=>run({kind:'terms',id:pkg,days})}>{days?days+' days':'Lifetime'}</button>)}
     </div>
     <div className={styles.row}>
      <select aria-label="Package members" value={member} onChange={e=>setMember(e.target.value)}>
       <option value="">Choose an active member</option>
       {students.filter(s=>s.unlockedSeriesIds.includes(pkg)).map(s=><option value={s.id} key={s.id}>{s.name} · {s.email}</option>)}
      </select>
      <label>Extend video access until<input type="datetime-local" value={until} onChange={e=>setUntil(e.target.value)}/></label>
      <button disabled={!member||!(Date.parse(until)>Date.now())} onClick={()=>run({kind:'extend',id:pkg,student:member,until:new Date(until).toISOString()})}>Extend</button>
     </div>
    </>}
   </fieldset>
   <fieldset disabled={busy}>
    <legend>YouTube imports</legend>
    <div className={styles.row}>
     <button onClick={()=>run({kind:'sync'})}>Check recent uploads</button>
     <label><input type="checkbox" checked={library.enabled} onChange={e=>run({kind:'toggle',enabled:e.target.checked})}/> Auto-sync every 15 min while this list is open</label>
    </div>
    <p>Imports stay pending. Public feeds show recent videos only. Add older lessons by link.</p>
    <div className={styles.row}>
     <input aria-label="Playlist URL" list="academy-lists" placeholder="Paste playlist link or select a playlist" value={link} onChange={e=>setLink(e.target.value)}/>
     <datalist id="academy-lists">{playlists.map(p=><option key={p.id} value={p.id}>{p.en}</option>)}</datalist>
     <button disabled={!youtubeId(link,true)} onClick={()=>run({kind:'playlist',id:link})}>Import playlist</button>
     <button onClick={()=>{setLink('');edit({video_id:'',title:'',placements:[empty],status:'pending',publish_at:new Date().toISOString(),position:0,package_ids:pkg?[pkg]:[]});}}>+ Add video</button>
    </div>
   </fieldset>
   <div className={styles.row}>{statuses.map(s=><button key={s} aria-pressed={s===status} onClick={()=>filter(s)}>{s} ({rows.filter(v=>v.status===s&&(!pkg||v.package_ids.includes(pkg))).length})</button>)}
    <input type="search" aria-label="Search videos" placeholder="Search title, class or chapter" value={query} onChange={e=>search(e.target.value)}/>
   </div>
   {!items.length&&<p>No matching videos.</p>}
   {items.map(v=><article className={styles.row} key={v.video_id}>
    <div style={{flex:'1 1 240px'}}><strong>{v.title}</strong>
     <p>{v.placements.map(p=>[p.grade,p.category,p.chapter].join(' › ')).join(' · ')||'Unassigned'}</p>
     <small>{v.package_ids.length?v.package_ids.map(id=>series.find(s=>s.id===id)?.title??'Unavailable package').join(', '):'Free'} · Order {v.position} {v.status==='published'?' · '+new Date(v.publish_at).toLocaleString():''}</small>
    </div>
    <a href={'https://www.youtube.com/watch?v='+v.video_id} target="_blank" rel="noreferrer">Preview ↗</a>
    <button disabled={busy} onClick={()=>{notify('');edit({...v,placements:v.placements.length?v.placements:[empty]});}}>Review & edit</button>
    <button disabled={busy} onClick={()=>run({kind:'save',create:false,row:{...v,status:v.status==='removed'?'pending':v.status==='published'?'hidden':'removed'}})}>
      {v.status==='removed'?'Restore':v.status==='published'?'Hide':'Remove'}
    </button>
   </article>)}
  </>}
  {draft&&<fieldset disabled={busy}>
   <legend>{creating?'Add video':'Review video'}</legend>
   {creating?<label>YouTube URL or ID<input value={link} onChange={e=>setLink(e.target.value)}/></label>:
     <a target="_blank" rel="noreferrer" href={'https://www.youtube.com/watch?v='+draft.video_id}>Preview on YouTube ↗</a>}
   <label>Title<input maxLength={200} value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/></label>
   {draft.placements.map((p,i)=><div className={styles.row} key={i}>
    {fields.map(f=><label key={f}>{f==='grade'?'Class':f}
     <input list={'values-'+f} value={p[f]} maxLength={80} onChange={e=>edit({...draft,placements:draft.placements.map((v,j)=>i===j?{...v,[f]:e.target.value}:v)})}/>
    </label>)}
    {draft.placements.length>1&&<button onClick={()=>edit({...draft,placements:draft.placements.filter((_,j)=>i!==j)})}>Remove placement</button>}
   </div>)}
   {fields.map(f=><datalist id={'values-'+f} key={f}>{Array.from(new Set(rows.flatMap(r=>r.placements.map(p=>p[f])))).map(v=><option value={v} key={v}/>)}</datalist>)}
   <button disabled={draft.placements.length>=30} onClick={()=>edit({...draft,placements:[...draft.placements,empty]})}>+ Another class or chapter</button>
   <div className={styles.row}>
    <label>Order<input type="number" min={0} value={draft.position} onChange={e=>edit({...draft,position:Number(e.target.value)})}/></label>
    <label>Publish from (local time)<input type="datetime-local" value={draft.publish_at?new Date(Date.parse(draft.publish_at)-new Date(draft.publish_at).getTimezoneOffset()*60000).toISOString().slice(0,16):''} onChange={e=>edit({...draft,publish_at:e.target.value?new Date(e.target.value).toISOString():''})}/></label>
   </div>
   <strong>{draft.package_ids.length?'Unlock with any selected package':'Free for all students'}</strong>
   <div className={styles.row}>
    {Array.from(new Set([...series.map(s=>s.id),...draft.package_ids])).map(id=>
     <label key={id}><input type="checkbox" checked={draft.package_ids.includes(id)}
       onChange={e=>edit({...draft,package_ids:e.target.checked?[...draft.package_ids,id]:draft.package_ids.filter(k=>k!==id)})}/>
       {series.find(s=>s.id===id)?.title??'Unavailable package · deselect to replace'}</label>)}
   </div>
   <p>Access limits apply inside the academy. Public YouTube links are still public.</p>
   <div className={styles.row}>
    {(['published','hidden','pending'] as const).map(s=>{
     const row={...draft,status:s,video_id:creating?youtubeId(link):draft.video_id};
     return <button key={s} disabled={!validVideo(row)} onClick={()=>run({kind:'save',row,create:creating})}>
      {s==='published'?(Date.parse(row.publish_at)>Date.now()?'Schedule':'Publish'):s==='hidden'?'Save hidden':'Save pending'}
     </button>;
    })}
    <button onClick={()=>{edit(undefined);setLink('');}}>Cancel</button>
   </div>
  </fieldset>}
 </div>
}
