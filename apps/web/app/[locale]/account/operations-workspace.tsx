import 'server-only';
import CmsStudio from './cms-studio';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
type Role='admin'|'developer'|'super_admin';
type Locale='en'|'bn'|'hi';
const copy={
 en:{intro:'Your role-specific operations workspace.',verified:'Multi-factor authentication verified',limited:'Read-only workspace foundation. Management actions are not enabled yet.',modules:'Planned modules',roles:{admin:['Academy Control Center','Student administration','Educator administration','Academic operations','Enrollment administration'],developer:['Developer Console','Deployment monitoring','System diagnostics','Integration configuration','Engineering audit'],super_admin:['Super Admin Portal','Role governance','Academy oversight','Security oversight','Audit review']}},
 bn:{intro:'আপনার ভূমিকা অনুযায়ী পরিচালনার ওয়ার্কস্পেস।',verified:'বহুস্তরীয় প্রমাণীকরণ যাচাই হয়েছে',limited:'শুধু পঠনযোগ্য ওয়ার্কস্পেস। পরিচালনার কাজ এখনও চালু হয়নি।',modules:'পরিকল্পিত মডিউল',roles:{admin:['একাডেমি নিয়ন্ত্রণ কেন্দ্র','শিক্ষার্থী পরিচালনা','শিক্ষক পরিচালনা','শিক্ষা পরিচালনা','ভর্তি পরিচালনা'],developer:['ডেভেলপার কনসোল','ডিপ্লয়মেন্ট পর্যবেক্ষণ','সিস্টেম নির্ণয়','ইন্টিগ্রেশন কনফিগারেশন','ইঞ্জিনিয়ারিং অডিট'],super_admin:['সুপার অ্যাডমিন পোর্টাল','ভূমিকা পরিচালনা','একাডেমি তত্ত্বাবধান','নিরাপত্তা তত্ত্বাবধান','অডিট পর্যালোচনা']}},
 hi:{intro:'आपकी भूमिका के अनुसार संचालन कार्यक्षेत्र।',verified:'बहु-कारक प्रमाणीकरण सत्यापित',limited:'केवल पढ़ने योग्य कार्यक्षेत्र। प्रबंधन क्रियाएँ अभी सक्षम नहीं हैं।',modules:'नियोजित मॉड्यूल',roles:{admin:['अकादमी नियंत्रण केंद्र','विद्यार्थी प्रशासन','शिक्षक प्रशासन','शैक्षणिक संचालन','नामांकन प्रशासन'],developer:['डेवलपर कंसोल','डिप्लॉयमेंट निगरानी','सिस्टम निदान','इंटीग्रेशन कॉन्फ़िगरेशन','इंजीनियरिंग ऑडिट'],super_admin:['सुपर एडमिन पोर्टल','भूमिका शासन','अकादमी निरीक्षण','सुरक्षा निरीक्षण','ऑडिट समीक्षा']}}
};
export default async function OperationsWorkspace({locale,role}:{locale:Locale;role:Role}){
 const a=await privilegedAccount([role]);
 if(!a)return null;
 const t=copy[locale], [title,...modules]=t.roles[role];
 return <section aria-label={title} style={{display:'grid',gap:18,marginBlock:20}}><header className="info-panel"><p className="eyebrow">SΣB ACADEMY</p><h2>{title}</h2><p>{t.intro}</p><p>{t.verified}</p></header>{(role==='admin'||role==='super_admin')&&<CmsStudio locale={locale}/>}<section className="info-panel"><h2>{t.modules}</h2><p className="note">{t.limited}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,220px),1fr))',gap:12}}>{modules.map(name=><article key={name} style={{border:'1px solid currentColor',borderRadius:16,padding:16}}><h3>{name}</h3></article>)}</div></section></section>;
}
