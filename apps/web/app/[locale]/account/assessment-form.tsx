'use client';
import {useRef,useState,type ReactNode} from 'react';
import ActionButton from '../../../components/action-button';
import {assessmentAction} from './assessment-actions';
export default function AssessmentForm({locale,kind,label,children}:{locale:string;kind:string;label:string;children?:ReactNode}){
 const lock=useRef(false),[busy,setBusy]=useState(false),[result,setResult]=useState<boolean|null>(null);
 async function save(form:HTMLFormElement){if(lock.current)return;lock.current=true;setBusy(true);setResult(null);try{setResult(await assessmentAction(locale,kind,new FormData(form)));}catch{setResult(false);}finally{lock.current=false;setBusy(false);}}
 return <form className="auth-form" onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}><fieldset disabled={busy} style={{display:'grid',gap:10,border:0,padding:0,margin:0,minWidth:0}}>{children}</fieldset><ActionButton type="submit" busy={busy} pendingLabel="Saving…">{label}</ActionButton>{result!==null&&<p role={result?'status':'alert'}>{result?'Saved.':'Unable to save. Check permissions, schedule and details.'}</p>}</form>;
}
