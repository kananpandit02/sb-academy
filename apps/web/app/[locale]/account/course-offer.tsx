import {courseAccessModel,canUseFreeEnrollment,validPricePaise} from '../../../lib/commerce/course-access';
import EnrollmentButton from './enrollment-button';
const copy={en:{free:'Free',freemium:'Freemium',premium:'Premium',unavailable:'Access unavailable',enrolled:'Already enrolled',preview:'Selected free content and premium upgrades are planned.',checkout:'Purchases are not open yet.',price:'Price not announced',details:'Course details'},bn:{free:'বিনামূল্যে',freemium:'ফ্রিমিয়াম',premium:'প্রিমিয়াম',unavailable:'অ্যাক্সেস উপলব্ধ নয়',enrolled:'ইতিমধ্যে ভর্তি হয়েছেন',preview:'নির্বাচিত বিনামূল্যের কন্টেন্ট ও প্রিমিয়াম আপগ্রেড পরিকল্পিত।',checkout:'কেনাকাটা এখনও চালু হয়নি।',price:'মূল্য ঘোষণা হয়নি',details:'কোর্সের বিবরণ'},hi:{free:'निःशुल्क',freemium:'फ्रीमियम',premium:'प्रीमियम',unavailable:'एक्सेस उपलब्ध नहीं',enrolled:'पहले से नामांकित',preview:'चयनित निःशुल्क सामग्री और प्रीमियम अपग्रेड नियोजित हैं।',checkout:'खरीद अभी शुरू नहीं हुई है।',price:'मूल्य घोषित नहीं',details:'पाठ्यक्रम विवरण'}};
export type CourseOfferData={id:string;title:string;description:string;academic_level:string;teaching_locale:string;is_free:boolean;access_model?:unknown;price_paise?:unknown};
export default function CourseOffer({course,locale,enrolled}:{course:CourseOfferData;locale:keyof typeof copy;enrolled:boolean}){
 const t=copy[locale],model=courseAccessModel(course.access_model,course.is_free);
 const price=model==='free'?0:validPricePaise(course.price_paise)?course.price_paise/100:null;
 const formatted=price===null?t.price:new Intl.NumberFormat(locale==='bn'?'bn-IN':locale==='hi'?'hi-IN':'en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(price);
 return <article className="course student-course-offer"><div className="discovery-course-art"><span aria-hidden="true">Σ</span><span className="course-access-label">{model?t[model]:t.unavailable}</span></div><h3>{course.title}</h3><p className="note">{course.academic_level} · {course.teaching_locale.toUpperCase()}</p><details><summary>{t.details}</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{course.description}</p><p className="note">{course.academic_level} · {course.teaching_locale.toUpperCase()}</p></details>
 {model&&<strong className="course-price">{formatted}</strong>}
 {enrolled?<p role="status">{t.enrolled}</p>:canUseFreeEnrollment(model)?<EnrollmentButton locale={locale} id={course.id}/>:<p className="note">{model===null?t.unavailable:t.checkout}</p>}
 {model==='freemium'&&<p className="note">{t.preview}</p>}</article>;
}
