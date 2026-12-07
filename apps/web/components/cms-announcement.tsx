import type {Locale} from '@sb/i18n';
import {loadPublishedHomepage} from '../lib/cms/homepage-server';
import {visibleHomepageSections} from '../lib/cms/homepage-content';
import styles from './cms-homepage.module.css';
export default async function CmsAnnouncement({locale}:{locale:Locale}){
 const content=await loadPublishedHomepage(locale);
 if(!content)return null;
 const announcements=visibleHomepageSections(content).filter(s=>s.kind==='announcement');
 const label={en:'Academy announcements',bn:'অ্যাকাডেমির ঘোষণা',hi:'अकादमी की घोषणाएँ'}[locale];
 return announcements.length?<aside aria-label={label}>{announcements.map(s=><div key={s.id} id={'announcement-'+s.id} className={styles.announcement}><div><strong>{s.title}</strong><p>{s.description}</p></div>{s.ctaLabel&&s.ctaHref&&<a className="button" href={s.ctaHref}>{s.ctaLabel} <span aria-hidden="true">↗</span></a>}</div>)}</aside>:null;
}
