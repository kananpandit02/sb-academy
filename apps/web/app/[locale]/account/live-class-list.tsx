import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={en:['Upcoming live classes','No upcoming classes.','Join class','Class schedule unavailable.'],bn:['আসন্ন লাইভ ক্লাস','কোনো আসন্ন ক্লাস নেই।','ক্লাসে যোগ দিন','ক্লাসের সময়সূচি উপলব্ধ নয়।'],hi:['आगामी लाइव कक्षाएँ','कोई आगामी कक्षा नहीं।','कक्षा में शामिल हों','कक्षा समय-सारणी उपलब्ध नहीं है।']};
export default async function LiveClassList({locale,account}:{locale:keyof typeof copy;account:Account}){
 const t=copy[locale];
 const {data,error}=await account.client.from('live_classes').select('id,title,starts_at,ends_at,meet_url').gte('ends_at',new Date().toISOString()).order('starts_at').limit(50);
 const format=new Intl.DateTimeFormat(locale==='en'?'en-IN':locale==='bn'?'bn-IN':'hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 return <section className="info-panel"><h2>{t[0]}</h2>{error?<p role="alert">{t[3]}</p>:!data?.length?<p>{t[1]}</p>:<ul>{data.map(c=><li key={c.id} style={{marginBlock:12}}><strong>{c.title}</strong><p>{format.format(new Date(c.starts_at))} – {format.format(new Date(c.ends_at))} IST</p>{/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(c.meet_url)&&<a className="button" href={c.meet_url} target="_blank" rel="noopener noreferrer">{t[2]}</a>}</li>)}</ul>}</section>;
}
