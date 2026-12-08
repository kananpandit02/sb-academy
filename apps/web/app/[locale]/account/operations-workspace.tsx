import 'server-only';
import {type Locale} from '@sb/i18n';
import CmsStudio from './cms-studio';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {discoverWorkspaces} from '../../../lib/auth/workspace-memberships';

type Role = 'admin' | 'developer' | 'super_admin';

const copy = {
 en: {
  roles:{admin:'Academy Control Center', developer:'Developer Console', super_admin:'Super Admin Portal'},
  courses:'Published courses', rolesAssigned:'Your authorized workspaces', auth:'Authentication',
  data:'Academy database', connected:'Connected', unavailable:'Unavailable', verified:'MFA verified',
 },
 bn: {
  roles:{admin:'একাডেমি নিয়ন্ত্রণ কেন্দ্র', developer:'ডেভেলপার কনসোল', super_admin:'সুপার অ্যাডমিন পোর্টাল'},
  courses:'প্রকাশিত কোর্স', rolesAssigned:'আপনার অনুমোদিত ওয়ার্কস্পেস', auth:'প্রমাণীকরণ',
  data:'একাডেমির ডেটাবেস', connected:'সংযুক্ত', unavailable:'অনুপলব্ধ', verified:'MFA যাচাই হয়েছে',
 },
 hi: {
  roles:{admin:'अकादमी नियंत्रण केंद्र', developer:'डेवलपर कंसोल', super_admin:'सुपर एडमिन पोर्टल'},
  courses:'प्रकाशित पाठ्यक्रम', rolesAssigned:'आपके अधिकृत कार्यक्षेत्र', auth:'प्रमाणीकरण',
  data:'अकादमी डेटाबेस', connected:'कनेक्टेड', unavailable:'अनुपलब्ध', verified:'MFA सत्यापित',
 },
};

export default async function OperationsWorkspace({locale, role}: {locale: Locale; role: Role}) {
 const account = await privilegedAccount([role]);
 if (!account) return null;
 const t = copy[locale];
 const title = t.roles[role];
 const detail={en:{heading:'Workspace scope',admin:'Published course information. Content editing remains unavailable until its production security gate passes.',developer:'Account-level database connectivity and MFA status. No infrastructure credentials are exposed.',super_admin:'Your assigned workspace memberships. Role changes remain restricted to authorized backend administration.',security:'Account & security'},bn:{heading:'ওয়ার্কস্পেসের পরিধি',admin:'প্রকাশিত কোর্সের তথ্য। নিরাপত্তা যাচাই না হওয়া পর্যন্ত কনটেন্ট সম্পাদনা বন্ধ।',developer:'অ্যাকাউন্টের ডেটাবেস সংযোগ ও MFA অবস্থা। গোপন তথ্য প্রকাশ করা হয় না।',super_admin:'আপনার নির্ধারিত ওয়ার্কস্পেস। ভূমিকা পরিবর্তন অনুমোদিত প্রশাসনের জন্য সীমিত।',security:'অ্যাকাউন্ট ও নিরাপত্তা'},hi:{heading:'कार्यक्षेत्र का दायरा',admin:'प्रकाशित पाठ्यक्रम की जानकारी। सुरक्षा सत्यापन तक सामग्री संपादन बंद है।',developer:'खाते का डेटाबेस कनेक्शन और MFA स्थिति। गोपनीय क्रेडेंशियल प्रदर्शित नहीं होते।',super_admin:'आपके आवंटित कार्यक्षेत्र। भूमिका परिवर्तन अधिकृत प्रशासन तक सीमित है।',security:'खाता एवं सुरक्षा'}}[locale];
 let metrics: {label: string; value: string | number}[];
 if (role === 'super_admin') {
  const workspaces = await discoverWorkspaces();
  metrics = [{label:t.rolesAssigned, value:workspaces?.membershipReady ? workspaces.available.length : t.unavailable}];
 } else if (role === 'admin') {
  const courses = await account.client.from('courses').select('id', {count:'exact', head:true}).eq('status', 'published');
  metrics = [{label:t.courses, value:courses.count ?? t.unavailable}];
 } else {
  const probe=await account.client.from('profiles').select('id').eq('id',account.user.id).maybeSingle();
  metrics = [{label:t.data, value:!probe.error&&probe.data?t.connected:t.unavailable}, {label:t.auth, value:t.verified}];
 }
 return <section className="student-workspace" aria-label={title}>
  <header className="info-panel"><h2>{title}</h2>
   <div className="student-metrics">{metrics.map(({label,value}) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
  </header>
  <section className="info-panel"><h2>{detail.heading}</h2><p>{detail[role]}</p><a className="card-link" href="#workspace-security">{detail.security} ↗</a></section>
  {(role === 'admin' || role === 'super_admin') && <CmsStudio locale={locale}/>}
 </section>;
}
