'use client';

import {useEffect,useMemo,useState} from 'react';
import {checkIns,studentReport,type loadAdmin} from './actions';
import {activeWithin,performanceOf,presence,type Student,type Progress} from '../../../lib/v1/student-reports';
import type {Sheet} from '../../../lib/v1/student-workbook';
import styles from './students.module.css';

type Snapshot=NonNullable<Awaited<ReturnType<typeof loadAdmin>>>;
type Props={
  data:Snapshot; busy:boolean; dark:boolean;
  block:(id:string,blocked:boolean)=>void;
  grant:(student:string,series:string)=>void;
  flash:(msg:string)=>void;
};
const dateFormat=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const date=(v:string|null)=>v?dateFormat.format(new Date(v)):'—';
const pct=(n:number|null)=>n===null?'—':n+'%';
const rupees=(n:number)=>'₹'+n.toLocaleString('en-IN');
const filters=['Registered','Online','24 hours','7 days','30 days','Blocked'] as const;
function matches(s:Student,index:number,now:number) {
  if(index===0) return true;
  if(index===1) return presence(s,now)==='Online';
  if(index===5) return s.blocked;
  return activeWithin(s,[1,7,30][index-2],now);
}

function roster(students:Student[],now:number):Sheet {
  return {title:'Students',rows:[
    ['Name','Email','Joined (IST)','Last login (IST)','Last seen (IST)','Last activity (IST)','Presence','Profile status','Submitted','Accuracy %','Student ID'],
    ...students.map(s=>[s.name,s.email,date(s.joinedAt),date(s.lastLogin),date(s.lastSeen),date(s.lastActive),
      presence(s,now),s.status,s.attempts,s.avgAccuracy,s.id])
  ]};
}

// Native print preserves Bengali text and only includes the chosen report.
function printReport(sheets:Sheet[]) {
  const frame=document.createElement('iframe');
  frame.style.cssText='position:fixed;left:-9999px;top:0;width:1100px;height:800px;border:0';
  frame.title='Student report print view';
  document.body.append(frame);
  const doc=frame.contentDocument!;
  doc.title='SB Academy • Student report';
  const style=doc.createElement('style');
  style.textContent='@page{size:landscape;margin:12mm}body{font:11px system-ui;color:#132342}h2{break-after:avoid}table{width:100%;border-collapse:collapse}th,td{padding:6px;border:1px solid #b6c6d9;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}';
  doc.head.append(style);
  const title=doc.createElement('h1');
  title.textContent='SB Academy • Confidential student report';
  doc.body.append(title);
  for(const sheet of sheets) {
    const h=doc.createElement('h2');
    h.textContent=sheet.title;
    const table=doc.createElement('table');
    const head=table.createTHead(),body=table.createTBody();
    sheet.rows.forEach((row,i)=>{
      const tr=(i?body:head).insertRow();
      for(const v of row) {
        const cell=doc.createElement(i?'td':'th');
        cell.textContent=String(v??'—');
        tr.append(cell);
      }
    });
    doc.body.append(h,table);
  }
  frame.contentWindow!.onafterprint=()=>frame.remove();
  frame.contentWindow!.print();
  setTimeout(()=>frame.remove(),120000);
}

function Exports({sheets,flash}:{sheets:()=>Sheet[];flash:Props['flash']}) {
  return <div className={styles.tools}>
    <button onClick={async()=>{
      try { await (await import('../../../lib/v1/student-workbook')).downloadExcel(sheets(),'SB-Academy-students'); }
      catch {flash('Excel export failed. Try again.');}
    }}>Excel ↓</button>
    <button onClick={()=>printReport(sheets())}>Print / Save PDF</button>
  </div>;
}

export default function Students(props:Props) {
  const {data,dark,flash}=props;
  const [filter,setFilter]=useState(0);
  const [search,setSearch]=useState('');
  const [selected,select]=useState('');
  const [page,setPage]=useState(0);
  const [live,setLive]=useState<Awaited<ReturnType<typeof checkIns>>>(null);
  const [stale,setStale]=useState(false);
  useEffect(()=>{
    let stopped=false, loading=false;
    async function tick() {
      if(document.hidden || loading) return;
      loading=true;
      try {
        const next=await checkIns();
        if(stopped) return;
        if(!next) {window.location.reload();return;}
        setLive(next);
        setStale(false);
      } catch { if(!stopped) setStale(true); }
      finally { loading=false; }
    }
    if(Date.now()-data.capturedAt>60000) void tick();
    const timer=setInterval(tick,60000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
  },[data.capturedAt]);
  const now=Math.max(live?.at??0,data.capturedAt);
  const students=useMemo(()=>{
    if(!live || live.at<data.capturedAt) return data.students;
    const latest=new Map(live.students.map(item=>[item.id,item]));
    return data.students.filter(s=>latest.has(s.id)).map(s=>({...s,...latest.get(s.id)}));
  },[data,live]);
  const counts=useMemo(()=>filters.map((_,i)=>students.filter(s=>matches(s,i,now)).length),[students,now]);
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return students.filter(s=>matches(s,filter,now)&&[s.name,s.email,s.id].some(v=>v.toLowerCase().includes(q)))
      .sort((a,b)=>(b.lastActive??'').localeCompare(a.lastActive??'')||a.name.localeCompare(b.name));
  },[search,filter,students,now]);
  const current=students.find(s=>s.id===selected);
  const last=Math.max(0,Math.ceil(filtered.length/25)-1);
  const index=Math.min(page,last);
  return <section className={styles.root} data-dark={dark}>
    <div className={styles.metrics}>
      {filters.map((label,i)=><button key={label} aria-pressed={i===filter} onClick={()=>{setFilter(i);setPage(0);select('');}}>
        {label}<strong>{counts[i]}</strong>
      </button>)}
    </div>
    <p className={styles.hint}>Activity covers sign-ins, foreground app use, exams, bookmarks, payments and support. Online means the app checked in within 3 minutes. Unknown means no check-in yet. All times are IST. Last presence check {date(new Date(now).toISOString())}. Refresh data for registrations and new results.</p>
    {stale && <p role="alert">Check-in update failed. Showing the last available status.</p>}
    {current ? <Profile key={current.id} {...props} student={current} now={now} back={()=>select('')}/> : <>
      <div className={styles.tools}>
        <input type="search" placeholder="Search name, email or student ID" aria-label="Search students" value={search}
          onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
        <span>{filtered.length} students</span>
        {!!filtered.length && <Exports sheets={()=>[roster(filtered,now)]} flash={flash}/>}
      </div>
      <div className={styles.box}>
        {!filtered.length && <p>No students match this view.</p>}
        {filtered.slice(index*25,index*25+25).map(s=>
          <button className={styles.row} key={s.id} onClick={()=>select(s.id)}>
            <span><strong>{s.name}</strong><small>{s.email}</small></span>
            <span data-live={presence(s,now)==='Online'}>{presence(s,now)}<small>{date(s.lastActive)}</small></span>
            <span>{s.attempts} submitted<small>{pct(s.avgAccuracy)} accuracy</small></span>
            <b>View →</b>
          </button>)}
      </div>
      {last>0 && <div className={styles.tools}><button disabled={!index} onClick={()=>setPage(index-1)}>Previous</button>
        {index+1} / {last+1}<button disabled={index===last} onClick={()=>setPage(index+1)}>Next</button></div>}
    </>}
  </section>;
}

function Profile({student:s,data,busy,block,grant,now,flash,back}:Props & {student:Student;now:number;back:()=>void}) {
  const [report,setReport]=useState<Progress|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setError(false);setReport(null);
    studentReport(s.id).then(result=>{
      if(active) result ? setReport(result) : setError(true);
    }).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[s.id,data.capturedAt,retry]);
  const {trend,subjects}=useMemo(()=>performanceOf(report??{attempts:[],topics:[]}),[report]);
  const payments=data.payments.filter(p=>p.studentId===s.id);
  const tickets=data.tickets.filter(t=>t.studentId===s.id);
  const paid=payments.reduce((n,p)=>n+(p.status==='approved'?p.amountInr:0),0);
  const series=data.series.filter(t=>t.accessType==='paid');
  const granted=(id:string)=>s.unlockedSeriesIds.includes(id);
  const attempts=report?.attempts??[];
  const exams:Sheet={title:'Exam history',rows:[['Paper','Series','Started (IST)','Status','Score','Correct','Wrong','Skipped','Seconds'],
    ...attempts.map(a=>[a.test,a.series,date(a.started),a.status,...(a.status==='submitted'?[a.score,a.correct,a.wrong,a.skipped,a.seconds]:[null,null,null,null,null])])]};
  const fees:Sheet={title:'Payments',rows:[['Series','Submitted (IST)','Amount INR','UTR','Status','Admin note'],
    ...payments.map(p=>[p.seriesTitle,date(p.submittedAt),p.amountInr,p.utrNumber,p.status,p.adminNote])]};
  const support:Sheet={title:'Support',rows:[['Created (IST)','Category','Message','Status','Reply'],
    ...tickets.map(t=>[date(t.createdAt),t.category,t.message,t.status,t.adminReply])]};
  const sheets=():Sheet[]=>[roster([s],now),exams,
    {title:'Topic performance',rows:[['Topic','Correct','Questions','Accuracy %','First to latest (pp)'],
      ...subjects.map(t=>[t.name,t.correct,t.total,t.accuracy,t.change])]},
    fees,{title:'Series access',rows:[['Series','Access'],...series.map(t=>[t.title,granted(t.id)?'Granted':'Locked'])]},support];
  return <>
    <div className={styles.tools}>
      <button onClick={back}>← Students</button>
      {report && <Exports sheets={sheets} flash={flash}/>}
      <button disabled={busy} className={styles.danger} onClick={()=>{
        const verb=s.blocked?'Unblock':'Block';
        if(confirm(verb+' V1 access for '+s.name+' ('+s.email+')? This keeps results and payment history.')) block(s.id,!s.blocked);
      }}>{s.blocked?'Unblock V1':'Block V1'}</button>
    </div>
    <div className={styles.box}>
      <h2>{s.name}</h2><p>{s.email} • {s.id}</p>
      <div className={styles.stats}>
        {[
          ['App status',presence(s,now)],['Academy profile',s.status],['Language',s.locale],['Registered',date(s.joinedAt)],
          ['Last sign-in',date(s.lastLogin)],['Last app check-in',date(s.lastSeen)],['Last activity',date(s.lastActive)],
          ['Submitted',s.attempts],['Accuracy',pct(s.avgAccuracy)],['Approved payments',rupees(paid)]
        ].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}
      </div>
    </div>
    {error?<button onClick={()=>setRetry(retry+1)}>Could not load performance. Retry</button>:!report?<p role="status">Loading performance…</p>:<>
      <div className={styles.charts}>
        <section className={styles.box}>
          <h3>Accuracy over time</h3>
          {!trend.length ? <p>No submitted tests yet.</p> : <>
            <div className={styles.graph}>
              {trend.slice(-10).map(a=><div key={a.id} title={a.test+' • '+date(a.finished)}>
                <b>{pct(a.accuracy)}</b><i style={{height:(a.accuracy??0)+'px'}}/>
                <small>{a.test}</small>
              </div>)}
            </div>
            <small>Last 10 submissions, oldest first. Skipped answers count toward the total.</small>
          </>}
        </section>
        <section className={styles.box}>
          <h3>Topics to practise</h3>
          {!subjects.length ? <p>No scored topics yet.</p>:subjects.map(t=>
            <div key={t.name} className={styles.topic}>
              <span>{t.name} · {t.correct}/{t.total}</span><b>{pct(t.accuracy)} {t.change!==null && (' · '+(t.change>0?'+':'')+t.change+' pp')}</b>
              <progress max={100} value={t.accuracy}/>
            </div>)}
          {!!subjects.length && <small>Lowest accuracy first. Change in percentage points from the first to latest test covering each topic.</small>}
        </section>
      </div>
      <History sheet={exams}/>
    </>}
    <History sheet={fees}/>
    <div className={styles.box}><h3>Paid series access</h3>
      <div className={styles.tools}>{!series.length?'No paid series yet.':series.map(t=>
        <button key={t.id} disabled={busy} onClick={()=>grant(s.id,t.id)}>{granted(t.id)?'Revoke':'Grant'} · {t.title}</button>)}
      </div>
    </div>
    <History sheet={support}/>
  </>;
}

function History({sheet}:{sheet:Sheet}) {
  const [head,...rows]=sheet.rows;
  return <section className={styles.box}>
    <h3>{sheet.title} · {rows.length}</h3>
    {rows.length===0?<small>No records yet.</small>:<div className={styles.scroll}><table>
      <thead><tr>{head.map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>)}</tbody>
    </table></div>}
  </section>;
}
