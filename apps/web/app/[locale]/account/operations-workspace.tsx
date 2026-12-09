import 'server-only';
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
 const adminUi={en:{hero:'Manage with confidence.',tools:'Administration tools',students:'Student accounts',activity:'Academy activity',cms:'Website CMS',support:'Help & Support',admissions:'Admissions',educators:'Educator directory',batches:'Batch management',announcements:'Announcements',unavailable:'Not available in this workspace yet.',gated:'Unavailable until the existing release gate is enabled.',supportNote:'Ticket and contact services are not connected.'},bn:{hero:'আত্মবিশ্বাসের সঙ্গে পরিচালনা করুন।',tools:'প্রশাসনিক উপকরণ',students:'শিক্ষার্থীর অ্যাকাউন্ট',activity:'একাডেমির কার্যকলাপ',cms:'ওয়েবসাইট সিএমএস',support:'সহায়তা ও সমর্থন',admissions:'ভর্তি',educators:'শিক্ষক তালিকা',batches:'ব্যাচ পরিচালনা',announcements:'ঘোষণা',unavailable:'এই ওয়ার্কস্পেসে এখনও উপলব্ধ নয়।',gated:'বিদ্যমান রিলিজ গেট চালু না হওয়া পর্যন্ত উপলব্ধ নয়।',supportNote:'টিকিট ও যোগাযোগ পরিষেবা সংযুক্ত নয়।'},hi:{hero:'आत्मविश्वास से प्रबंधन करें।',tools:'प्रशासन उपकरण',students:'विद्यार्थी खाते',activity:'अकादमी गतिविधि',cms:'वेबसाइट सीएमएस',support:'सहायता एवं समर्थन',admissions:'प्रवेश',educators:'शिक्षक निर्देशिका',batches:'बैच प्रबंधन',announcements:'घोषणाएँ',unavailable:'इस कार्यक्षेत्र में अभी उपलब्ध नहीं है।',gated:'मौजूदा रिलीज़ गेट सक्षम होने तक अनुपलब्ध।',supportNote:'टिकट और संपर्क सेवाएँ जुड़ी नहीं हैं।'}}[locale];
 const adminLinks=[['operations-catalog',t.courses,'▤'],['admin-students',adminUi.students,'◎'],['admin-activity',adminUi.activity,'◉'],['admin-cms',adminUi.cms,'▦'],['admin-support',adminUi.support,'?']];
 const executive={en:{hero:'Lead with clarity.',tools:'Governance tools',readiness:'Release readiness',evidence:'Live release verification is not connected. Review the official release tracker for verified evidence.',roles:'Role administration',restricted:'Role changes remain restricted to authorized backend administration.'},bn:{hero:'স্বচ্ছতার সঙ্গে নেতৃত্ব দিন।',tools:'পরিচালনার উপকরণ',readiness:'রিলিজ প্রস্তুতি',evidence:'লাইভ রিলিজ যাচাই সংযুক্ত নয়। যাচাইকৃত তথ্যের জন্য অফিসিয়াল রিলিজ ট্র্যাকার দেখুন।',roles:'ভূমিকা পরিচালনা',restricted:'ভূমিকা পরিবর্তন অনুমোদিত ব্যাকএন্ড প্রশাসনের জন্য সীমিত।'},hi:{hero:'स्पष्टता के साथ नेतृत्व करें।',tools:'शासन उपकरण',readiness:'रिलीज़ की तैयारी',evidence:'लाइव रिलीज़ सत्यापन जुड़ा नहीं है। सत्यापित जानकारी के लिए आधिकारिक रिलीज़ ट्रैकर देखें।',roles:'भूमिका प्रशासन',restricted:'भूमिका परिवर्तन अधिकृत बैकएंड प्रशासन तक सीमित हैं।'}}[locale];
 const executiveLinks=[['operations-memberships',ops.memberships,'▦'],['executive-students',adminUi.students,'◎'],['executive-activity',adminUi.activity,'◉'],['executive-cms',adminUi.cms,'▤'],['workspace-security',detail.security,'◇'],['executive-readiness',executive.readiness,'✓'],['executive-support',adminUi.support,'?']];
 const roleNames={en:{super_admin:'Super Admin',developer:'Developer',admin:'Administrator',educator:'Educator',student:'Student'},bn:{super_admin:'সুপার অ্যাডমিন',developer:'ডেভেলপার',admin:'অ্যাডমিন',educator:'শিক্ষক',student:'শিক্ষার্থী'},hi:{super_admin:'सुपर एडमिन',developer:'डेवलपर',admin:'प्रशासक',educator:'शिक्षक',student:'विद्यार्थी'}}[locale];
 const engineering={en:{hero:'Build. Secure. Evolve.',tools:'Engineering tools',database:'Database access',databaseNote:'Authorized account access confirmed. Live database health and performance monitoring are not connected.',ci:'CI & deployment',logs:'System logs',infra:'Infrastructure metrics',notLinked:'Not connected — monitoring only planned.',flags:'Configuration flags, not proof of production readiness.'},bn:{hero:'তৈরি করুন। সুরক্ষিত রাখুন। উন্নত করুন।',tools:'প্রযুক্তির উপকরণ',database:'ডেটাবেস অ্যাক্সেস',databaseNote:'অনুমোদিত অ্যাকাউন্ট অ্যাক্সেস নিশ্চিত। লাইভ ডেটাবেস স্বাস্থ্য ও কর্মক্ষমতা পর্যবেক্ষণ সংযুক্ত নয়।',ci:'সিআই ও ডিপ্লয়মেন্ট',logs:'সিস্টেম লগ',infra:'অবকাঠামোর মেট্রিক্স',notLinked:'সংযুক্ত নয় — পর্যবেক্ষণ পরিকল্পিত।',flags:'কনফিগারেশন ফ্ল্যাগ, উৎপাদন প্রস্তুতির প্রমাণ নয়।'},hi:{hero:'बनाएँ। सुरक्षित रखें। विकसित करें।',tools:'इंजीनियरिंग उपकरण',database:'डेटाबेस पहुँच',databaseNote:'अधिकृत खाते की पहुँच सत्यापित है। लाइव डेटाबेस स्वास्थ्य और प्रदर्शन निगरानी जुड़ी नहीं है।',ci:'सीआई और डिप्लॉयमेंट',logs:'सिस्टम लॉग',infra:'इन्फ्रास्ट्रक्चर मेट्रिक्स',notLinked:'जुड़ा नहीं है — निगरानी केवल नियोजित है।',flags:'कॉन्फ़िगरेशन फ्लैग, प्रोडक्शन तैयारी का प्रमाण नहीं।'}}[locale];
 const engineeringLinks=[['operations-diagnostics',ops.diagnostics,'◉'],['developer-database',engineering.database,'▤'],['developer-capabilities',ops.configuration,'▦'],['workspace-security',detail.security,'◇'],['developer-monitoring',engineering.ci,'↗'],['developer-logs',engineering.logs,'≡'],['developer-support',adminUi.support,'?']];
 let metrics: {label: string; value: string | number}[];
 if (role === 'super_admin') {
  metrics = [{label:t.rolesAssigned, value:memberships?.membershipReady ? memberships.available.length : t.unavailable},{label:t.auth,value:t.verified}];
 } else if (role === 'admin') {
  metrics = [{label:t.courses, value:catalog&&!catalog.error?catalog.count??t.unavailable:t.unavailable}];
 } else {
  metrics = [{label:t.data, value:engineering.database}, {label:t.auth, value:t.verified}];
 }
 return <section className={role==='admin'?"student-workspace learning-command-centre admin-control-centre":role==='super_admin'?"student-workspace learning-command-centre executive-command-centre":"student-workspace learning-command-centre engineering-command-centre"} aria-label={title}>
  {role==='admin'&&<header className="student-hero admin-hero"><div><p className="eyebrow">SΣB ACADEMY · {title}</p><h2>{adminUi.hero}</h2><p>{detail.admin}</p><a className="student-hero-action" href="#operations-catalog">{t.courses} →</a></div><svg className="student-hero-art" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="12" y="12" width="76" height="76" rx="12"/><path d="M26 35h48M26 50h48M26 65h48"/><circle cx="38" cy="35" r="5" fill="currentColor"/><circle cx="63" cy="50" r="5" fill="currentColor"/><circle cx="45" cy="65" r="5" fill="currentColor"/></svg></header>}
  {role==='super_admin'&&<header className="student-hero executive-hero"><div><p className="eyebrow">SΣB ACADEMY · {title}</p><h2>{executive.hero}</h2><p>{detail.super_admin}</p><a className="student-hero-action" href="#operations-memberships">{ops.memberships} →</a></div><svg className="student-hero-art" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M50 8L84 22v28c0 20-17 34-34 42C33 84 16 70 16 50V22z"/><path d="M33 49l12 12 23-25"/></svg></header>}
  {role==='developer'&&<header className="student-hero engineering-hero"><div><p className="eyebrow">SΣB ENGINEERING · {title}</p><h2>{engineering.hero}</h2><p>{detail.developer}</p><a className="student-hero-action" href="#operations-diagnostics">{ops.diagnostics} →</a></div><svg className="student-hero-art" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3"><rect x="8" y="15" width="84" height="70" rx="10"/><path d="M23 39l13 12-13 12M46 63h29M8 29h84"/></svg></header>}
  <header className="info-panel"><h2>{title}</h2>
   <div className="student-metrics">{metrics.map(({label,value}) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
  </header>
  {role==='admin'&&<section className="info-panel student-tools"><h2>{adminUi.tools}</h2><nav className="student-resource-nav student-tool-grid" aria-label={adminUi.tools}>{adminLinks.map(([id,label,symbol])=><a key={id} href={'#'+id}><span className="student-tool-symbol" aria-hidden="true">{symbol}</span><span>{label}</span><span className="student-tool-arrow" aria-hidden="true">↗</span></a>)}</nav><div className="admin-unavailable-grid">{[adminUi.admissions,adminUi.educators,adminUi.batches,adminUi.announcements].map(label=><article key={label}><h3>{label}</h3><p className="note">{adminUi.unavailable}</p></article>)}</div></section>}
  {role==='super_admin'&&<section className="info-panel student-tools"><h2>{executive.tools}</h2><nav className="student-resource-nav student-tool-grid" aria-label={executive.tools}>{executiveLinks.map(([id,label,symbol])=><a key={id} href={'#'+id}><span className="student-tool-symbol" aria-hidden="true">{symbol}</span><span>{label}</span><span className="student-tool-arrow" aria-hidden="true">↗</span></a>)}</nav></section>}
  {role==='developer'&&<section className="info-panel student-tools"><h2>{engineering.tools}</h2><nav className="student-resource-nav student-tool-grid" aria-label={engineering.tools}>{engineeringLinks.map(([id,label,symbol])=><a key={id} href={'#'+id}><span className="student-tool-symbol" aria-hidden="true">{symbol}</span><span>{label}</span><span className="student-tool-arrow" aria-hidden="true">↗</span></a>)}</nav></section>}
  <section className="info-panel"><h2>{detail.heading}</h2><p>{detail[role]}</p><a className="card-link" href="#workspace-security">{detail.security} ↗</a></section>
  {role==='super_admin'&&<section id="operations-memberships" className="info-panel"><h3>{ops.memberships}</h3>{memberships?.membershipReady?<><p>{ops.primary}: {memberships.current}</p><p>{ops.selected}: {role}</p><ul className="executive-memberships">{memberships.available.map(value=><li key={value}>{roleNames[value]??value}{value===role&&<span className="note">{ops.selected}</span>}</li>)}</ul></>:<p role="status">{ops.noMemberships}</p>}</section>}
  {role==='admin'&&<section id="operations-catalog" className="info-panel"><h3>{ops.courses}</h3>{!catalog||catalog.error?<p role="status">{ops.unavailable}</p>:catalog.data?.length?<><ul>{catalog.data.map(course=><li key={course.id}>{course.title}</li>)}</ul><p className="note">{catalog.data.length}/25</p></>:<p>{ops.empty}</p>}</section>}
  {role==='developer'&&<section id="operations-diagnostics" className="info-panel"><h3>{ops.diagnostics}</h3><p>{ops.scope}</p><div id="developer-database"><h4>{engineering.database}</h4><p>{engineering.databaseNote}</p></div><div id="developer-capabilities"><h4>{ops.configuration}</h4><p className="note">{engineering.flags}</p><dl className="engineering-flags">{capabilities.map(([name,enabled])=><div key={name}><dt>{name}</dt><dd data-enabled={enabled}>{enabled?ops.enabled:ops.disabled}</dd></div>)}</dl></div></section>}
  {role==='developer'&&<><section id="developer-monitoring" className="info-panel"><h2>{engineering.ci}</h2><p>{engineering.notLinked}</p></section><section id="developer-logs" className="info-panel"><h2>{engineering.logs}</h2><p>{engineering.notLinked}</p><h3>{engineering.infra}</h3><p>{engineering.notLinked}</p></section><section id="developer-support" className="info-panel"><header className="support-hero"><h2>{adminUi.support}</h2></header><p className="support-notice">{adminUi.supportNote}</p></section></>}
  {role==='admin'&&<>
   <div id="admin-students">{deviceManagementEnabled()?<StudentAccountOversight locale={locale}/>:<section className="info-panel"><h2>{adminUi.students}</h2><p>{adminUi.gated}</p></section>}</div>
   <div id="admin-activity">{deviceManagementEnabled()?<AcademyActivity locale={locale}/>:<section className="info-panel"><h2>{adminUi.activity}</h2><p>{adminUi.gated}</p></section>}</div>
   <div id="admin-cms">{homepageCmsEnabled()?<CmsStudio locale={locale}/>:<section className="info-panel"><h2>{adminUi.cms}</h2><p>{adminUi.gated}</p></section>}</div>
   <section id="admin-support" className="info-panel"><header className="support-hero"><h2>{adminUi.support}</h2></header><p className="support-notice">{adminUi.supportNote}</p></section>
  </>}
  {role==='super_admin'&&<>
   <div id="executive-students">{deviceManagementEnabled()?<StudentAccountOversight locale={locale}/>:<section className="info-panel"><h2>{adminUi.students}</h2><p>{adminUi.gated}</p></section>}</div>
   <div id="executive-activity">{deviceManagementEnabled()?<AcademyActivity locale={locale}/>:<section className="info-panel"><h2>{adminUi.activity}</h2><p>{adminUi.gated}</p></section>}</div>
   <div id="executive-cms">{homepageCmsEnabled()?<CmsStudio locale={locale}/>:<section className="info-panel"><h2>{adminUi.cms}</h2><p>{adminUi.gated}</p></section>}</div>
   <section id="executive-readiness" className="info-panel"><h2>{executive.readiness}</h2><p>{executive.evidence}</p><h3>{executive.roles}</h3><p>{executive.restricted}</p></section>
   <section id="executive-support" className="info-panel"><header className="support-hero"><h2>{adminUi.support}</h2></header><p className="support-notice">{adminUi.supportNote}</p></section>
  </>}
 </section>;
}
