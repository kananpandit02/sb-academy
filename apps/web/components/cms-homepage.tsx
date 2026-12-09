import {copy,type Locale} from '@sb/i18n';
import MathverseUniverse from './mathverse-universe';
import LearningPaths from './learning-paths';
import {visibleHomepageSections,type HomepageContent,type HomepageSection} from '../lib/cms/homepage-content';
import styles from './cms-homepage.module.css';

function Action({section}:{section:HomepageSection}){
 return section.ctaLabel&&section.ctaHref?<a className="button" href={section.ctaHref}>{section.ctaLabel} <span aria-hidden="true">↗</span></a>:null;
}
export default function CmsHomepage({content,locale,now=new Date()}:{content:HomepageContent;locale:Locale;now?:Date}){
 const sections=visibleHomepageSections(content,now).filter(s=>s.kind!=='announcement');
 const firstHero=sections.find(s=>s.kind==='hero')?.id;
 const labels={en:{campaign:'Featured campaign',featured_courses:'Courses',test_series:'Test series',academic_vision:'Our academic vision',faq:'Frequently asked questions',founder:'Founder',developer:'Developer',announcement:'Announcement'},bn:{campaign:'বিশেষ অভিযান',featured_courses:'কোর্স',test_series:'টেস্ট সিরিজ',academic_vision:'আমাদের শিক্ষার লক্ষ্য',faq:'সাধারণ প্রশ্ন',founder:'প্রতিষ্ঠাতা',developer:'ডেভেলপার',announcement:'ঘোষণা'},hi:{campaign:'विशेष अभियान',featured_courses:'पाठ्यक्रम',test_series:'टेस्ट सीरीज़',academic_vision:'हमारा शैक्षणिक दृष्टिकोण',faq:'सामान्य प्रश्न',founder:'संस्थापक',developer:'डेवलपर',announcement:'घोषणा'}}[locale];
 return <main id="main" className={styles.home}>
 {!firstHero&&<h1 className={styles.srOnly}>{copy[locale].title}</h1>}
 {sections.map(section=>{
  if(section.kind==='hero'){
   const Heading=section.id===firstHero?'h1':'h2';
   return <section className={styles.hero} id={section.id} key={section.id} aria-labelledby={section.id+'-title'}>
    <div className={styles.heroCopy}><p className={styles.eyebrow}>SΣB ACADEMY · MATHVERSE</p><Heading id={section.id+'-title'}>{section.title}</Heading><p className={styles.description}>{section.description}</p><div className={styles.actions}><Action section={section}/><a className={'button '+styles.secondary} href={'/'+locale+'/login'}>{{en:'Open your workspace',bn:'আপনার ওয়ার্কস্পেস খুলুন',hi:'अपना कार्यक्षेत्र खोलें'}[locale]}</a></div></div>
    <MathverseUniverse locale={locale}/>
   </section>;
  }
  if(section.kind==='learning_paths')return <section key={section.id} id={section.id} className={styles.section}><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><LearningPaths locale={locale}/><Action section={section}/></section>;
  return <section key={section.id} id={section.id} className={styles.section} data-kind={section.kind}><p className={styles.eyebrow}>{labels[section.kind]}</p><h2>{section.title}</h2><p className={styles.description}>{section.description}</p><Action section={section}/></section>;
 })}
 </main>;
}
