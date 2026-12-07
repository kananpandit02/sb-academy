'use client';
import {useRef,useState} from 'react';
import ActionButton from '../../../components/action-button';
import {assignmentAction} from './assignment-actions';
export default function AssignmentForm({locale,kind,batches=[],id,student,max=100}:{locale:string;kind:'create'|'submit'|'grade';batches?:{id:string;title:string}[];id?:string;student?:string;max?:number}){
 const lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 if(kind==='create'&&!batches.length)return null;
 async function submit(form:HTMLFormElement){if(lock.current)return;lock.current=true;setBusy(true);setResult(null);try{const ok=await assignmentAction(locale,kind,new FormData(form));setResult(ok);if(ok&&kind!=='grade')form.reset();}catch{setResult(false);}finally{lock.current=false;setBusy(false);}}
 return <form className="auth-form" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
 <fieldset disabled={busy} style={{display:'grid',gap:12,border:0,padding:0,margin:0,minWidth:0}}>
 <input type="hidden" name="assignment" value={id??''}/><input type="hidden" name="student" value={student??''}/>
 {kind==='create'?<><label>Teaching batch<select name="batch" required>{batches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label>Title<input name="title" required maxLength={200}/></label><label>Instructions<textarea name="instructions" required maxLength={10000}/></label><label>Deadline (IST)<input type="datetime-local" name="due" required/></label><label>Maximum marks<input type="number" name="max" min={1} max={1000} defaultValue={100} required/></label></>:kind==='submit'?<label>Your answer<textarea name="answer" required maxLength={20000} rows={6}/></label>:<><label>Marks<input name="marks" type="number" min={0} max={max} required/></label><label>Feedback<textarea name="feedback" maxLength={5000}/></label></>}
 </fieldset><ActionButton type="submit" busy={busy} pendingLabel="Saving…">{kind==='create'?'Publish assignment':kind==='submit'?'Submit final answer':'Save grade'}</ActionButton>{result!==null&&<p role={result?'status':'alert'}>{result?'Saved successfully.':'Unable to save. Check permissions, deadline and details.'}</p>}
 </form>;
}
