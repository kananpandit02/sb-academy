'use client';
import {useEffect,useRef,useState} from 'react';
import {assessmentAction} from './assessment-actions';
type Q={id:string;position:number;prompt:string;marks:number;options:unknown};
export default function ExamAttempt({locale,id,deadline,questions,initial}:{locale:string;id:string;deadline:string;questions:Q[];initial:Record<string,string>}){
 const [answers,setAnswers]=useState(initial),[remaining,setRemaining]=useState(()=>Math.max(0,Math.ceil((Date.parse(deadline)-Date.now())/1000))),[status,setStatus]=useState(''),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 const current=useRef(initial),dirty=useRef(false),lock=useRef(false),finished=useRef(false);
 function change(q:string,value:string){current.current={...current.current,[q]:value};dirty.current=true;setAnswers(current.current);}
 useEffect(()=>{
 const timer=setInterval(()=>setRemaining(Math.max(0,Math.ceil((Date.parse(deadline)-Date.now())/1000))),1000);
 return ()=>clearInterval(timer);
 },[deadline]);
 async function send(kind:'autosave'|'submit'|'expire'){
 if(lock.current||finished.current)return;
 lock.current=true;const snapshot=current.current;
 if(kind!=='autosave')setBusy(true);
 const f=new FormData();f.set('id',id);Object.entries(snapshot).forEach(([q,v])=>f.set('q:'+q,v));
 try{const ok=await assessmentAction(locale,kind,f);if(ok){if(current.current===snapshot)dirty.current=false;if(kind!=='autosave'){finished.current=true;setDone(true);}setStatus(kind==='autosave'?'Answers saved.':'Exam submitted.');}else setStatus('Save failed. Retry if time remains.');}
 catch{setStatus('Connection lost. Saved answers remain on the server.');}
 finally{lock.current=false;setBusy(false);}
 }
 const sendRef=useRef(send);sendRef.current=send;
 useEffect(()=>{const timer=setInterval(()=>{if(dirty.current&&!finished.current&&Date.now()<Date.parse(deadline))void sendRef.current('autosave');},10000);return()=>clearInterval(timer);},[deadline]);
 useEffect(()=>{if(remaining!==0||done)return;const timer=setInterval(()=>{void sendRef.current('expire');},2000);void sendRef.current('expire');return()=>clearInterval(timer);},[remaining,done]);
 return <div className="assessment-attempt"><p className="assessment-timer" data-urgent={remaining<=60} role="timer">Time remaining: {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</p><p>Answers autosave every 10 seconds. At expiry only server-saved answers count.</p><fieldset disabled={busy||done||remaining===0} style={{border:0,padding:0,minWidth:0}}>
 {questions.map(q=><div key={q.id} className="assessment-question-card"><p>{q.position}. {q.prompt} ({q.marks} marks)</p>{Array.isArray(q.options)&&q.options.length?q.options.map((o,i)=><label key={i}><input type="radio" name={'q:'+q.id} checked={answers[q.id]===String(i)} onChange={()=>change(q.id,String(i))}/>{String(o)}</label>):<textarea aria-label={q.prompt} maxLength={10000} value={answers[q.id]??''} onChange={e=>change(q.id,e.target.value)}/>}</div>)}
 <button type="button" onClick={()=>void send('autosave')}>Save answers now</button> <button type="button" onClick={()=>void send('submit')}>Submit final exam</button></fieldset>{status&&<p role="status">{status}</p>}</div>;
}
