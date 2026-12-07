import Link from 'next/link';
import {copy,type Locale} from '@sb/i18n';
import {publicCopy} from './public-copy';
export const pathIds=['school','university','exams'] as const;
export function getPaths(locale:Locale){const t=copy[locale];return [{id:'school',title:t.school,description:t.schoolDesc,symbol:'√'},{id:'university',title:t.university,description:t.universityDesc,symbol:'∫'},{id:'exams',title:t.exams,description:t.examsDesc,symbol:'Σ'}];}
export default function LearningPaths({locale}:{locale:Locale}){return <div className="cards">{getPaths(locale).map((item,i)=><article key={item.id} className="course"><div className="course-head"><span>{String(i+1).padStart(2,'0')}</span><span aria-hidden="true">{item.symbol}</span></div><h3>{item.title}</h3><p>{item.description}</p><Link className="card-link" href={'/'+locale+'/courses/'+item.id}>{publicCopy[locale].detail} <span aria-hidden="true">↗</span></Link></article>)}</div>;}
