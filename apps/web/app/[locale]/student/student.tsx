'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,Bell,BookOpen,Bookmark,ChartColumn,CheckCircle2,CircleUserRound,ClipboardList,Download,Flame,GraduationCap,Headphones,Home as House,LayoutGrid,LogOut,Menu,RefreshCw,Search,Share2,Trophy,Wallet,X} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import type {Locale} from '@sb/i18n';
import {available,accuracy,canStart,formatTime,type Home,type Paper,type Rank,type Result,type Series,type Attempt,type Solution} from '../../../lib/v1/student';
import {begin,bookmark,checkIn,help,ranks,reloadHome,solutions,submitProof,trackClick} from './actions';
import {logout} from '../login/actions';
import Exam from './exam';
import SeriesCover from './series-cover';
import './student.css';
import {PlayCircle,Video,Files} from 'lucide-react';
import {groupLessons,type VideoHome} from '../../../lib/video-library';

const menus=['home','tests','payments','profile','results','ranks','saved','news','help'] as const;
type Tab=typeof menus[number];
type View=Tab|'series'|'pay'|'review';
const icons=[House,ClipboardList,Wallet,CircleUserRound,ChartColumn,Trophy,Bookmark,Bell,Headphones];
const studyLabels = {
 en: ['Study resources', 'Courses', 'Live classes', 'Materials', 'Assignments', 'Clear filters'],
 bn: ['পড়াশোনা', 'কোর্স', 'লাইভ ক্লাস', 'পাঠ্যসামগ্রী', 'অ্যাসাইনমেন্ট', 'ফিল্টার মুছুন'],
 hi: ['पढ़ाई', 'कोर्स', 'लाइव क्लास', 'अध्ययन सामग्री', 'असाइनमेंट', 'फ़िल्टर हटाएँ']
};
const labels={
 en:['Home','My tests','Payments','Profile','Results','Leaderboard','Saved questions','Notices','Help & support','Welcome','Free tests','Paid series','Search tests','Open series','Sign in','Start test','Continue','All','No matching series.','Your practice','Academy','Download app'],
 bn:['হোম','আমার পরীক্ষা','পেমেন্ট','প্রোফাইল','ফলাফল','লিডারবোর্ড','সংরক্ষিত প্রশ্ন','নোটিশ','সাহায্য','স্বাগতম','ফ্রি পরীক্ষা','পেইড সিরিজ','পরীক্ষা খুঁজুন','সিরিজ দেখুন','লগ ইন','শুরু করুন','চালিয়ে যান','সব','কোনো সিরিজ পাওয়া যায়নি।','অনুশীলন','অ্যাকাডেমি','অ্যাপ ডাউনলোড'],
 hi:['होम','मेरे टेस्ट','भुगतान','प्रोफ़ाइल','परिणाम','लीडरबोर्ड','सहेजे प्रश्न','सूचना','सहायता','स्वागत है','मुफ़्त टेस्ट','सशुल्क सीरीज़','टेस्ट खोजें','सीरीज़ खोलें','लॉग इन','शुरू करें','जारी रखें','सभी','कोई सीरीज़ नहीं मिली।','अभ्यास','अकादमी','ऐप डाउनलोड']
};
const skins=['Aurora Dark','Pearl Light','AMOLED Black','Emerald Focus'];
type Profile={name:string;email:string;id:string;streak:number;resume:string[]};
async function compress(file:File){
 if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('image');
 const img=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas');
  const k=Math.min(1,1500/Math.max(img.width,img.height));
  canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k);
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.83));
  if(!blob||blob.size>850000)throw Error('image');
  return blob;
 }finally{img.close();}
}
export default function Student({home,profile,locale,apk,online,videos,sections,contacts}:{
 contacts:{phone:string;email:string};
 sections:Record<string,boolean>;
 videos:VideoHome;
 home:Home;profile:Profile|null;locale:Locale;apk:string|null;online:boolean;
}){
 const [data,setData]=useState(home),[user,setUser]=useState(profile),[download,setDownload]=useState(apk);
 const [view,setView]=useState<View>('home'),[drawer,setDrawer]=useState(false);
 const [busy,setBusy]=useState(false),[message,tell]=useState(''),[theme,setTheme]=useState(0);
 const [visibility,setVisibility]=useState(sections);
 const [support,setSupport]=useState(contacts);
 const enabled=(id:string)=>visibility[id]!==false;
 const [preferredPaid,setPaid]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('');
 const modes=[false,true].filter(p=>enabled(p?'paid_series':'free_tests'));
 const paid=modes.includes(preferredPaid)?preferredPaid:modes[0];
 const menuEnabled=(v:Tab)=>v==='news'?enabled('announcements_banner'):v==='ranks'?enabled('leaderboard'):v==='help'?enabled('support_faq'):true;
 const [sid,setSid]=useState(''),[paper,setPaper]=useState<Paper|null>(null);
 const [live,setLive]=useState<{attempt:Attempt;deadline:number}|null>(null);
 const [scores,setScores]=useState<Rank[]>([]),[review,setReview]=useState<Solution[]>([]);
 const [result,setResult]=useState<Result|null>(null);
 const t=labels[locale],path='/'+locale,login=path+'/login?next=student';
 const [watching,watch]=useState('');
 const [library,setLibrary]=useState(videos);
 const [group,setGroup]=useState('');
 const groups=groupLessons(library.videos);
 const selectedGroup=groups.has(group)?group:groups.keys().next().value??'';
 const lessons=groups.get(selectedGroup)??[];
 const lesson=lessons.find(p=>p.id===watching);
 const videoText={
  bn:['ভিডিও ক্লাস','বন্ধ করুন','YouTube-এ দেখুন'],
  hi:['वीडियो कक्षाएँ','बंद करें','YouTube पर देखें'],
  en:['Video lessons','Close','Watch on YouTube']
 }[locale];
 const row=data.series.find(s=>s.id===sid);
 const eligible=data.tests.filter(x=>x.leaderboard_released);
 const running=useRef(false);
 const first=data.tests.find(x=>user?.resume.includes(x.id));
 const filter=data.series.filter(s=>(s.access_type==='paid')===paid&&(!category||s.tags.includes(category)||s.category_name===category)
   &&(s.title+' '+s.category_name+' '+s.tags.join(' ')).toLowerCase().includes(query.trim().toLowerCase()));
 const pending=(s:Series)=>data.payments.some(p=>p.series_id===s.id&&p.status==='pending');
 const completed=(s:Series)=>data.results.filter(r=>data.tests.some(x=>x.id===r.test_id&&x.series_id===s.id)).length;
 useEffect(()=>{try{const v=Number(localStorage.getItem('sb-student-theme'));if(skins[v])setTheme(v);}catch{}},[]);
 useEffect(()=>{
  if(!user)return;
  let active=true;
  async function ping(){
   if(document.hidden)return;
   try{if(await checkIn()===false&&active) location.replace(path+'/account');}catch{}
  }
  void ping();
  const id=setInterval(ping,90000);document.addEventListener('visibilitychange',ping);
  return ()=>{active=false;clearInterval(id);document.removeEventListener('visibilitychange',ping);};
 },[user?.id,path]);
 useEffect(()=>{if(!message)return;const timer=setTimeout(()=>tell(''),5500);return ()=>clearTimeout(timer);},[message]);
 async function run(fn:()=>Promise<void>){
  if(running.current)return;
  running.current=true;setBusy(true);tell('');
  try{await fn();}catch{tell('Could not connect. Check sign-in and retry.');}
  finally{setBusy(false);running.current=false;}
 }
 function go(v:View){
  const event=({series:'open_series',pay:'open_payment',news:'open_announcements'} as Record<string,string>)[v];
  if(user&&event)void trackClick(event).catch(()=>{});
  setView(v);setDrawer(false);window.scrollTo(0,0);
 }
 function open(s:Series){setSid(s.id);go('series');}
 async function refresh(){
  if(!user){location.reload();return;}
  const next=await reloadHome();
  if(!next||next.profile.id!==user.id){location.reload();return;}
   setUser(next.profile);setData(next.home);setDownload(next.apk);
   setLibrary(next.videos);
   setVisibility(next.sections);
   setSupport(next.contacts);
   if(!next.videos.videos.some(v=>v.id===watching))watch('');
 }
 function board(x:Paper){
  if(!user)return location.assign(login);
  void run(async()=>{const rows=await ranks(x.id);setPaper(x);setScores(rows);go('ranks');});
 }
 function tab(v:Tab){
  if(!user&&!['home','profile','news'].includes(v))return location.assign(login);
  if(v==='ranks'&&eligible.length)return board(eligible[0]);
  if(v==='saved'){
    void run(async()=>{
     const all:Solution[]=[];
     for(const r of data.results){
       if(!data.bookmarks.length)break;
       if(data.tests.some(x=>x.id===r.test_id&&x.solutions_released))all.push(...(await solutions(r.id)).filter(q=>data.bookmarks.includes(q.id)));
     }
     setReview(all);go(v);
    });return;
  }
  go(v);
  if(user&&['payments','news','tests','results','help'].includes(v))void run(refresh);
 }
 function start(x:Paper){
  if(!user)return location.assign(login);
  void run(async()=>{
   const at=Date.now(),attempt=await begin(x.id);
   if(!attempt?.questions.length){tell('Test unavailable. Check schedule and access.');return;}
   void trackClick('start_exam').catch(()=>{});
   setPaper(x);setLive({attempt,deadline:at+attempt.seconds_left*1000});window.scrollTo(0,0);
  });
 }
 function toggle(id:string){
  void run(async()=>{
    const remove=data.bookmarks.includes(id);
    if(!await bookmark(id,remove))return tell('Could not save bookmark.');
    setData(d=>({...d,bookmarks:remove?d.bookmarks.filter(q=>q!==id):[...d.bookmarks,id]}));
  });
 }
 function showResult(r:Result){
  setResult(r);setPaper(data.tests.find(x=>x.id===r.test_id)??null);setReview([]);go('review');
  void run(async()=>setReview(await solutions(r.id)));
 }
 async function pay(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const form=new FormData(e.currentTarget);
  void run(async()=>{
   try{form.set('proof',await compress(form.get('proof') as File),'proof.jpg');}
   catch{return tell('Select a JPG, PNG or WebP screenshot under 5 MB.');}
   const status=await submitProof(form);
   if(status!=='saved')return tell(status==='duplicate'?'Check payment history. A submission already exists.':status==='changed'?'Payment settings changed. Refresh before paying.':'Could not submit. Check your UTR and screenshot.');
   go('payments');await refresh();tell('Proof submitted for verification.');
  });
 }
 useEffect(()=>{
   const id=new URLSearchParams(location.search).get('series');
   if(id && home.series.some(s=>s.id===id)){setSid(id);setView('series');}
 },[home.series]);
 const mainNav=menus.map((v,i)=>{
  if(!menuEnabled(v))return null;
  const Icon=icons[i];
  return <button key={v} aria-current={view===v?'page':undefined} onClick={()=>tab(v)}><Icon size={19}/>{t[i]}{v==='payments'&&data.payments.some(p=>p.status==='pending')&&<i/>}</button>;
 });
 const profileLink=user?path+'/account':login;
 const study=studyLabels[locale];
 const title=(id:string)=>data.series.find(s=>s.id===id)?.title??'Archived series';
 function videoTerms(id:string){
  const offer=library.catalog.find(o=>o.id===id);
  if(!offer)return null;
  const access=library.access.find(a=>a.package_id===id);
  const text={en:['videos','Lifetime','days','Until','Expired'],bn:['ভিডিও','আজীবন','দিন','মেয়াদ','মেয়াদ শেষ'],hi:['वीडियो','आजीवन','दिन','अंतिम तिथि','समाप्त']}[locale];
  const expiry=access?.expires_at;
  const duration=expiry?(Date.parse(expiry)<=Date.now()?text[4]:text[3])+' '+new Date(expiry).toLocaleDateString(locale,{timeZone:'Asia/Kolkata'}):
   access||!offer.days?text[1]:offer.days+' '+text[2];
  return <strong>{offer.count} {text[0]} · {duration}</strong>;
 }
 function seriesCard(s:Series){
  const access=available(data,s),tests=data.tests.filter(x=>x.series_id===s.id);
  const labels={
   en:['Free','Unlocked','Verification pending','Free preview','View status','Buy','Submitted','tests'],
   bn:['ফ্রি','আনলক করা','যাচাই চলছে','ফ্রি ডেমো','স্ট্যাটাস দেখুন','কিনুন','জমা হয়েছে','পরীক্ষা'],
   hi:['मुफ़्त','अनलॉक','जाँच जारी है','मुफ़्त डेमो','स्थिति देखें','खरीदें','जमा हुए','टेस्ट']
  }[locale];
  const waiting=!access&&pending(s);
  const amount='₹'+s.price_inr.toLocaleString('en-IN');
  const done=completed(s);
  return <article className="sb-card sb-series" key={s.id}>
    <SeriesCover series={s} caption={s.access_type==='free'?labels[0]:access?labels[1]:waiting?labels[2]:amount}/>
    {s.description&&<p>{s.description}</p>}
    {tests.length>0&&<div className="sb-line">
      <strong><ClipboardList size={17}/> {tests.length} {labels[7]}</strong>
      {!access&&tests.some(x=>x.is_free_demo)&&<span className="sb-tag">{labels[3]}</span>}
    </div>}
    {videoTerms(s.id)}
    {user&&access&&tests.length>0&&<div><progress aria-label={labels[6]} value={done} max={tests.length}/><small>{done} / {tests.length} {labels[6]}</small></div>}
    <div className="sb-series-actions">
     <button className={access?'sb-main':''} onClick={()=>open(s)}>{t[13]} <ArrowRight size={17}/></button>
     {!access&&<button className="sb-main" onClick={()=>{
       if(!user)return location.assign(login);
       if(waiting)return tab('payments');
       setSid(s.id);go('pay');
     }}>{waiting?labels[4]:labels[5]+' '+amount}</button>}
    </div>
  </article>;
 }
 const notes=review.filter(q=>view!=='saved'||data.bookmarks.includes(q.id)).map((q,i)=><article className="sb-card" key={q.id}>
   <div className="sb-line"><b>{i+1}. {q.topic}</b><button aria-pressed={data.bookmarks.includes(q.id)} onClick={()=>toggle(q.id)} aria-label="Bookmark"><Bookmark size={16}/></button></div>
   <h3>{q.prompt}</h3><p>Your answer · {q.chosen===null?'Skipped':q.options[q.chosen]}</p>
   <strong>Correct · {q.options[q.correct]}</strong><p>{q.explanation}</p>
 </article>);
 if(live&&paper)return <main className="sb-app exam-mode" id="main" data-skin={theme}>
   <Exam paper={paper} {...live} saved={data.bookmarks} toggle={toggle}
    leave={()=>{setLive(null);go('tests');void run(refresh);}}
    complete={r=>{setLive(null);setData(d=>({...d,results:[r,...d.results.filter(x=>x.test_id!==r.test_id)]}));showResult(r);setUser(u=>u?{...u,resume:u.resume.filter(id=>id!==r.test_id)}:null);}}/>
    {message&&<div className="sb-toast" role="status">{message}</div>}
 </main>;
 return <main className="sb-app" id="main" data-skin={theme}>
  {drawer&&<button aria-label="Close menu" className="sb-shade" onClick={()=>setDrawer(false)}/>}
  <aside className={'sb-side '+(drawer?'open':'')}>
   <a className="sb-logo" href={path}><img src="/brand/sb-aurora.svg" alt="" width={40} height={40}/> SΣB Academy</a>
   <button className="sb-dismiss" onClick={()=>setDrawer(false)} aria-label="Close menu"><X/></button>
   <small>STUDENT</small>{mainNav}
   <a href={profileLink}><LayoutGrid size={18}/>{user?'Account & courses':t[14]}</a>
   {download&&<a href={download}><Download size={18}/>{t[21]}</a>}
   <a href={path}><GraduationCap size={18}/>{t[20]}</a>
  </aside>
  <section className="sb-body">
   <header className="sb-top">
    {['series','review','pay','saved','news','help','ranks'].includes(view)?
     <button onClick={()=>go(view==='pay'?'series':'home')} aria-label="Back"><ArrowLeft/></button>:
     <button onClick={()=>setDrawer(true)} className="sb-menu" aria-label="Open menu"><Menu/></button>}
    <h1>{view==='home'?'SΣB Academy':view==='series'?row?.title:view==='pay'?'UPI':view==='review'?t[4]:t[menus.indexOf(view as Tab)]}</h1>
    <button onClick={()=>void run(refresh)} aria-label="Refresh" disabled={busy}><RefreshCw size={17}/></button>
    {menuEnabled('news')&&<button onClick={()=>tab('news')} aria-label="Notices"><Bell size={19}/></button>}
    <button className="sb-avatar" aria-label="Profile" onClick={()=>go('profile')}>{user?.name.slice(0,2).toUpperCase()||'Σ'}</button>
   </header>
   {busy&&<progress aria-label="Loading"/>}
   {!online&&<p role="alert">Catalog connection unavailable. Please refresh.</p>}
   {view==='home'&&<>
    <div className="sb-hero sb-study">
     <div><small>{user?t[19]:'SΣB ACADEMY · STUDENT'}</small>
     <h2>{user?t[9]+', '+user.name.split(' ')[0]:t[19]}</h2>
     <span>{user?<>{enabled('daily_streak')&&<><Flame size={17}/>{user.streak} day streak · </>}{data.results.length} tests submitted</>:t[10]+' · '+t[11]}</span></div>
     {user?<button onClick={()=>first?start(first):tab('tests')}>{first?t[16]:t[1]} <ArrowRight size={16}/></button>:<a href={login}>{t[14]} →</a>}
    </div>
    {first&&<button className="sb-resume" onClick={()=>start(first)}>● {t[16]} · {first.title}<ArrowRight size={16}/></button>}
    <div className="sb-shortcuts">
     <button onClick={()=>tab('tests')}><ClipboardList/>{t[1]}</button>
     {menuEnabled('ranks')&&<button onClick={()=>tab('ranks')}><Trophy/>{t[5]}</button>}
     {menuEnabled('news')&&<button onClick={()=>tab('news')}><Bell/>{t[7]}</button>}
     {lessons.length?<button aria-expanded={!!lesson} onClick={()=>watch(lesson?'':lessons[0].id)}><PlayCircle/>YouTube</button>
      :menuEnabled('help')&&<button onClick={()=>tab('help')}><Headphones/>{t[8]}</button>}
    </div>
    {lessons.length>0&&<section className="sb-lessons">
     <div className="sb-line"><strong>{videoText[0]}</strong>
      {lesson&&<button onClick={()=>watch('')}><X size={16}/>{videoText[1]}</button>}
     </div>
     <select aria-label={videoText[0]} value={selectedGroup} onChange={e=>{setGroup(e.target.value);watch('')}}>
      {Array.from(groups.keys(),name=><option key={name}>{name}</option>)}
     </select>
     <div className="sb-line">{lessons.map(p=><button key={p.id} aria-pressed={p===lesson}
       onClick={()=>watch(p.id)}><PlayCircle size={18}/>{p.title}</button>)}</div>
     {lesson&&<>
      <iframe key={lesson.id} title={lesson.title} allowFullScreen
       referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture"
       src={'https://www.youtube-nocookie.com/embed/'+lesson.id}/>
      <a href={'https://www.youtube.com/watch?v='+lesson.id} target="_blank" rel="noopener noreferrer">{videoText[2]} ↗</a>
     </>}
    </section>}
    {user&&<nav className="sb-resources" aria-label={study[0]}>
     <a href={profileLink+'#student-catalog'}><BookOpen size={18}/>{study[1]}</a>
     <a href={profileLink+'#student-classes'}><Video size={18}/>{study[2]}</a>
     <a href={profileLink+'#student-materials'}><Files size={18}/>{study[3]}</a>
     <a href={profileLink+'#student-assignments'}><GraduationCap size={18}/>{study[4]}</a>
    </nav>}
    {modes.length>0&&<><div className="sb-line"><h2>{{bn:'টেস্ট সিরিজ ও প্যাকেজ',hi:'टेस्ट सीरीज़ और पैकेज',en:'Test series & packages'}[locale]}</h2><span className="sb-tag">{filter.length}</span></div>
    <label className="sb-find"><Search size={20}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t[12]} aria-label={t[12]}/></label>
    <div className="sb-chips">{['',...data.categories].map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c||t[17]}</button>)}</div>
    <div className="sb-tabs">{modes.map(v=><button key={String(v)} aria-pressed={v===paid} onClick={()=>setPaid(v)}>{t[v?11:10]}</button>)}</div>
    {(category||query)&&<button onClick={()=>{setQuery('');setCategory('')}}><X size={16}/>{study[5]}</button>}
    <div className="sb-cards">{filter.length?filter.map(seriesCard):<p>{t[18]}</p>}</div></>}
   </>}
   {view==='tests'&&<><div className="sb-hero"><div><small>{t[1]}</small><h2>{data.results.length} submitted</h2></div><button onClick={()=>tab('results')}>{t[4]} →</button></div>
     <div className="sb-cards">{data.series.filter(s=>available(data,s)).map(seriesCard)}</div></>}
   {view==='series'&&row&&<>
    <div className="sb-hero"><div><small>{row.category_name}</small><h2>{row.title}</h2><span>{row.description}</span></div></div>
    {videoTerms(row.id)}
    {library.videos.filter(v=>v.packages.includes(row.id)).map(v=>
     <button key={v.id} onClick={()=>{
       const p=v.placements[0];setGroup([p.grade,p.category,p.chapter].join(' › '));
       watch(v.id);go('home');
       requestAnimationFrame(()=>document.querySelector('.sb-lessons')?.scrollIntoView());
     }}><PlayCircle size={18}/>{v.title}</button>)}
    {data.tests.filter(x=>x.series_id===row.id).map(x=>{
     const r=data.results.find(item=>item.test_id===x.id);
     return <div className="sb-card sb-line" key={x.id}>
       <div><h3>{x.title}</h3><small>{x.duration_minutes} min · +{x.positive_marks} / −{x.negative_marks} {x.is_free_demo?'· Free':''}</small></div>
       {r&&<button onClick={()=>showResult(r)}>{t[4]}</button>}
       {canStart(data,row,x)?<button disabled={busy} className="sb-main" onClick={()=>start(x)}>{!user?t[14]:user.resume.includes(x.id)?t[16]:r?'Retake':t[15]}</button>:<small>Locked</small>}
     </div>;
    })}
    {!available(data,row)&&<button className="sb-main" onClick={()=>!user?location.assign(login):pending(row)?tab('payments'):go('pay')}>{pending(row)?'Verification pending':'Unlock · ₹'+row.price_inr}</button>}
   </>}
   {view==='pay'&&row&&(data.settings?.upi_id&&row.price_inr>0?
    <div className="sb-split">
     <div className="sb-card sb-qr"><h2>{row.title} · ₹{row.price_inr}</h2>
      <QRCodeSVG size={208} marginSize={4} value={'upi://pay?'+new URLSearchParams({pa:data.settings.upi_id,pn:data.settings.payee_name,am:String(row.price_inr),cu:'INR'}).toString().replaceAll('+','%20')}/>
      <h3>{data.settings.payee_name}</h3><button onClick={()=>void run(async()=>{await navigator.clipboard.writeText(data.settings!.upi_id);tell('Copied');})}>{data.settings.upi_id} · Copy</button>
      <p>{data.settings.instructions}</p><small>{data.settings.verification_window}</small></div>
     <form className="sb-card" onSubmit={pay}><h2>Payment proof</h2>
      <input type="hidden" name="id" value={row.id}/><input type="hidden" name="price" value={row.price_inr}/><input type="hidden" name="upi" value={data.settings.upi_id}/>
      <label>UTR · 12 digits<input required inputMode="numeric" name="utr" pattern="[0-9]{12}" maxLength={12}/></label>
      <label>Screenshot · JPG, PNG, WebP, up to 5 MB<input type="file" required name="proof" accept="image/png,image/jpeg,image/webp"/></label>
      <button className="sb-main" disabled={busy}>Submit for verification</button>
     </form>
    </div>:<div className="sb-card"><h2>Payments unavailable</h2>{menuEnabled('help')&&<button onClick={()=>tab('help')}>{t[8]}</button>}</div>)}
   {view==='payments'&&(data.payments.length?data.payments.map(p=><article className="sb-card" key={p.id}>
    <div className="sb-line"><h3>{title(p.series_id)} · ₹{p.amount_inr}</h3><span className="sb-tag">{p.status}</span></div>
    <small>{p.created_at?.slice(0,10)} · UTR {p.utr_number}</small><p>{p.admin_note}</p>
   </article>):<p>No payments yet.</p>)}
   {view==='results'&&(data.results.length?data.results.map(r=><button key={r.id} className="sb-line" onClick={()=>showResult(r)}>
    <strong>{data.tests.find(x=>x.id===r.test_id)?.title||'Archived test'}</strong>
    <span>{r.score} marks · {accuracy(r)}% →</span></button>):<p>No submitted tests yet.</p>)}
   {view==='review'&&result&&<>
     <div className="sb-hero"><div><small>{paper?.title}</small><h2>{result.score} marks · {accuracy(result)}%</h2><span>{formatTime(result.duration_seconds)} · {result.correct_count} correct · {result.wrong_count} wrong · {result.skipped_count} skipped</span></div>
     {menuEnabled('ranks')&&paper?.leaderboard_released&&<button onClick={()=>board(paper)}>{t[5]} →</button>}</div>
     <h2>Review</h2>{!busy&&!notes.length&&<p>Solutions appear after the academy releases them.</p>}{notes}
   </>}
   {view==='saved'&&(notes.length?notes:<p>Bookmarked questions appear here after solutions are released.</p>)}
   {view==='ranks'&&<>
    <div className="sb-chips">{eligible.map(x=><button key={x.id} aria-pressed={paper?.id===x.id} onClick={()=>board(x)}>{x.title}</button>)}</div>
    {!scores.length&&<p>No published rankings yet.</p>}
    {scores.length>0&&<div className="sb-hero">{scores.slice(0,3).map(r=><div key={r.rank}><Trophy size={24}/> #{r.rank}<h3>{r.display_name}</h3>{r.score} marks</div>)}</div>}
    {scores.map(r=><div key={r.rank} className="sb-card sb-line"><strong>#{r.rank} · {r.display_name} {r.mine?'(You)':''}</strong><span>{r.score} · {formatTime(r.duration_seconds)}</span></div>)}
   </>}
   {view==='news'&&(data.notices.length?data.notices.map(n=><article key={n.id} className="sb-card"><small>{n.created_at.slice(0,10)}</small><h2>{n.title}</h2><p>{n.body}</p></article>):<p>No notices yet.</p>)}
   {view==='help'&&<>
    {support.phone&&<a href={'https://wa.me/'+support.phone} target="_blank" rel="noreferrer">WhatsApp · +{support.phone}</a>}
    {support.email&&<a href={'mailto:'+support.email}>{support.email}</a>}
    <form className="sb-card" onSubmit={e=>{
     e.preventDefault();const form=e.currentTarget,fields=new FormData(form);
     void run(async()=>{if(!await help(String(fields.get('category')),String(fields.get('message'))))return tell('Message not sent. Please retry.');
       form.reset();tell('Ticket submitted');await refresh();});
    }}><h2>{t[8]}</h2><label>Category<select name="category">{['Exam','Payment','Account','Other'].map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Message<textarea name="message" required maxLength={2000} rows={4}/></label>
    <button disabled={busy} className="sb-main">Send to support</button></form>
    {data.tickets.map((v,i)=><article className="sb-card" key={i}><small>{v.category} · {v.created_at.slice(0,10)}</small><p>{v.message}</p><b>{v.admin_reply||'Awaiting reply'}</b></article>)}
    <details className="sb-card"><summary>How do I resume an exam?</summary>Use the same browser and account before the deadline. The timer continues when you leave.</details>
   </>}
   {view==='profile'&&<>
    <div className="sb-hero"><div><h2>{user?.name||t[9]}</h2><span>{user?.email}</span></div>
      <a href={profileLink}>{user?'Account':t[14]} →</a></div>
    <div className="sb-card"><h3>Theme</h3><div className="sb-chips">{skins.map((s,i)=><button key={s} aria-pressed={theme===i} onClick={()=>{setTheme(i);try{localStorage.setItem('sb-student-theme',String(i));}catch{}}}>{s}</button>)}</div>
      <div className="sb-chips">{['en','bn','hi'].map((l,i)=><a key={l} aria-current={l===locale?'page':undefined} href={'/'+l+'/student'}>{['English','বাংলা','हिन्दी'][i]}</a>)}</div></div>
    {mainNav.slice(4)}
    {download&&<div className="sb-line"><a href={download}><Download size={18}/>{t[21]}</a>
      <button onClick={()=>void run(async()=>{if(navigator.share)await navigator.share({title:'SB Academy',url:download});else{await navigator.clipboard.writeText(download);tell('Link copied');}})}><Share2 size={18}/> Share</button></div>}
    {user&&<form action={logout.bind(null,locale)}><button><LogOut size={16}/> Sign out</button></form>}
   </>}
   {view==='home'&&<div className="sb-line sb-links">{download&&<a href={download}><Download size={16}/> {t[21]}</a>}<a href={path+'/admin-v1/login'} style={{opacity:0.72,fontSize:'0.82rem'}}>Admin</a></div>}
  </section>
  <nav className="sb-bottom">{mainNav.slice(0,4)}</nav>
  {message&&<div className="sb-toast" role="status">{message}</div>}
 </main>;
}
