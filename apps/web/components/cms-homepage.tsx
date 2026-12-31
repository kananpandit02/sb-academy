import {locales,type Locale} from '@sb/i18n';
import {Download,ArrowUpRight,GraduationCap,ShieldCheck} from 'lucide-react';
import {catalog} from '../lib/v1/student-server';
import {currentAccount} from '../lib/auth/server';
import {ANDROID_APK_URL,WEB_STUDENT_APP_ENABLED} from '../lib/feature-flags';
import {visibleHomepageSections,type HomepageContent} from '../lib/cms/homepage-content';
import MathSky from './math-globe';
import styles from './cms-homepage.module.css';

const labels={
 en:['Open student app','Download Android App','Admin sign in','Language','Admin Control Center'],
 bn:['স্টুডেন্ট অ্যাপ খুলুন','Android অ্যাপ ডাউনলোড করুন','অ্যাডমিন লগ ইন','ভাষা','অ্যাডমিন কন্ট্রোল সেন্টার'],
 hi:['छात्र ऐप खोलें','Android ऐप डाउनलोड करें','एडमिन साइन इन','भाषा','एडमिन कंट्रोल सेंटर']
};

export default async function CmsHomepage({content,locale,now=new Date()}:{content:HomepageContent;locale:Locale;now?:Date}){
 const [{apk},account]=await Promise.all([catalog(),currentAccount().catch(()=>null)]);
 const hero=visibleHomepageSections(content,now).find(s=>s.kind==='hero');
 const t=labels[locale],root='/'+locale;
 const apkHref=apk||ANDROID_APK_URL;
 const isStaff=account&&['admin','super_admin'].includes(account.profile.role);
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
     {WEB_STUDENT_APP_ENABLED&&<a className="aurora-cta" href={root+'/student'}><GraduationCap size={21}/>{t[0]}<ArrowUpRight size={17}/></a>}
     <a className={WEB_STUDENT_APP_ENABLED?'aurora-cta outline':'aurora-cta'} href={apkHref}><Download size={20}/>{t[1]}</a>
    </div>
   </div>
   <div className={styles.globe}><MathSky/></div>
  </section>
  <footer>
   <a href={root+(isStaff?'/admin-v1':'/admin-v1/login')}><ShieldCheck size={16}/>{isStaff?t[4]:t[2]}</a>
  </footer>
 </main>;
}
