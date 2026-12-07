'use client';
import {useState,useRef} from 'react';
import type {FormEvent} from 'react';
import {labels} from './copy';
type Locale=keyof typeof labels;
const levels=['school','ug','pg','exam','other'];
export default function Wizard({locale}:{locale:Locale}){
 const t=labels[locale], [step,setStep]=useState(0),[level,setLevel]=useState('school'),[values,setValues]=useState<Record<string,string>>({language:locale}),[goals,setGoals]=useState<number[]>([]),[error,setError]=useState('');
 const heading=useRef<HTMLHeadingElement>(null);
 const put=(key:string,value:string)=>setValues(v=>({...v,[key]:value}));
 function advance(n:number){setError('');setStep(n);requestAnimationFrame(()=>heading.current?.focus());}
 function next(e:FormEvent<HTMLFormElement>){
 e.preventDefault();
 if(step===3 && values.password!==values.confirm){setError(t.mismatch);return;}
 if(step===4 && values.code!=='123456'){setError(t.invalid);return;}
 if(step===3)setValues(v=>({...v,password:'',confirm:''}));
 if(step===4)setValues({});
 advance(step+1);
 }
 function field(key:string,label:string,type='text',required=true,maxLength=160){return <label>{label}<input type={type} value={values[key]??''} onChange={e=>put(key,e.target.value)} required={required} maxLength={maxLength} autoComplete="off" {...(type==='date'?{max:new Date().toISOString().slice(0,10),min:'1900-01-01'}:{})}/></label>;}
 return <section className="login-card onboarding-card"><p className="login-status" role="status">{t.notice}</p>
 {step<5?<><ol className="onboard-steps" aria-label={t.steps.join(', ')}>{t.steps.map((s,i)=><li key={s} aria-current={step===i?'step':undefined} data-complete={i<step}><span>{i<step?'✓':i+1}</span>{s}</li>)}</ol><progress max={5} value={step+1} aria-label={t.steps[step]}/>
 <h1 ref={heading} tabIndex={-1}>{t.titles[step]}</h1>
 <form className="auth-form" onSubmit={next} autoComplete="off">
 {step===0&&<>{field('name',t.name,'text',true,100)}{field('dob',t.dob,'date')}<label>{t.mobile}<input type="tel" pattern="[+][1-9][0-9]{7,14}" placeholder="+919876543210" required value={values.mobile??''} onChange={e=>put('mobile',e.target.value)}/></label>{field('email',t.email,'email',true,254)}</>}
 {step===1&&<><fieldset className="onboard-options"><legend>{t.level}</legend>{levels.map((v,i)=><label key={v} className="onboard-choice"><input type="radio" name="level" checked={level===v} onChange={()=>setLevel(v)}/>{t.levels[i]}</label>)}</fieldset>{level==='school'&&<>{field('year',t.year)}{field('board',t.board)}</>}{(level==='ug'||level==='pg')&&<>{field('degree',t.degree)}{field('board',t.board)}{field('year',t.year)}</>}{level==='exam'&&field('exam',t.exam)}{field('institution',t.institution,'text',false)}</>}
 {step===2&&<><label>{t.language}<select value={values.language} onChange={e=>put('language',e.target.value)}><option value="en">English</option><option value="bn">বাংলা</option><option value="hi">हिन्दी</option></select></label><fieldset className="onboard-options"><legend>{t.goal}</legend>{t.goals.map((g,i)=><label className="onboard-choice" key={g}><input type="checkbox" checked={goals.includes(i)} onChange={e=>setGoals(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/>{g}</label>)}</fieldset><label>{t.format}<select value={values.format??'all'} onChange={e=>put('format',e.target.value)}>{['live','recorded','practice','all'].map((v,i)=><option value={v} key={v}>{t.formats[i]}</option>)}</select></label></>}
 {step===3&&<><label>{t.password}<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={values.password??''} onChange={e=>put('password',e.target.value)}/></label><progress max={12} value={Math.min(12,(values.password??'').length)} aria-label={t.hint}/><small>{t.hint}</small><label>{t.confirm}<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={values.confirm??''} onChange={e=>put('confirm',e.target.value)}/></label><label className="onboard-choice"><input type="checkbox" required checked={values.consent==='yes'} onChange={e=>put('consent',e.target.checked?'yes':'no')}/>{t.consent}</label><label className="onboard-choice"><input type="checkbox" checked={values.marketing==='yes'} onChange={e=>put('marketing',e.target.checked?'yes':'no')}/>{t.marketing}</label><p className="note">{t.minor}</p></>}
 {step===4&&<><label>{t.code}<input inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required value={values.code??''} onChange={e=>put('code',e.target.value)}/></label><p className="login-status">{t.wait}</p></>}
 {error&&<p role="alert" className="login-alert">{error}</p>}
 <div className="onboard-actions">{step>0&&<button type="button" className="onboard-back" onClick={()=>advance(step-1)}>{t.back}</button>}<button className="button" type="submit">{step===3?t.send:step===4?t.verify:t.next}</button></div>
 </form></>:<div className="onboard-success" role="status"><div className="onboard-seal" aria-hidden="true"><svg viewBox="0 0 50 50"><path d="M10 25 L21 36 L41 14"/></svg></div><div className="onboard-confetti" aria-hidden="true">{Array.from({length:18},(_,i)=><i key={i} style={{left:((i*37)%100)+'%',animationDelay:(i%6)*.08+'s',background:['#3B82FF','#8B5CF6','#EC4899'][i%3]}}/>)}</div><h1 ref={heading} tabIndex={-1}>{t.done}</h1><p>{t.doneText}</p></div>}
 <a className="card-link" href={'/'+locale+'/login'}>{t.login}</a></section>;
}
