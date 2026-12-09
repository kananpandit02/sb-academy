import 'server-only';
import {certificatesEnabled} from '../../../lib/learning/certificate-release-gate';
import {type Locale} from '@sb/i18n';
import CmsStudio from './cms-studio';
import StudentAccountOversight from './student-account-oversight';
import AcademyActivity from './academy-activity';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {advancedQuestionEnabled} from '../../../lib/learning/advanced-question-release-gate';
import {testSeriesEnabled} from '../../../lib/learning/test-series-release-gate';
import {advancedExamEnabled} from '../../../lib/learning/advanced-exam-release-gate';
import {advancedGradingEnabled} from '../../../lib/learning/advanced-grading-release-gate';
import {advancedResultsEnabled,advancedRankingsEnabled} from '../../../lib/learning/advanced-results-release-gate';
import {homepageCmsEnabled} from '../../../lib/cms/homepage-server';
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

const operationsCopy = {
 en:{memberships:'Authorized workspace directory',primary:'Primary account workspace',selected:'Current workspace',noMemberships:'Workspace directory unavailable',diagnostics:'System diagnostics',database:'Authenticated database connection',session:'Authentication assurance',configuration:'Release capabilities',enabled:'Enabled',disabled:'Disabled',courses:'Published course catalog',empty:'No published courses are visible to this account.',unavailable:'Catalog unavailable',scope:'Read-only configuration diagnostics, not a health check or proof of operational readiness. No credentials or environment values are exposed.'},
 bn:{memberships:'অনুমোদিত ওয়ার্কস্পেস তালিকা',primary:'প্রধান অ্যাকাউন্ট ওয়ার্কস্পেস',selected:'বর্তমান ওয়ার্কস্পেস',noMemberships:'ওয়ার্কস্পেস তালিকা অনুপলব্ধ',diagnostics:'সিস্টেম ডায়াগনস্টিকস',database:'প্রমাণীকৃত ডেটাবেস সংযোগ',session:'প্রমাণীকরণ যাচাই',configuration:'রিলিজ সক্ষমতা',enabled:'চালু',disabled:'বন্ধ',courses:'প্রকাশিত কোর্স তালিকা',empty:'এই অ্যাকাউন্টে কোনো প্রকাশিত কোর্স দৃশ্যমান নয়।',unavailable:'তালিকা অনুপলব্ধ',scope:'শুধুমাত্র পাঠযোগ্য তথ্য। কোনো গোপন তথ্য প্রকাশ করা হয় না।'},
 hi:{memberships:'अधिकृत कार्यक्षेत्र सूची',primary:'प्राथमिक खाता कार्यक्षेत्र',selected:'वर्तमान कार्यक्षेत्र',noMemberships:'कार्यक्षेत्र सूची अनुपलब्ध',diagnostics:'सिस्टम निदान',database:'प्रमाणित डेटाबेस कनेक्शन',session:'प्रमाणीकरण आश्वासन',configuration:'रिलीज़ क्षमताएँ',enabled:'सक्षम',disabled:'अक्षम',courses:'प्रकाशित पाठ्यक्रम सूची',empty:'इस खाते को कोई प्रकाशित पाठ्यक्रम दिखाई नहीं देता।',unavailable:'सूची अनुपलब्ध',scope:'केवल पढ़ने योग्य निदान। कोई गोपनीय मान प्रदर्शित नहीं किए जाते।'},
};

export default async function OperationsWorkspace({locale, role}: {locale: Locale; role: Role}) {
 const account = await privilegedAccount([role]);
 if (!account) return null;
 const t = copy[locale];
 const title = t.roles[role];
 const ops = operationsCopy[locale];
 const memberships=role==='super_admin'?await discoverWorkspaces():null;
 const catalog=role==='admin'?await account.client.from('courses').select('id,title',{count:'exact'}).eq('status','published').order('title').limit(25):null;
 const capabilities=role==='developer'?[['Device management',deviceManagementEnabled()],['Question bank',advancedQuestionEnabled()],['Test series',testSeriesEnabled()],['Examinations',advancedExamEnabled()],['Grading',advancedGradingEnabled()],['Results',advancedResultsEnabled()],['Rankings',advancedRankingsEnabled()],['Homepage CMS',homepageCmsEnabled()]] as const:[];
 const detail={en:{heading:'Workspace scope',admin:'Published course information. Content editing remains unavailable until its production security gate passes.',developer:'Account-level database connectivity and MFA status. No infrastructure credentials are exposed.',super_admin:'Your assigned workspace memberships. Role changes remain restricted to authorized backend administration.',security:'Account & security'},bn:{heading:'ওয়ার্কস্পেসের পরিধি',admin:'প্রকাশিত কোর্সের তথ্য। নিরাপত্তা যাচাই না হওয়া পর্যন্ত কনটেন্ট সম্পাদনা বন্ধ।',developer:'অ্যাকাউন্টের ডেটাবেস সংযোগ ও MFA অবস্থা। গোপন তথ্য প্রকাশ করা হয় না।',super_admin:'আপনার নির্ধারিত ওয়ার্কস্পেস। ভূমিকা পরিবর্তন অনুমোদিত প্রশাসনের জন্য সীমিত।',security:'অ্যাকাউন্ট ও নিরাপত্তা'},hi:{heading:'कार्यक्षेत्र का दायरा',admin:'प्रकाशित पाठ्यक्रम की जानकारी। सुरक्षा सत्यापन तक सामग्री संपादन बंद है।',developer:'खाते का डेटाबेस कनेक्शन और MFA स्थिति। गोपनीय क्रेडेंशियल प्रदर्शित नहीं होते।',super_admin:'आपके आवंटित कार्यक्षेत्र। भूमिका परिवर्तन अधिकृत प्रशासन तक सीमित है।',security:'खाता एवं सुरक्षा'}}[locale];
 let metrics: {label: string; value: string | number}[];
 if (role === 'super_admin') {
  metrics = [{label:t.rolesAssigned, value:memberships?.membershipReady ? memberships.available.length : t.unavailable}];
 } else if (role === 'admin') {
  metrics = [{label:t.courses, value:catalog?.count ?? t.unavailable}];
 } else {
  metrics = [{label:t.data, value:t.connected}, {label:t.auth, value:t.verified}];
 }
 return <section className="student-workspace" aria-label={title}>
  <header className="info-panel"><h2>{title}</h2>
   <div className="student-metrics">{metrics.map(({label,value}) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
  </header>
  <section className="info-panel"><h2>{detail.heading}</h2><p>{detail[role]}</p><a className="card-link" href="#workspace-security">{detail.security} ↗</a></section>
  {role==='super_admin'&&<section id="operations-memberships" className="info-panel"><h3>{ops.memberships}</h3>{memberships?.membershipReady?<><p>{ops.primary}: {memberships.current}</p><p>{ops.selected}: {role}</p><ul>{memberships.available.map(value=><li key={value}>{value}</li>)}</ul></>:<p role="status">{ops.noMemberships}</p>}</section>}
  {role==='admin'&&<section id="operations-catalog" className="info-panel"><h3>{ops.courses}</h3>{!catalog||catalog.error?<p role="status">{ops.unavailable}</p>:catalog.data?.length?<><ul>{catalog.data.map(course=><li key={course.id}>{course.title}</li>)}</ul><p className="note">{catalog.data.length}/25</p></>:<p>{ops.empty}</p>}</section>}
  {role==='developer'&&<section id="operations-diagnostics" className="info-panel"><h3>{ops.diagnostics}</h3><p>{ops.scope}</p><h4>{ops.configuration}</h4><dl>{capabilities.map(([name,enabled])=><div key={name}><dt>{name}</dt><dd>{enabled?ops.enabled:ops.disabled}</dd></div>)}</dl></section>}
  {(role === 'admin' || role === 'super_admin') && <>
   {deviceManagementEnabled()&&<>
    <AcademyActivity locale={locale}/>
    <StudentAccountOversight locale={locale} certificateReview={role==='super_admin'&&certificatesEnabled()}/>
   </>}
   <CmsStudio locale={locale}/>
  </>}
 </section>;
}
