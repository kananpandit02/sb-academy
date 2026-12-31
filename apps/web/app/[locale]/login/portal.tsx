import type {ReactNode} from 'react';
import {locales,type Locale} from '@sb/i18n';
import {ArrowLeft,GraduationCap,ShieldCheck} from 'lucide-react';
import MathSky from '../../../components/math-globe';
import './portal.css';

const words={
 en:['Home','Language','Beyond the Blackboard.','Beyond Boundaries.','Student sign in','Admin sign in'],
 bn:['হোম','ভাষা','ব্ল্যাকবোর্ডের বাইরে।','সীমানা ছাড়িয়ে।','স্টুডেন্ট লগ ইন','অ্যাডমিন লগ ইন'],
 hi:['होम','भाषा','ब्लैकबोर्ड से आगे।','सीमाओं से परे।','छात्र साइन इन','एडमिन साइन इन']
};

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
