import {copy,type Locale} from '@sb/i18n';
import {ArrowUpRight,Download,GraduationCap,BookOpen,ClipboardList,Wallet,CircleUserRound,House,Menu,Bell} from 'lucide-react';
import {catalog} from '../lib/v1/student-server';
import MathverseUniverse from './mathverse-universe';
import LearningPaths from './learning-paths';
import {visibleHomepageSections,type HomepageContent,type HomepageSection} from '../lib/cms/homepage-content';
import styles from './cms-homepage.module.css';

function Action({section}:{section:HomepageSection}){
 return section.ctaLabel&&section.ctaHref?<a className="button" href={section.ctaHref}>{section.ctaLabel} <span aria-hidden="true">↗</span></a>:null;
}
export default async function CmsHomepage({content,locale,now=new Date()}:{content:HomepageContent;locale:Locale;now?:Date}){
 const {home,apk}=await catalog();
 const student='/'+locale+'/student';
 const words={en:['Open student app','Download APK','Test series','Free tests','Paid series','Explore the Mathverse','All'],bn:['স্টুডেন্ট অ্যাপ খুলুন','APK ডাউনলোড','টেস্ট সিরিজ','ফ্রি পরীক্ষা','পেইড সিরিজ','ম্যাথভার্স দেখুন','সব'],hi:['छात्र ऐप खोलें','APK डाउनलोड करें','टेस्ट सीरीज़','मुफ़्त टेस्ट','सशुल्क सीरीज़','मैथवर्स देखें','सभी']}[locale];
 const sample=home.series.find(s=>s.access_type==='free')??home.series[0];
 const count=home.tests.filter(t=>t.series_id===sample?.id).length;
 const sections=visibleHomepageSections(content,now).filter(s=>s.kind!=='announcement');
 const firstHero=sections.find(s=>s.kind==='hero')?.id;
 const labels={en:{campaign:'Featured campaign',featured_courses:'Courses',test_series:'Test series',academic_vision:'Our academic vision',faq:'Frequently asked questions',founder:'Founder',developer:'Developer',announcement:'Announcement'},bn:{campaign:'বিশেষ অভিযান',featured_courses:'কোর্স',test_series:'টেস্ট সিরিজ',academic_vision:'আমাদের শিক্ষার লক্ষ্য',faq:'সাধারণ প্রশ্ন',founder:'প্রতিষ্ঠাতা',developer:'ডেভেলপার',announcement:'ঘোষণা'},hi:{campaign:'विशेष अभियान',featured_courses:'पाठ्यक्रम',test_series:'टेस्ट सीरीज़',academic_vision:'हमारा शैक्षणिक दृष्टिकोण',faq:'सामान्य प्रश्न',founder:'संस्थापक',developer:'डेवलपर',announcement:'घोषणा'}}[locale];
 return <main id="main" className={styles.home}>
 {!firstHero&&<a className="aurora-cta" href={student}>{words[0]}</a>}
 {!firstHero&&<h1 className={styles.srOnly}>{copy[locale].title}</h1>}
 {sections.map(section=>{
  if(section.kind==='hero'){
   const Heading=section.id===firstHero?'h1':'h2';
   return <section className={styles.hero} id={section.id} key={section.id} aria-labelledby={section.id+'-title'}>
    <div className={styles.heroCopy}><p className={styles.eyebrow}>SΣB ACADEMY · MATHVERSE</p><Heading id={section.id+'-title'}>{section.title}</Heading><p className={styles.description}>{section.description}</p><div className={styles.actions}>
     <a className="aurora-cta" href={student}><GraduationCap size={20}/>{words[0]}<ArrowUpRight size={17}/></a>
     {apk&&<a className="aurora-cta outline" href={apk}><Download size={18}/>{words[1]}</a>}
    </div><div className="aurora-extra"><Action section={section}/></div></div>
    <a href={student} className="aurora-demo" aria-label={words[0]}>
     <div className="demo-device">
      <div className="demo-line"><Menu size={18}/><img alt="" width={30} src="/brand/sb-aurora.svg"/><strong>SΣB Academy</strong><Bell size={18}/></div>
      <div className="demo-banner"><small>SΣB ACADEMY</small><b>{words[2]}</b><span>{home.categories.slice(0,3).join(' • ')}</span></div>
      <div className="demo-tabs"><b>{words[3]}</b><span>{words[4]}</span></div>
      {sample&&<div className="demo-series"><div className="demo-line"><small>{sample.category_name}</small><em>{sample.access_type==='free'?'FREE':'₹'+sample.price_inr}</em></div>
       <b>{sample.title}</b><span>{sample.duration_minutes} min · {count} {locale==='bn'?'পরীক্ষা':locale==='hi'?'टेस्ट':count===1?'test':'tests'}</span>
       <div className="demo-line">{words[0]} <ArrowUpRight size={17}/></div></div>}
      <div className="demo-line demo-foot"><House/><ClipboardList/><Wallet/><CircleUserRound/></div>
     </div>
    </a>
   </section>;
  }
  if(section.kind==='test_series')return <section key={section.id} id={section.id} className={styles.section}>
   <p className={styles.eyebrow}>{words[2]}</p><h2>{section.title}</h2>
   {home.series.length?<div className="aurora-list">{home.series.slice(0,6).map(s=><a key={s.id} href={student+'?series='+s.id}>
    <BookOpen/><strong>{s.title}</strong><span>{s.category_name} · {s.duration_minutes} min</span><b>{s.access_type==='paid'?'₹'+s.price_inr:words[3]} ↗</b></a>)}</div>:<p>{section.description}</p>}<Action section={section}/></section>;
  if(section.kind==='learning_paths')return <section key={section.id} id={section.id} className={styles.section}><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><LearningPaths locale={locale}/><Action section={section}/></section>;
  return <section key={section.id} id={section.id} className={styles.section} data-kind={section.kind}><p className={styles.eyebrow}>{labels[section.kind]}</p><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><Action section={section}/></section>;
 })}
 <section className={styles.section}><h2>{words[5]}</h2><MathverseUniverse locale={locale}/></section>
 </main>;
}
