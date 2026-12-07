'use client';
import {passwordChecks,passwordWithinLimit} from '../../../lib/auth/password-policy';
const copy={
 en:{title:'Password requirements',rules:['At least 8 characters','At least one uppercase letter (A–Z)','At least one lowercase letter (a–z)','At least one number (0–9)','At least one special character (e.g. @ # $ !)'],limit:'Maximum 72 UTF-8 bytes.',match:'Passwords match',mismatch:'Passwords do not match',yes:'Satisfied',no:'Not satisfied',tip:'Use a longer, unique password whenever possible.'},
 bn:{title:'পাসওয়ার্ডের শর্ত',rules:['কমপক্ষে ৮ অক্ষর','অন্তত একটি বড় হাতের ইংরেজি অক্ষর (A–Z)','অন্তত একটি ছোট হাতের ইংরেজি অক্ষর (a–z)','অন্তত একটি সংখ্যা (0–9)','অন্তত একটি বিশেষ চিহ্ন (যেমন @ # $ !)'],limit:'সর্বোচ্চ ৭২ UTF-8 বাইট।',match:'পাসওয়ার্ড দুটি মিলেছে',mismatch:'পাসওয়ার্ড দুটি মেলেনি',yes:'পূর্ণ হয়েছে',no:'পূর্ণ হয়নি',tip:'সম্ভব হলে দীর্ঘ ও অনন্য পাসওয়ার্ড ব্যবহার করুন।'},
 hi:{title:'पासवर्ड की आवश्यकताएँ',rules:['कम से कम 8 अक्षर','कम से कम एक बड़ा अंग्रेज़ी अक्षर (A–Z)','कम से कम एक छोटा अंग्रेज़ी अक्षर (a–z)','कम से कम एक अंक (0–9)','कम से कम एक विशेष चिह्न (जैसे @ # $ !)'],limit:'अधिकतम 72 UTF-8 बाइट।',match:'पासवर्ड मेल खाते हैं',mismatch:'पासवर्ड मेल नहीं खाते',yes:'पूरा हुआ',no:'पूरा नहीं हुआ',tip:'जहाँ संभव हो लंबा और अनूठा पासवर्ड रखें।'}
} as const;
export function PasswordRules({locale,password}:{locale:keyof typeof copy;password:string}){
 const t=copy[locale],checks=passwordChecks(password),count=checks.filter(Boolean).length;
 return <div style={{border:'1px solid currentColor',borderRadius:12,padding:12,fontSize:13}}><strong>{t.title} · {count}/5</strong><progress max={5} value={count} aria-label={t.title}/><ul style={{listStyle:'none',padding:0,margin:'8px 0'}}>{t.rules.map((rule,i)=><li key={rule} style={{display:'flex',gap:8,alignItems:'center',margin:'6px 0'}}><span aria-label={checks[i]?t.yes:t.no} style={{color:checks[i]?'#16a34a':password?'#dc2626':'inherit',fontWeight:700}}>{checks[i]?'✓':password?'×':'○'}</span><span>{rule}</span></li>)}</ul>{!passwordWithinLimit(password)&&<p role="alert">{t.limit}</p>}<small>{t.tip}</small></div>;
}
export function PasswordMatch({locale,password,confirm}:{locale:keyof typeof copy;password:string;confirm:string}){
 const t=copy[locale];if(!confirm)return null;
 return <p role="status" style={{fontSize:13,margin:0,color:password===confirm?'#16a34a':'#dc2626'}}>{password===confirm?'✓ '+t.match:'× '+t.mismatch}</p>;
}
