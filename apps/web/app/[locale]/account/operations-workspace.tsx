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
 let metrics: {label: string; value: string | number}[];
 if (role === 'super_admin') {
  const workspaces = await discoverWorkspaces();
  metrics = [{label:t.rolesAssigned, value:workspaces?.membershipReady ? workspaces.available.length : t.unavailable}];
 } else if (role === 'admin') {
  const courses = await account.client.from('courses').select('id', {count:'exact', head:true}).eq('status', 'published');
  metrics = [{label:t.courses, value:courses.count ?? t.unavailable}];
 } else {
  const connection = await account.client.from('profiles').select('id').eq('id', account.user.id).single();
  metrics = [{label:t.data, value:connection.data ? t.connected : t.unavailable}, {label:t.auth, value:t.verified}];
 }
 return <section className="student-workspace" aria-label={title}>
  <header className="info-panel"><h2>{title}</h2>
   <div className="student-metrics">{metrics.map(({label,value}) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
  </header>
  {(role === 'admin' || role === 'super_admin') && <CmsStudio locale={locale}/>}
 </section>;
}
