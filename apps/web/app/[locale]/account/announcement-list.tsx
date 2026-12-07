import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Announcements','No announcements yet.','Announcements temporarily unavailable.'],bn:['ঘোষণা','এখনও কোনো ঘোষণা নেই।','ঘোষণা সাময়িকভাবে উপলব্ধ নয়।'],hi:['घोषणाएँ','अभी कोई घोषणा नहीं।','घोषणाएँ अस्थायी रूप से उपलब्ध नहीं हैं।']};
export default async function AnnouncementList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale],{data,error}=await account.client.from('batch_announcements').select('id,title,body,created_at,batches(title)').order('created_at',{ascending:false}).limit(50);
 const format=new Intl.DateTimeFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[2]}</p>:!data?.length?<p>{t[1]}</p>:<div style={{display:'grid',gap:16}}>{data.map(n=><article key={n.id} style={{border:'1px solid var(--line)',borderRadius:12,padding:16,minWidth:0}}><small className="note">{format.format(new Date(n.created_at))} IST · {(Array.isArray(n.batches)?n.batches[0]?.title:(n.batches as {title?:string}|null)?.title)??''}</small><h3 style={{overflowWrap:'anywhere'}}>{n.title}</h3><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{n.body}</p></article>)}</div>}</section>;
}
