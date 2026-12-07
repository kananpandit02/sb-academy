import 'server-only';
import type {currentAccount} from '../../../lib/auth/server';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const labels={en:{title:'My profile',name:'Display name',email:'Verified email',role:'Account type',student:'Student',active:'Active',status:'Account status',unset:'Not set'},bn:{title:'আমার প্রোফাইল',name:'প্রদর্শিত নাম',email:'যাচাইকৃত ইমেল',role:'অ্যাকাউন্টের ধরন',student:'শিক্ষার্থী',active:'সক্রিয়',status:'অ্যাকাউন্টের অবস্থা',unset:'নির্ধারিত নয়'},hi:{title:'मेरी प्रोफ़ाइल',name:'प्रदर्शित नाम',email:'सत्यापित ईमेल',role:'खाते का प्रकार',student:'विद्यार्थी',active:'सक्रिय',status:'खाते की स्थिति',unset:'निर्धारित नहीं'}} as const;
export default function StudentProfile({account,locale}:{account:Account;locale:keyof typeof labels}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=labels[locale];
 return <section id="student-profile" className="info-panel"><h2>{t.title}</h2><dl className="student-profile-fields">{[[t.name,account.profile.display_name||t.unset],[t.email,account.user.email??t.unset],[t.role,t.student],[t.status,t.active]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></section>;
}
