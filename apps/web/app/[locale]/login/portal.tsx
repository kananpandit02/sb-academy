import type {ReactNode} from 'react';
import {locales,type Locale} from '@sb/i18n';
import {ArrowLeft,GraduationCap,ShieldCheck} from 'lucide-react';
import './portal.css';

const words={
 en:['Home','Language','Beyond the Blackboard.','Beyond Boundaries.','Student sign in','Admin sign in'],
 bn:['হোম','ভাষা','ব্ল্যাকবোর্ডের বাইরে।','সীমানা ছাড়িয়ে।','স্টুডেন্ট লগ ইন','অ্যাডমিন লগ ইন'],
 hi:['होम','भाषा','ब्लैकबोर्ड से आगे।','सीमाओं से परे।','छात्र साइन इन','एडमिन साइन इन']
};

function MathSky(){
 return <svg className="math-sky" viewBox="0 0 480 280" aria-hidden="true">
  <defs>
   <radialGradient id="sphere" cx=".28" cy=".2" r=".84">
    <stop stopColor="#589cff"/><stop offset=".46" stopColor="#6a4de2"/><stop offset=".8" stopColor="#322462"/><stop offset="1" stopColor="#c94caa"/>
   </radialGradient>
   <linearGradient id="arc"><stop stopColor="#64d9fe"/><stop offset=".5" stopColor="#d3c1ff"/><stop offset="1" stopColor="#ff78c8"/></linearGradient>
  </defs>
  <g transform="translate(240 140) rotate(-18)" fill="none" stroke="url(#arc)">
   <ellipse rx="209" ry="61" opacity=".55"/>
   <ellipse rx="189" ry="98" strokeDasharray="3 8" opacity=".55"/>
   <circle r="102" fill="url(#sphere)"/>
   <g stroke="white" opacity=".25">
    {[22,46,71,91].map(x=><ellipse key={x} rx={x} ry="102"/>)}
    {[-84,-58,-30,0,30,58,84].map(y=><path key={y} d={`M ${-Math.sqrt(10404-y*y)} ${y} Q 0 ${y+25} ${Math.sqrt(10404-y*y)} ${y}`}/>)}
   </g>
   <path d="M-209 0A209 61 0 0 0 209 0" strokeWidth="2"/>
   <circle cx="-179" cy="31" r="6" fill="#87eaff"/><circle cx="182" cy="30" r="7" fill="#ff88cc"/>
  </g>
  <g fill="#ece5ff" fontFamily="Georgia,serif" fontStyle="italic">
   <text x="50" y="81" fontSize="30">π</text><text x="388" y="213" fontSize="28">√x</text>
   <text x="334" y="37" fontSize="19">f(x)</text><text x="103" y="262" fontSize="21">∞</text>
  </g>
 </svg>
}

export default function Portal({locale,admin=false,children}:{locale:Locale;admin?:boolean;children:ReactNode}){
 const w=words[locale],path=admin?'/admin-v1/login':'/login';
 const Icon=admin?ShieldCheck:GraduationCap;
 return <main id="main" className="sb-portal">
  <header>
   <a href={'/'+locale}><ArrowLeft size={17}/>{w[0]}</a>
   <nav aria-label={w[1]}>{locales.map(l=><a key={l} lang={l} href={'/'+l+path} aria-current={locale===l?'page':undefined}>{{en:'EN',bn:'বাংলা',hi:'हिन्दी'}[l]}</a>)}</nav>
  </header>
  <div className="portal-stage">
   <aside><MathSky/><p>{w[2]}<br/><strong>{w[3]}</strong></p></aside>
   <section className="portal-card">
    <div className="portal-brand"><img src="/brand/sb-aurora.svg" alt="" width="52" height="52"/>SΣB Academy</div>
    <h1><Icon size={30}/>{w[admin?5:4]}</h1>
    {children}
   </section>
  </div>
 </main>;
}
