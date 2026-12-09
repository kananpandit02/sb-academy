import 'server-only';
import AnnouncementFeed from './announcement-feed';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Announcements','No announcements yet.','Announcements temporarily unavailable.'],bn:['ঘোষণা','এখনও কোনো ঘোষণা নেই।','ঘোষণা সাময়িকভাবে উপলব্ধ নয়।'],hi:['घोषणाएँ','अभी कोई घोषणा नहीं।','घोषणाएँ अस्थायी रूप से उपलब्ध नहीं हैं।']};
export default async function AnnouncementList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale],{data,error}=await account.client.from('batch_announcements').select('id,title,body,created_at,batches(title)').order('created_at',{ascending:false}).limit(50);
 const hero={en:'Stay informed. Stay ahead.',bn:'খবর রাখুন। এগিয়ে থাকুন।',hi:'सूचित रहें। आगे रहें।'}[locale];
 return <section className="info-panel academy-connect"><header className="discovery-banner"><p className="eyebrow">SΣB ACADEMY · {t[0]}</p><h2>{hero}</h2></header><h3>{t[0]}</h3>{error?<p role="alert">{t[2]}</p>:!data?.length?<p>{t[1]}</p>:<AnnouncementFeed locale={locale} items={data.map(n=>({id:n.id,title:n.title,body:n.body,created_at:n.created_at,batch:(Array.isArray(n.batches)?n.batches[0]?.title:(n.batches as {title?:string}|null)?.title)??''}))}/>}</section>;
}
