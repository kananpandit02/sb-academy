'use client';
import ActionButton from '../../../components/action-button';
import {useState,useRef,useEffect} from 'react';
import {useRouter} from 'next/navigation';
import type {FormEvent} from 'react';
import TurnstileWidget,{siteKey} from '../login/turnstile';
import {pilotStartRegistration,pilotConfirmRegistration} from '../../../lib/auth/pilot-actions';
import {productionStartRegistration,productionConfirmRegistration,productionResendRegistration} from '../../../lib/auth/production-actions';
import {labels} from './copy';
import {PasswordRules,PasswordMatch} from './password-rules';
import {passwordValid,PASSWORD_MIN,PASSWORD_MAX} from '../../../lib/auth/password-policy';
type Locale=keyof typeof labels;
const levels=['school','ug','pg','exam','other'];
export default function Wizard({locale,pilot=false,production=false,policyVersions=null}:{locale:Locale;pilot?:boolean;production?:boolean;policyVersions?:{terms:string;privacy:string}|null}){
 const real=pilot||production;
 const t=labels[locale], [step,setStep]=useState(0),[level,setLevel]=useState('school'),[values,setValues]=useState<Record<string,string>>({language:locale}),[goals,setGoals]=useState<number[]>([]),[error,setError]=useState('');
 const [challenge,setChallenge]=useState(''),[busy,setBusy]=useState(false),[widget,setWidget]=useState(0);
 const [captcha,setCaptcha]=useState('');
 const [issuedAt,setIssuedAt]=useState(0),[clock,setClock]=useState(0);
 const [resendOpen,setResendOpen]=useState(false);
 const elapsed=Math.max(0,Math.floor((clock-issuedAt)/1000));
 const cooldown=Math.max(0,60-elapsed),expiry=Math.max(0,300-elapsed);
 const resendCopy={en:['Request another code','Send new code','Code expires in','Code expired. Request another code.'],bn:['আরেকটি কোড অনুরোধ করুন','নতুন কোড পাঠান','কোডের মেয়াদ বাকি','কোডের মেয়াদ শেষ। নতুন কোড অনুরোধ করুন।'],hi:['दूसरा कोड माँगें','नया कोड भेजें','कोड की शेष अवधि','कोड समाप्त। नया कोड माँगें।']}[locale];
 useEffect(()=>{if(!production||step!==4)return;const timer=window.setInterval(()=>setClock(Date.now()),1000);return ()=>window.clearInterval(timer);},[production,step]);
 function resetClock(){const now=Date.now();setIssuedAt(now);setClock(now);}
 async function resend(){
  if(!production||busy||!resendOpen||!captcha||!challenge||cooldown>0)return;
  setBusy(true);setError('');
  try{
   const result=await productionResendRegistration(values.email,challenge,captcha);
   if(!result.ok){setError(t.invalid);return;}
   setChallenge(result.challengeId);setValues(v=>({...v,code:''}));resetClock();setResendOpen(false);
  }catch{setError(t.invalid);}finally{setBusy(false);setCaptcha('');setWidget(v=>v+1);}
 }

 const [visible,setVisible]=useState({password:false,confirm:false});
 const visibility={en:['Show','Hide'],bn:['দেখুন','লুকান'],hi:['दिखाएँ','छिपाएँ']}[locale];
 function passwordField(key:'password'|'confirm',label:string){
 return <div className="password-field"><label>{label}<input type={visible[key]?'text':'password'} required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" value={values[key]??''} onChange={e=>put(key,e.target.value)}/></label><button type="button" className="password-toggle" aria-label={visibility[visible[key]?1:0]+' '+label} aria-pressed={visible[key]} onClick={()=>setVisible(v=>({...v,[key]:!v[key]}))}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible[key]&&<path d="m3 3 18 18"/>}</svg></button></div>;
 }
 const heading=useRef<HTMLHeadingElement>(null);
 const router=useRouter();
 const [verified,setVerified]=useState(false);
 const dashboard='/'+locale+'/account';
 const welcome={en:{title:'Welcome to SΣB Academy!',body:'Your email is verified and your student account is active.',go:'Go to my dashboard',redirect:'Opening your dashboard in five seconds…'},bn:{title:'SΣB Academy-তে স্বাগতম!',body:'আপনার ইমেল যাচাই হয়েছে এবং শিক্ষার্থী অ্যাকাউন্ট সক্রিয়।',go:'আমার ড্যাশবোর্ডে যান',redirect:'পাঁচ সেকেন্ডের মধ্যে ড্যাশবোর্ড খুলবে…'},hi:{title:'SΣB Academy में आपका स्वागत है!',body:'आपका ईमेल सत्यापित है और छात्र खाता सक्रिय है।',go:'मेरे डैशबोर्ड पर जाएँ',redirect:'पाँच सेकंड में डैशबोर्ड खुलेगा…'}}[locale];
 useEffect(()=>{
  if(!real||!verified||step!==5)return;
  const timeout=window.setTimeout(()=>router.replace(dashboard),5000);
  return ()=>window.clearTimeout(timeout);
 },[real,verified,step,router,dashboard]);
 const put=(key:string,value:string)=>setValues(v=>({...v,[key]:value}));
 function advance(n:number){setVisible({password:false,confirm:false});setError('');setStep(n);requestAnimationFrame(()=>heading.current?.focus());}
 async function next(e:FormEvent<HTMLFormElement>){
 e.preventDefault();if(busy)return;
 if(step===3 && siteKey&&!captcha){setError(t.invalid);return;}
 if(step===3 && !passwordValid(values.password??'')){setError(t.invalid);return;}
 if(step===3 && values.password!==values.confirm){setError(t.mismatch);return;}
 if(production&&step===3&&!policyVersions){setError(t.invalid);return;}
 if(real&&step===3){setBusy(true);try{const result=await (production?productionStartRegistration:pilotStartRegistration)({...values,level,goals:goals.map(i=>['concept','marks','exam','advanced','skills'][i]),consent:values.consent==='yes',marketing:values.marketing==='yes',...(production&&policyVersions?{termsVersion:policyVersions.terms,privacyVersion:policyVersions.privacy}:{})},captcha);if(!result.ok){setError(t.invalid);return;}setChallenge(result.challengeId);resetClock();setValues(v=>({...v,password:'',confirm:''}));advance(4);}catch{setError(t.invalid);}finally{setBusy(false);setCaptcha('');setWidget(v=>v+1);}return;}
 if(real&&step===4){if(production&&expiry===0){setError(resendCopy[3]);return;}setBusy(true);try{if(!await (production?productionConfirmRegistration:pilotConfirmRegistration)(values.email,challenge,values.code)){setError(t.invalid);return;}setValues({});setChallenge('');setVerified(true);advance(5);}catch{setError(t.invalid);}finally{setBusy(false);}return;}
 if(step===4 && values.code!=='123456'){setError(t.invalid);return;}
 if(step===3)setValues(v=>({...v,password:'',confirm:''}));
 if(step===4)setValues({});
 advance(step+1);
 }
 function field(key:string,label:string,type='text',required=true,maxLength=160){return <label>{label}<input type={type} value={values[key]??''} onChange={e=>put(key,e.target.value)} required={required} maxLength={maxLength} autoComplete="off" {...(type==='date'?{max:new Date().toISOString().slice(0,10),min:'1900-01-01'}:{})}/></label>;}
 return <section className="login-card onboarding-card enrollment-panel"><p className="login-status" role="status">{production?{en:'Use your real email address to receive a verification code.',bn:'যাচাই কোড পেতে আপনার আসল ইমেল ব্যবহার করুন।',hi:'सत्यापन कोड पाने के लिए अपना वास्तविक ईमेल उपयोग करें।'}[locale]:real?{en:'Local integration test only. Use an isolated test account.',bn:'শুধু স্থানীয় পরীক্ষা। পরীক্ষামূলক অ্যাকাউন্ট ব্যবহার করুন।',hi:'केवल स्थानीय परीक्षण। परीक्षण खाते का उपयोग करें।'}[locale]:t.notice}</p>
 {step<5?<><ol className="onboard-steps" aria-label={t.steps.join(', ')}>{t.steps.map((s,i)=><li key={s} aria-current={step===i?'step':undefined} data-complete={i<step}><span>{i<step?'✓':i+1}</span>{s}</li>)}</ol><progress max={5} value={step+1} aria-label={t.steps[step]}/>
 <p className="enrollment-step-label">{{en:"STEP",bn:"ধাপ",hi:"चरण"}[locale]} {step+1} / 5</p><h1 ref={heading} tabIndex={-1}>{t.titles[step]}</h1>
 <form className="auth-form enrollment-form" aria-busy={busy} onSubmit={next} autoComplete="off">
 {step===0&&<>{field('name',t.name,'text',true,100)}{field('dob',t.dob,'date')}<label>{t.mobile}<input type="tel" pattern="[+][1-9][0-9]{7,14}" placeholder="+919876543210" required value={values.mobile??''} onChange={e=>put('mobile',e.target.value)}/></label>{field('email',t.email,'email',true,254)}</>}
 {step===1&&<><fieldset className="onboard-options"><legend>{t.level}</legend>{levels.map((v,i)=><label key={v} className="onboard-choice"><input type="radio" name="level" checked={level===v} onChange={()=>setLevel(v)}/>{t.levels[i]}</label>)}</fieldset>{level==='school'&&<>{field('year',t.year)}{field('board',t.board)}</>}{(level==='ug'||level==='pg')&&<>{field('degree',t.degree)}{field('board',t.board)}{field('year',t.year)}</>}{level==='exam'&&field('exam',t.exam)}{field('institution',t.institution,'text',false)}</>}
 {step===2&&<><label>{t.language}<select value={values.language} onChange={e=>put('language',e.target.value)}><option value="en">English</option><option value="bn">বাংলা</option><option value="hi">हिन्दी</option></select></label><fieldset className="onboard-options"><legend>{t.goal}</legend>{t.goals.map((g,i)=><label className="onboard-choice" key={g}><input type="checkbox" checked={goals.includes(i)} onChange={e=>setGoals(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/>{g}</label>)}</fieldset><label>{t.format}<select value={values.format??'all'} onChange={e=>put('format',e.target.value)}>{['live','recorded','practice','all'].map((v,i)=><option value={v} key={v}>{t.formats[i]}</option>)}</select></label></>}
 {step===3&&<>{passwordField('password',t.password)}<PasswordRules locale={locale} password={values.password??''}/>{passwordField('confirm',t.confirm)}<PasswordMatch locale={locale} password={values.password??''} confirm={values.confirm??''}/><label className="onboard-choice"><input type="checkbox" required checked={values.consent==='yes'} onChange={e=>put('consent',e.target.checked?'yes':'no')}/>{production&&policyVersions?({en:'I accept the published Terms and Privacy Policy',bn:'প্রকাশিত শর্তাবলী ও গোপনীয়তা নীতি গ্রহণ করছি',hi:'प्रकाशित नियम और गोपनीयता नीति स्वीकार करता हूँ'}[locale]+' ('+policyVersions.terms+' / '+policyVersions.privacy+')'):t.consent}</label><label className="onboard-choice"><input type="checkbox" checked={values.marketing==='yes'} onChange={e=>put('marketing',e.target.checked?'yes':'no')}/>{t.marketing}</label><p className="note">{t.minor}</p><TurnstileWidget key={widget} locale={locale} onToken={setCaptcha}/></>}
 {step===4&&<><div className="enrollment-mail" aria-hidden="true"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m2 6 10 7L22 6"/></svg></div><label>{real?{en:'Email verification code',bn:'ইমেল যাচাই কোড',hi:'ईमेल सत्यापन कोड'}[locale]:t.code}<input className="enrollment-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={values.code??''} onChange={e=>put('code',e.target.value)}/></label>{production?<div className="enrollment-countdown" data-urgent={expiry<=30}><div className="enrollment-countdown-row"><span>{expiry>0?resendCopy[2]:resendCopy[3]}</span><strong role="timer" aria-live="off">{String(Math.floor(expiry/60)).padStart(2,'0')}:{String(expiry%60).padStart(2,'0')}</strong></div><progress max={300} value={expiry} aria-label={resendCopy[2]}/>{expiry===0&&<span role="status" className="sr-only">{resendCopy[3]}</span>}</div>:<p className="login-status">{real?{en:'Code expires in five minutes.',bn:'কোড পাঁচ মিনিটে মেয়াদ শেষ হবে।',hi:'कोड पाँच मिनट में समाप्त होगा।'}[locale]:t.wait}</p>}{production&&<><button type="button" className="onboard-back" disabled={busy||cooldown>0} onClick={()=>{setResendOpen(true);setCaptcha('');setWidget(v=>v+1);}}>{resendCopy[0]}{cooldown>0?' ('+String(Math.floor(cooldown/60)).padStart(2,'0')+':'+String(cooldown%60).padStart(2,'0')+')':''}</button>{resendOpen&&<><TurnstileWidget key={widget} locale={locale} onToken={setCaptcha}/><button type="button" className="button" disabled={busy||!captcha||cooldown>0} onClick={resend}>{resendCopy[1]}</button></>}</>}</>}
 {error&&<p role="alert" className="login-alert">{error}</p>}
 <div className="onboard-actions">{step>0&&!(real&&step===4)&&<button type="button" className="onboard-back" disabled={busy} onClick={()=>advance(step-1)}>{t.back}</button>}<ActionButton className="button" type="submit" busy={busy} pendingLabel={({en:['Sending verification code…','Verifying email…'],bn:['যাচাই কোড পাঠানো হচ্ছে…','ইমেল যাচাই হচ্ছে…'],hi:['सत्यापन कोड भेज रहे हैं…','ईमेल सत्यापित हो रहा है…']}[locale][step===4?1:0])} disabled={(production&&step===4&&(expiry===0||busy))||(step===3&&(!passwordValid(values.password??'')||values.password!==values.confirm||values.consent!=='yes'||Boolean((real||siteKey)&&!captcha)))}>{real&&step>=3?({en:['Send verification code','Verify email'],bn:['যাচাই কোড পাঠান','ইমেল যাচাই করুন'],hi:['सत्यापन कोड भेजें','ईमेल सत्यापित करें']}[locale][step-3]):step===3?t.send:step===4?t.verify:t.next}</ActionButton></div>
 </form></>:<div className="onboard-success" role="status"><div className="onboard-seal" aria-hidden="true"><svg viewBox="0 0 50 50"><path d="M10 25 L21 36 L41 14"/></svg></div><div className="onboard-confetti" aria-hidden="true">{Array.from({length:18},(_,i)=><i key={i} style={{left:((i*37)%100)+'%',animationDelay:(i%6)*.08+'s',background:['#095746','#217C65','#F5DFA7'][i%3]}}/>)}</div><h1 ref={heading} tabIndex={-1}>{real&&verified?welcome.title:t.done}</h1><p>{real&&verified?welcome.body:t.doneText}</p>{real&&verified&&<><a className="button" href={dashboard}>{welcome.go}</a><p>{welcome.redirect}</p></>}</div>}
 {!(real&&verified&&step===5)&&<a className="card-link" href={'/'+locale+'/login'}>{t.login}</a>}<div className="executive-security"><strong>{{en:"Secure account access",bn:"নিরাপদ অ্যাকাউন্ট অ্যাক্সেস",hi:"सुरक्षित खाता पहुँच"}[locale]}</strong><p>{{en:"We use authentication and privacy controls to help protect your account.",bn:"আপনার অ্যাকাউন্ট সুরক্ষায় আমরা যাচাইকরণ ও গোপনীয়তা নিয়ন্ত্রণ ব্যবহার করি।",hi:"हम आपके खाते की सुरक्षा में मदद के लिए प्रमाणीकरण और गोपनीयता नियंत्रण का उपयोग करते हैं।"}[locale]}</p></div></section>;
}
