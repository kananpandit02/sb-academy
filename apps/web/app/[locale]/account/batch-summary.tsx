import 'server-only';
import type {privilegedAccount} from '../../../lib/auth/privileged-access';
import BatchStudents from './batch-students';
import BatchEditor from './batch-editor';
type Account=NonNullable<Awaited<ReturnType<typeof privilegedAccount>>>;
const labels={en:{occupied:'Enrolled seats',remaining:'Available seats',unlimited:'Unlimited',error:'Enrollment statistics unavailable.'},bn:{occupied:'ভর্তি আসন',remaining:'খালি আসন',unlimited:'সীমাহীন',error:'ভর্তির পরিসংখ্যান উপলব্ধ নয়।'},hi:{occupied:'नामांकित सीटें',remaining:'उपलब्ध सीटें',unlimited:'असीमित',error:'नामांकन आँकड़े उपलब्ध नहीं हैं।'}} as const;
export default async function BatchSummary({account,locale,batch,editable}:{account:Account;locale:keyof typeof labels;batch:{id:string;title:string;capacity:number|null};editable:boolean}){
 if(process.env.NODE_ENV==='production'||process.env.BATCH_MANAGEMENT_PILOT!=='true')return null;
 const t=labels[locale],{data,error}=await account.client.rpc('educator_batch_summary',{p_batch:batch.id});
 const r=Array.isArray(data)?data[0]:null;
 if(error||!r||!Number.isSafeInteger(r.occupied)||r.occupied<0)return <p role="status">{t.error}</p>;
 return <><p>{t.occupied}: {r.occupied} · {t.remaining}: {r.remaining===null?t.unlimited:r.remaining}</p>{r.capacity>0&&<progress aria-label={t.occupied} max={r.capacity} value={Math.min(r.occupied,r.capacity)}/>}<BatchStudents batch={batch.id} locale={locale}/>{editable&&<BatchEditor key={batch.title+':'+batch.capacity} locale={locale} batch={batch}/>}</>;
}
