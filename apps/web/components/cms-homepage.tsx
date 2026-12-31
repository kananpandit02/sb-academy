import {locales,type Locale} from '@sb/i18n';
import {Download,ArrowUpRight,GraduationCap,ShieldCheck} from 'lucide-react';
import {catalog} from '../lib/v1/student-server';
import {currentAccount} from '../lib/auth/server';
import {visibleHomepageSections,type HomepageContent} from '../lib/cms/homepage-content';
import MathSky from './math-globe';
import styles from './cms-homepage.module.css';

const labels={
 en:['Open student app','Download APK','Admin sign in','Language','My account','Courses'],
 bn:['স্টুডেন্ট অ্যাপ খুলুন','APK ডাউনলোড','অ্যাডমিন লগ ইন','ভাষা','আমার অ্যাকাউন্ট','কোর্স'],
 hi:['छात्र ऐप खोलें','APK डाउनलोड करें','एडमिन साइन इन','भाषा','मेरा खाता','कोर्स']
};

export default async function CmsHomepage({content,locale,now=new Date()}:{content:HomepageContent;locale:Locale;now?:Date}){
 const [{apk},account]=await Promise.all([catalog(),currentAccount().catch(()=>null)]);
 const hero=visibleHomepageSections(content,now).find(s=>s.kind==='hero');
 const t=labels[locale],root='/'+locale;
 return <main id="main" className={styles.home+' sb-home'}>
  <header>
   <a className={styles.logo} href={root}><img src="/brand/sb-aurora.svg" alt="" width={44} height={44}/>SΣB Academy</a>
   <nav aria-label={t[3]}>{locales.map(l=><a key={l} lang={l} aria-current={l===locale?'page':undefined} href={'/'+l}>{{en:'EN',bn:'বাংলা',hi:'हिन्दी'}[l]}</a>)}</nav>
  </header>
  <section className={styles.hero}>
   <div>
    <h1>{hero?.title||'SΣB Academy'}</h1>
    {hero?.description&&<p>{hero.description}</p>}
    <div className={styles.actions}>
     <a className="aurora-cta" href={root+'/student'}><GraduationCap size={21}/>{t[0]}<ArrowUpRight size={17}/></a>
     {apk&&<a className="aurora-cta outline" href={apk}><Download size={18}/>{t[1]}</a>}
    </div>
   </div>
   <div className={styles.globe}><MathSky/></div>
  </section>
  <footer>
   <a href={root+'/courses'}>{t[5]} ↗</a>
   <a href={root+(account?'/account':'/admin-v1/login')}><ShieldCheck size={16}/>{account?t[4]:t[2]}</a>
  </footer>
 </main>;
}
