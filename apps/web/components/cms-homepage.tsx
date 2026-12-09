import {copy,type Locale} from '@sb/i18n';
import MathverseUniverse from './mathverse-universe';
import LearningPaths from './learning-paths';
import {visibleHomepageSections,type HomepageContent,type HomepageSection} from '../lib/cms/homepage-content';
import styles from './cms-homepage.module.css';

function Action({section}:{section:HomepageSection}){
 return section.ctaLabel&&section.ctaHref?<a className="button" href={section.ctaHref}>{section.ctaLabel} <span aria-hidden="true">↗</span></a>:null;
}
function QuickStart({locale}:{locale:Locale}){
 const t={
 en:{title:'Your next step starts here',items:[['Explore courses','Find your learning path'],['Live classes','Access your learning workspace'],['Practice & tests','Prepare and assess your understanding'],['My progress','View your learning workspace']]},
 bn:{title:'আপনার পরবর্তী পদক্ষেপ এখানেই',items:[['কোর্স দেখুন','আপনার শিক্ষার পথ খুঁজুন'],['লাইভ ক্লাস','শিক্ষার ওয়ার্কস্পেস খুলুন'],['অনুশীলন ও পরীক্ষা','প্রস্তুতি নিন ও মূল্যায়ন করুন'],['আমার অগ্রগতি','আপনার শিক্ষার ওয়ার্কস্পেস দেখুন']]},
 hi:{title:'आपका अगला कदम यहाँ से',items:[['पाठ्यक्रम देखें','अपना शिक्षण मार्ग खोजें'],['लाइव कक्षाएँ','अपना शिक्षण कार्यक्षेत्र खोलें'],['अभ्यास और परीक्षाएँ','तैयारी और मूल्यांकन करें'],['मेरी प्रगति','अपना शिक्षण कार्यक्षेत्र देखें']]}
 }[locale];
 const destinations=['courses','account','account','account'],icons=['∑','▷','✓','↗'];
 return <section className={styles.quickStart} aria-labelledby="quick-start-title"><h2 id="quick-start-title">{t.title}</h2><div className={styles.quickGrid}>{t.items.map(([title,description],i)=><a key={i} className={styles.quickCard} href={'/'+locale+'/'+destinations[i]}><span className={styles.quickIcon} aria-hidden="true">{icons[i]}</span><strong>{title}</strong><small>{description}</small></a>)}</div></section>;
}
export default function CmsHomepage({content,locale,now=new Date()}:{content:HomepageContent;locale:Locale;now?:Date}){
 const sections=visibleHomepageSections(content,now).filter(s=>s.kind!=='announcement');
 const firstHero=sections.find(s=>s.kind==='hero')?.id;
 const labels={en:{campaign:'Featured campaign',featured_courses:'Courses',test_series:'Test series',academic_vision:'Our academic vision',faq:'Frequently asked questions',founder:'Founder',developer:'Developer',announcement:'Announcement'},bn:{campaign:'বিশেষ অভিযান',featured_courses:'কোর্স',test_series:'টেস্ট সিরিজ',academic_vision:'আমাদের শিক্ষার লক্ষ্য',faq:'সাধারণ প্রশ্ন',founder:'প্রতিষ্ঠাতা',developer:'ডেভেলপার',announcement:'ঘোষণা'},hi:{campaign:'विशेष अभियान',featured_courses:'पाठ्यक्रम',test_series:'टेस्ट सीरीज़',academic_vision:'हमारा शैक्षणिक दृष्टिकोण',faq:'सामान्य प्रश्न',founder:'संस्थापक',developer:'डेवलपर',announcement:'घोषणा'}}[locale];
 return <main id="main" tabIndex={-1} className={styles.home}>
 {!firstHero&&<h1 className={styles.srOnly}>{copy[locale].title}</h1>}
 {sections.map(section=>{
  if(section.kind==='hero'){
   const Heading=section.id===firstHero?'h1':'h2';
   return <div key={section.id}><section className={styles.hero} id={section.id} aria-labelledby={section.id+'-title'}>
    <div className={styles.heroCopy}><p className={styles.eyebrow}>SΣB ACADEMY · MATHVERSE</p><Heading id={section.id+'-title'}>{section.title}</Heading><p className={styles.description}>{section.description}</p><div className={styles.actions}><Action section={section}/><a className={'button '+styles.secondary} href={'/'+locale+'/login'}>{{en:'Open your workspace',bn:'আপনার ওয়ার্কস্পেস খুলুন',hi:'अपना कार्यक्षेत्र खोलें'}[locale]}</a></div><p className={styles.languageLine}>English · বাংলা · हिन्दी</p></div>
    <MathverseUniverse locale={locale}/>
   </section>{section.id===firstHero&&<QuickStart locale={locale}/>}</div>;
  }
  if(section.kind==='learning_paths')return <section key={section.id} id={section.id} className={styles.section}><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><LearningPaths locale={locale}/><Action section={section}/></section>;
  return <section key={section.id} id={section.id} className={styles.section} data-kind={section.kind}><p className={styles.eyebrow}>{labels[section.kind]}</p><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><Action section={section}/></section>;
 })}
 </main>;
}
