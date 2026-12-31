'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,Bookmark,Clock3,Flag,Grid2X2} from 'lucide-react';
import {formatTime,type Attempt,type Paper,type Result} from '../../../lib/v1/student';
import {finish} from './actions';

type Draft={answers:Record<string,number>; flags:string[]; index:number};
function ExamTimer({deadline,onEnd}:{deadline:number;onEnd:()=>void}){
 const [left,setLeft]=useState(0);
 const submit=useRef(onEnd);
 useEffect(()=>{submit.current=onEnd;},[onEnd]);
 useEffect(()=>{
   let sent=false;
   const tick=()=>{
     const n=Math.max(0,Math.ceil((deadline-Date.now())/1000));
     setLeft(n);
     if(n<=4&&!sent){sent=true;submit.current();}
   };
   tick();
   const timer=setInterval(tick,500);
   return ()=>clearInterval(timer);
 },[deadline]);
 return <strong className={left<60?'sb-low':''}><Clock3 size={16}/> {formatTime(left)}</strong>;
}

export default function Exam({paper,attempt,deadline,saved,toggle,leave,complete}:{
 paper:Paper;attempt:Attempt;deadline:number;saved:string[];toggle:(id:string)=>void;leave:()=>void;complete:(r:Result)=>void;
}){
 const key='sb-draft-'+attempt.attempt_id;
 const [draft,setDraft]=useState<Draft>(()=>{
  try {
   const d=JSON.parse(localStorage.getItem(key)??'null');
   if(d&&Array.isArray(d.flags)&&d.answers&&attempt.questions[d.index])return d;
  }catch{}
  return {answers:{},flags:[],index:0};
 });
 const [drawer,setDrawer]=useState(false),[size,setSize]=useState(18);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[offline,setOffline]=useState(false);
 const sending=useRef(false);
 const {answers,flags,index}=draft;
 const questions=attempt.questions,q=questions[index];
 const count=Object.keys(answers).length;
 const update=(patch:Partial<Draft>)=>{
   if(sending.current||Date.now()>=deadline)return;
   const next={...draft,...patch};setDraft(next);
   try {localStorage.setItem(key,JSON.stringify(next));}catch{setError('Local draft unavailable. Keep this page open.');}
 };
 useEffect(()=>{
   const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
   const connectivity=()=>setOffline(!navigator.onLine);
   connectivity();window.addEventListener('beforeunload',warn);
   window.addEventListener('online',connectivity);window.addEventListener('offline',connectivity);
   return ()=>{window.removeEventListener('beforeunload',warn);window.removeEventListener('online',connectivity);window.removeEventListener('offline',connectivity);};
 },[]);
 async function send(){
   if(sending.current)return;
   sending.current=true;setBusy(true);setError('');
   try{
    const result=await finish(attempt.attempt_id,answers);
    if(!result)throw Error();
    try{localStorage.removeItem(key);}catch{}
    complete(result);
   }catch{
    setError(Date.now()>=deadline?'Time has ended. Check your results for submission status.':'Submission unconfirmed. Reconnect and retry before the deadline.');
    sending.current=false;setBusy(false);
   }
 }
 function quit(){if(!busy&&confirm('Leave this exam? The timer keeps running. Resume on this browser to keep your draft.'))leave();}
 return <section className="sb-exam">
   <header><button aria-label="Leave exam" onClick={quit}><ArrowLeft/></button><span>{paper.title}</span>
    <ExamTimer deadline={deadline} onEnd={send}/><button onClick={()=>setDrawer(!drawer)} aria-label="Question palette"><Grid2X2/></button>
   </header>
   <progress max={questions.length} value={count}/>
   <div className="sb-split">
    <section className="sb-card">
      <div className="sb-line"><strong>Q {index+1} / {questions.length} · {q.topic}</strong>
       <button onClick={()=>setSize(size===22?16:size+2)}>A±</button>
       <button aria-label="Bookmark question" aria-pressed={saved.includes(q.id)} onClick={()=>toggle(q.id)}><Bookmark size={19}/></button>
      </div>
      <small>Single choice · +{attempt.positive_marks} / −{attempt.negative_marks}</small>
      <h2 style={{fontSize:size}}>{q.prompt}</h2>
      {q.image_url?.startsWith('https://')&&<img alt="Question diagram" src={q.image_url} referrerPolicy="no-referrer" style={{maxWidth:'100%'}}/>}
      {q.options.map((opt,i)=><button key={i} className="sb-option" aria-pressed={answers[q.id]===i} disabled={busy}
        onClick={()=>update({answers:{...answers,[q.id]:i}})}><b>{String.fromCharCode(65+i)}</b>{opt}</button>)}
      <div className="sb-line"><button aria-pressed={flags.includes(q.id)} onClick={()=>update({flags:flags.includes(q.id)?flags.filter(id=>id!==q.id):[...flags,q.id]})}><Flag size={15}/> Review</button>
      <button onClick={()=>{const a={...answers};delete a[q.id];update({answers:a});}}>Clear</button></div>
      <div className="sb-line"><button disabled={!index} onClick={()=>update({index:index-1})}>Previous</button>
      {index<questions.length-1&&<button className="sb-main" onClick={()=>update({index:index+1})}>Next →</button>}</div>
    </section>
    <aside className="sb-card">
     <h3>{count} answered · {flags.length} flagged</h3>
     <div className={'sb-palette '+(drawer?'open':'')}>{questions.map((x,i)=><button key={x.id} aria-pressed={i===index} data-done={answers[x.id]!==undefined} onClick={()=>update({index:i})}>{i+1}{flags.includes(x.id)?'⚑':''}</button>)}</div>
     <p>{offline?'Offline. Reconnect to submit.':'Answers stay in this browser until submission. Auto-submit starts 4 seconds before the deadline.'}</p>
     {error&&<p role="alert">{error}</p>}
     <button className="sb-main" disabled={busy} onClick={()=>{if(confirm('Submit '+count+' of '+questions.length+' answers for grading?'))void send();}}>{busy?'Submitting…':'Submit test'}</button>
    </aside>
   </div>
 </section>;
}
