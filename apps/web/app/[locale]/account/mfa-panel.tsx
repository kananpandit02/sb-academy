'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {enrollStaffAuthenticator,verifyStaffAuthenticator,discardIncompleteAuthenticator} from './mfa-actions';
const copy={
 en:{title:'Secure your staff account',intro:'Use an authenticator app to protect your staff account.',start:'Set up authenticator',scan:'Scan this QR code with your authenticator app, or enter the setup key manually.',key:'Private setup key — never share it',code:'Six-digit authenticator code',verify:'Verify authenticator',retry:'Discard incomplete setup',error:'Unable to complete verification. Try again or contact the administrator.',done:'Authenticator verified. Staff portals remain closed.',pending:'Please wait…',existing:'Enter the code from your registered authenticator.',blocked:'Contact the administrator for secure MFA recovery.'},
 bn:{title:'স্টাফ অ্যাকাউন্ট সুরক্ষিত করুন',intro:'অথেন্টিকেটর অ্যাপ দিয়ে অ্যাকাউন্ট সুরক্ষিত করুন।',start:'অথেন্টিকেটর সেটআপ',scan:'QR কোড স্ক্যান করুন অথবা সেটআপ কী লিখুন।',key:'গোপন সেটআপ কী — শেয়ার করবেন না',code:'ছয় সংখ্যার অথেন্টিকেটর কোড',verify:'যাচাই করুন',retry:'অসম্পূর্ণ সেটআপ বাতিল করুন',error:'যাচাই সম্ভব হয়নি। আবার চেষ্টা করুন অথবা প্রশাসকের সঙ্গে যোগাযোগ করুন।',done:'অথেন্টিকেটর যাচাই হয়েছে। স্টাফ পোর্টাল এখনও বন্ধ।',pending:'অপেক্ষা করুন…',existing:'নিবন্ধিত অথেন্টিকেটরের কোড লিখুন।',blocked:'নিরাপদ MFA পুনরুদ্ধারের জন্য প্রশাসকের সঙ্গে যোগাযোগ করুন।'},
 hi:{title:'स्टाफ खाता सुरक्षित करें',intro:'ऑथेंटिकेटर ऐप से अपना खाता सुरक्षित करें।',start:'ऑथेंटिकेटर सेटअप',scan:'QR कोड स्कैन करें या सेटअप कुंजी दर्ज करें।',key:'गोपनीय सेटअप कुंजी — साझा न करें',code:'छह अंकों का ऑथेंटिकेटर कोड',verify:'सत्यापित करें',retry:'अधूरा सेटअप हटाएँ',error:'सत्यापन नहीं हुआ। फिर प्रयास करें या व्यवस्थापक से संपर्क करें।',done:'ऑथेंटिकेटर सत्यापित। स्टाफ पोर्टल अभी बंद हैं।',pending:'प्रतीक्षा करें…',existing:'पंजीकृत ऑथेंटिकेटर का कोड दर्ज करें।',blocked:'सुरक्षित MFA रिकवरी के लिए व्यवस्थापक से संपर्क करें।'}
};
type Factor={id:string;status:string;factor_type:string};
export default function MfaPanel({locale,factors,assured}:{locale:keyof typeof copy;factors:Factor[];assured:boolean}){
 const t=copy[locale],router=useRouter(),lock=useRef(false);
 const [setup,setSetup]=useState<{id:string;secret:string;qr:string}|null>(null),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const verified=factors.find(f=>f.factor_type==='totp'&&f.status==='verified'),incomplete=factors.find(f=>f.factor_type==='totp'&&f.status==='unverified'),id=setup?.id??verified?.id;
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await fn();}catch{setError(true);}finally{lock.current=false;setBusy(false);}}
 if(assured)return <p role="status">{t.done}</p>;
 return <section className="info-panel"><h2>{t.title}</h2><p>{t.intro}</p>
 {!id&&!incomplete&&factors.length===0&&<button className="button" disabled={busy} onClick={()=>run(async()=>{const result=await enrollStaffAuthenticator();if(result.ok)setSetup(result);else setError(true);})}>{t.start}</button>}
 {setup&&<><p>{t.scan}</p>{setup.qr.startsWith('data:image/svg+xml')&&<img alt="Authenticator QR" src={setup.qr} width={200} height={200} style={{background:'white',padding:8,maxWidth:'100%'}}/>}<p>{t.key}</p><code style={{overflowWrap:'anywhere',userSelect:'all'}}>{setup.secret}</code></>}
 {id&&<form className="auth-form" onSubmit={e=>{e.preventDefault();void run(async()=>{if(!await verifyStaffAuthenticator(id,code)){setError(true);return;}setSetup(null);setCode('');router.refresh();});}}>{!setup&&<p>{t.existing}</p>}<label>{t.code}<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,''))}/></label><button className="button" disabled={busy||code.length!==6}>{t.verify}</button></form>}
 {(setup||(!verified&&incomplete))&&<button className="onboard-back" disabled={busy} onClick={()=>run(async()=>{const target=setup?.id??incomplete?.id;if(!target||!await discardIncompleteAuthenticator(target)){setError(true);return;}setSetup(null);setCode('');router.refresh();})}>{t.retry}</button>}
 {!id&&!incomplete&&factors.length>0&&<p>{t.blocked}</p>}
 {busy&&<p role="status">{t.pending}</p>}{error&&<p role="alert" className="login-alert">{t.error}</p>}</section>;
}
