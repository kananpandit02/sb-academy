'use client';
import {useState} from 'react';
import {loadEducatorExamAttachments,openEducatorExamAttachment} from './advanced-exam-attachment-viewer-actions';
type Row=NonNullable<Awaited<ReturnType<typeof loadEducatorExamAttachments>>>['rows'][number];
export default function AdvancedExamAttachmentViewer({exam}:{exam:string}){
 const [rows,setRows]=useState<Row[]>([]),[next,setNext]=useState<string|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[link,setLink]=useState('');
 async function load(more=false){setBusy(true);setLink('');try{const r=await loadEducatorExamAttachments(exam,more?next:null);if(!r){setMessage('Attachments unavailable');return;}setRows(old=>more?[...old,...r.rows]:r.rows);setNext(r.next);setMessage(r.rows.length?'':'No submitted attachments');}finally{setBusy(false);}}
 async function open(id:string){setBusy(true);setLink('');try{const u=await openEducatorExamAttachment(id);if(!u)setMessage('Download unavailable');else setLink(u);}finally{setBusy(false);}}
 return <div><button type="button" disabled={busy} onClick={()=>void load()}>Review submitted handwritten answers</button>{rows.map(r=><p key={r.id}>Attempt {r.attempt_id} · Question {r.question_id} · {r.format.toUpperCase()} · {Math.ceil(r.byte_size/1024)} KiB <button type="button" disabled={busy} onClick={()=>void open(r.id)}>Prepare secure download</button></p>)}{next&&<button type="button" disabled={busy} onClick={()=>void load(true)}>More</button>}{link&&<a href={link} target="_blank" rel="noopener noreferrer">Download verified attachment (link expires in 60 seconds)</a>}{message&&<p role="status">{message}</p>}</div>;
}
