'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {validateAdvancedQuestion,type AdvancedQuestion,type QuestionKind,type NumericKey,type MatchingKey} from '../../../lib/learning/advanced-question';
import {createAdvancedQuestionCollection} from './advanced-question-actions';
const kinds:QuestionKind[]=['single','multiple','boolean','numeric','blank','matching','written'];
const labels:Record<QuestionKind,string>={single:'Single-answer MCQ',multiple:'Multiple-answer MCQ',boolean:'True / false',numeric:'Numerical answer',blank:'Fill in the blank',matching:'Match the following',written:'Written answer'};
function make(kind:QuestionKind='single'):AdvancedQuestion{
 const base:AdvancedQuestion={version:1,kind,prompt:'',marks:1,negativeMarks:0};
 switch(kind){
 case 'single':return {...base,options:['',''],answerKey:0};
 case 'multiple':return {...base,options:['','',''],answerKey:[0,1],partialCredit:false};
 case 'boolean':return {...base,answerKey:true};
 case 'numeric':return {...base,answerKey:{value:0,tolerance:0}};
 case 'blank':return {...base,answerKey:['']};
 case 'matching':return {...base,options:['',''],answerKey:{right:['',''],pairs:[0,1]},partialCredit:false};
 case 'written':return base;
 }
}
type Item={id:number;q:AdvancedQuestion};
export default function AdvancedQuestionBuilder({locale}:{locale:string}){
 const router=useRouter(),seq=useRef(1),lock=useRef(false);
 const [title,setTitle]=useState(''),[items,setItems]=useState<Item[]>([{id:0,q:make()}]),[busy,setBusy]=useState(false),[review,setReview]=useState(false),[message,setMessage]=useState(''),[saved,setSaved]=useState(false);
 function invalidate(){setReview(false);setSaved(false);setMessage('');}
 function update(id:number,q:AdvancedQuestion){setItems(old=>old.map(x=>x.id===id?{id,q}:x));invalidate();}
 function add(){if(items.length>=100)return;const id=seq.current++;setItems(old=>[...old,{id,q:make()}]);invalidate();}
 const errors=items.map(x=>validateAdvancedQuestion(x.q));
 const precision=(n:number)=>Number.isFinite(n)&&Math.abs(n*100-Math.round(n*100))<=1e-8;
 const valid=title.trim().length>0&&title.trim().length<=200&&errors.every(x=>!x.length)&&items.every(x=>precision(x.q.marks)&&precision(x.q.negativeMarks));
 async function submit(){if(lock.current||!valid||!review||saved)return;lock.current=true;setBusy(true);setMessage('');try{const id=await createAdvancedQuestionCollection(locale,title,items.map(x=>x.q));if(!id){setMessage('Unable to save the collection. Check permissions and question details.');return;}setSaved(true);setReview(false);setMessage('Advanced question collection saved.');router.refresh();}catch{setMessage('Unable to save the collection.');}finally{lock.current=false;setBusy(false);}}
 return <details className="info-panel"><summary>Advanced question builder</summary><p>Create a reusable question collection. These questions cannot yet be used in legacy examinations.</p><fieldset disabled={busy} style={{border:0,padding:0,minWidth:0,display:'grid',gap:16}}><label>Collection title<input maxLength={200} value={title} onChange={e=>{setTitle(e.target.value);invalidate();}}/></label>{items.map(({id,q},i)=>{
 const set=(patch:Partial<AdvancedQuestion>)=>update(id,{...q,...patch});
 const key=q.answerKey;
 const options=q.options??[];
 return <article key={id} className="auth-form" style={{border:'1px solid var(--line)',padding:12}}><h4>Question {i+1}</h4><label>Question type<select value={q.kind} onChange={e=>{const k=e.target.value as QuestionKind;if(!kinds.includes(k))return;update(id,{...make(k),prompt:q.prompt,marks:q.marks,math:q.math,negativeMarks:k==='written'?0:q.negativeMarks});}}>{kinds.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label><label>Question text<textarea rows={4} maxLength={5000} value={q.prompt} onChange={e=>set({prompt:e.target.value})}/></label><label><input type="checkbox" checked={q.math===true} onChange={e=>set({math:e.target.checked})}/>Contains mathematical notation (LaTeX source)</label>{q.math&&<p className="note">Enter LaTeX as text, for example \\frac{a}{b}. Rendered equation preview is not enabled yet.</p>}<label>Marks<input type="number" min={0.01} max={100} step={0.01} value={Number.isFinite(q.marks)?q.marks:''} onChange={e=>set({marks:e.target.valueAsNumber})}/></label>{q.kind!=='written'&&<label>Negative marks (0 disables)<input type="number" min={0} max={q.marks} step={0.01} value={Number.isFinite(q.negativeMarks)?q.negativeMarks:''} onChange={e=>set({negativeMarks:e.target.valueAsNumber})}/></label>}
 {(q.kind==='single'||q.kind==='multiple')&&<><p>Select correct answer(s).</p>{options.map((o,j)=><div key={j}><label>Option {j+1}<input maxLength={1000} value={o} onChange={e=>set({options:options.map((v,k)=>k===j?e.target.value:v)})}/></label><label><input type={q.kind==='single'?'radio':'checkbox'} name={'key-'+id} checked={q.kind==='single'?key===j:(key as number[]).includes(j)} onChange={e=>set({answerKey:q.kind==='single'?j:e.target.checked?[...(key as number[]),j]:(key as number[]).filter(v=>v!==j)})}/>Correct</label></div>)}<button type="button" disabled={options.length>=8} onClick={()=>set({options:[...options,'']})}>Add option</button><button type="button" disabled={options.length<=2} onClick={()=>{const n=options.length-1;set({options:options.slice(0,-1),answerKey:q.kind==='single'?Math.min(key as number,n-1):(key as number[]).filter(v=>v<n)});}}>Remove last option</button></>}
 {q.kind==='boolean'&&<label>Correct answer<select value={String(key)} onChange={e=>set({answerKey:e.target.value==='true'})}><option value="true">True</option><option value="false">False</option></select></label>}
 {q.kind==='numeric'&&<>{(['value','tolerance'] as const).map(k=><label key={k}>{k==='value'?'Expected numerical value':'Absolute tolerance'}<input type="number" step="any" min={k==='tolerance'?0:undefined} value={Number.isFinite((key as NumericKey)[k])?(key as NumericKey)[k]:''} onChange={e=>set({answerKey:{...(key as NumericKey),[k]:e.target.valueAsNumber}})}/></label>)}</>}
 {q.kind==='blank'&&<><label>Accepted answers (one per line)<textarea rows={4} value={(key as string[]).join('\n')} onChange={e=>set({answerKey:e.target.value.split('\n')})}/></label><p className="note">Matching is case-sensitive after whitespace and Unicode normalization.</p></>}
 {q.kind==='matching'&&<>{options.map((o,j)=>{const m=key as MatchingKey;return <div key={j}><label>Left {j+1}<input maxLength={1000} value={o} onChange={e=>set({options:options.map((v,k)=>k===j?e.target.value:v)})}/></label><label>Right {j+1}<input maxLength={1000} value={m.right[j]} onChange={e=>set({answerKey:{...m,right:m.right.map((v,k)=>k===j?e.target.value:v)}})}/></label><label>Match left {j+1} to right<select value={m.pairs[j]} onChange={e=>set({answerKey:{...m,pairs:m.pairs.map((v,k)=>k===j?Number(e.target.value):v)}})}>{m.right.map((_,k)=><option key={k} value={k}>{k+1}</option>)}</select></label></div>;})}<button type="button" disabled={options.length>=10} onClick={()=>{const m=key as MatchingKey;set({options:[...options,''],answerKey:{right:[...m.right,''],pairs:[...m.pairs,options.length]}});}}>Add pair</button><button type="button" disabled={options.length<=2} onClick={()=>{const m=key as MatchingKey,n=options.length-1;set({options:options.slice(0,-1),answerKey:{right:m.right.slice(0,-1),pairs:Array.from({length:n},(_,j)=>j)}});}}>Remove last pair (reset mapping)</button></>}
 {(q.kind==='multiple'||q.kind==='matching')&&<label><input type="checkbox" checked={q.partialCredit===true} onChange={e=>set({partialCredit:e.target.checked})}/>Allow partial credit</label>}
 {q.kind==='written'&&<p className="note">Requires manual educator evaluation.</p>}
 {errors[i].length>0&&<p className="note">Review: {errors[i].join(', ')}</p>}<button type="button" disabled={items.length<=1} onClick={()=>{setItems(old=>old.filter(x=>x.id!==id));invalidate();}}>Remove question</button></article>;
 })}<button type="button" disabled={items.length>=100} onClick={add}>Add question</button><p>{items.length} questions · {items.reduce((sum,x)=>sum+(Number.isFinite(x.q.marks)?x.q.marks:0),0).toFixed(2)} maximum marks</p><label><input type="checkbox" checked={review} disabled={!valid||saved} onChange={e=>setReview(e.target.checked)}/>I have reviewed the questions, answer keys and marking rules.</label><button type="button" disabled={!valid||!review||saved||busy} onClick={()=>void submit()}>{busy?'Saving…':'Save advanced collection'}</button></fieldset>{message&&<p role={saved?'status':'alert'}>{message}</p>}</details>;
}
