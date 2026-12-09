import 'server-only';
import Link from 'next/link';
import type {currentAccount} from '../../../lib/auth/server';
import CourseOffer,{type CourseOfferData} from './course-offer';
type Account=NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const copy={
 en:{back:'Back to course catalogue',title:'Course details',unavailable:'This published course is unavailable.',about:'About this course',enrolled:'Enrolled',pending:'Awaiting approval',other:'No active enrollment found',unknown:'Enrollment status unavailable',batch:'Your batch',notice:'Detailed curriculum, educator profiles and batch availability are not available here yet.'},
 bn:{back:'কোর্স তালিকায় ফিরে যান',title:'কোর্সের বিবরণ',unavailable:'এই প্রকাশিত কোর্সটি উপলব্ধ নয়।',about:'কোর্স সম্পর্কে',enrolled:'ভর্তি হয়েছে',pending:'অনুমোদনের অপেক্ষায়',other:'সক্রিয় ভর্তি পাওয়া যায়নি',unknown:'ভর্তির অবস্থা উপলব্ধ নয়',batch:'আপনার ব্যাচ',notice:'বিস্তারিত পাঠ্যক্রম, শিক্ষক পরিচিতি এবং ব্যাচের প্রাপ্যতা এখনও এখানে উপলব্ধ নয়।'},
 hi:{back:'पाठ्यक्रम सूची पर वापस जाएँ',title:'पाठ्यक्रम विवरण',unavailable:'यह प्रकाशित पाठ्यक्रम उपलब्ध नहीं है।',about:'इस पाठ्यक्रम के बारे में',enrolled:'नामांकित',pending:'स्वीकृति लंबित',other:'सक्रिय नामांकन नहीं मिला',unknown:'नामांकन स्थिति अनुपलब्ध',batch:'आपका बैच',notice:'विस्तृत पाठ्यक्रम, शिक्षक प्रोफ़ाइल और बैच उपलब्धता यहाँ अभी उपलब्ध नहीं हैं।'}
};
export default async function CourseDetails({locale,account,id}:{locale:keyof typeof copy;account:Account;id:unknown}){
 if(account.profile.role!=='student'||account.profile.status!=='active')return null;
 const t=copy[locale];
 const back=<Link className="card-link" href={'/'+locale+'/account#student-catalog'}>← {t.back}</Link>;
 const unavailable=<section className="info-panel">{back}<p role="status">{t.unavailable}</p></section>;
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return unavailable;
 const client=account.client;
 const result=await client.from('courses').select('id,title,description,academic_level,teaching_locale,is_free').eq('id',id).eq('status','published').maybeSingle();
 if(result.error||!result.data)return unavailable;
 const course:CourseOfferData=result.data;
 if(process.env.NODE_ENV!=='production'&&process.env.COMMERCE_PILOT==='true'){
 const commercial=await client.from('courses').select('access_model,price_paise').eq('id',id).eq('status','published').maybeSingle();
 if(!commercial.error&&commercial.data){course.access_model=commercial.data.access_model;course.price_paise=commercial.data.price_paise;}
 }
 const enrollments=await client.from('enrollments').select('status,batches!inner(title,course_id)').eq('student_id',account.user.id).eq('batches.course_id',id).limit(100);
 const enrolled=!enrollments.error&&enrollments.data.some(e=>e.status==='approved');
 const pending=!enrollments.error&&enrollments.data.some(e=>e.status==='pending');
 return <section className="course-detail-view learning-command-centre">{back}<header className="discovery-banner"><p className="eyebrow">SΣB ACADEMY · {t.title}</p><h2>{course.title}</h2><p>{course.academic_level} · {course.teaching_locale.toUpperCase()}</p></header><section className="info-panel"><h3>{t.about}</h3><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{course.description}</p><p role="status">{enrollments.error?t.unknown:enrolled?t.enrolled:pending?t.pending:t.other}</p><p className="note">{t.notice}</p></section>{!enrollments.error&&<CourseOffer course={course} locale={locale} enrolled={enrolled} pending={pending} detailView/>}</section>;
}
