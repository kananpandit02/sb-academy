import {copy} from '@sb/i18n';
import type {HomepageContent,SiteLocale} from './homepage-content';
const labels={
 en:{announcement:'Academy updates',update:'Follow academy announcements for upcoming learning opportunities.',campaign:'WB SLST Mathematics',campaignDesc:'A planned learning pathway for mathematics teaching examination preparation. Course and test availability will be announced by the academy.',courses:'Explore mathematics courses',coursesDesc:'Discover learning pathways for school, university and competitive examinations.',tests:'Mathematics test series',testsDesc:'Practice and assessment resources will be listed as they become available.',vision:'Mathematics beyond boundaries',visionDesc:'Our aim is to make mathematical learning accessible, structured and concept-focused.',founder:'Sourav Bayen',founderDesc:'Founder and educator, SΣB Academy.',developer:'Kanan Pandit',developerDesc:'Platform design and development.',portfolio:'View portfolio',explore:'Explore learning pathways'},
 bn:{announcement:'অ্যাকাডেমির খবর',update:'আগামী শিক্ষার সুযোগ জানতে অ্যাকাডেমির ঘোষণা অনুসরণ করুন।',campaign:'WB SLST গণিত',campaignDesc:'গণিত শিক্ষক নিয়োগ পরীক্ষার প্রস্তুতির জন্য পরিকল্পিত শিক্ষার পথ। কোর্স ও পরীক্ষার উপলব্ধতা অ্যাকাডেমি জানাবে।',courses:'গণিতের কোর্স দেখুন',coursesDesc:'স্কুল, বিশ্ববিদ্যালয় ও প্রতিযোগিতামূলক পরীক্ষার শিক্ষার পথ খুঁজে নিন।',tests:'গণিত টেস্ট সিরিজ',testsDesc:'অনুশীলন ও মূল্যায়নের উপকরণ উপলব্ধ হলে প্রকাশ করা হবে।',vision:'সীমানার বাইরে গণিত',visionDesc:'গণিত শিক্ষাকে সহজলভ্য, সুসংগঠিত ও ধারণাভিত্তিক করে তোলা আমাদের লক্ষ্য।',founder:'সৌরভ বায়েন',founderDesc:'প্রতিষ্ঠাতা ও শিক্ষক, SΣB Academy।',developer:'কানন পণ্ডিত',developerDesc:'প্ল্যাটফর্ম ডিজাইন ও উন্নয়ন।',portfolio:'পোর্টফোলিও দেখুন',explore:'শিক্ষার পথ দেখুন'},
 hi:{announcement:'अकादमी की सूचनाएँ',update:'आगामी शिक्षण अवसरों के लिए अकादमी की घोषणाएँ देखें।',campaign:'WB SLST गणित',campaignDesc:'गणित शिक्षक भर्ती परीक्षा की तैयारी के लिए नियोजित शिक्षण मार्ग। पाठ्यक्रम और परीक्षा की उपलब्धता अकादमी बताएगी।',courses:'गणित पाठ्यक्रम देखें',coursesDesc:'स्कूल, विश्वविद्यालय और प्रतियोगी परीक्षाओं के लिए शिक्षण मार्ग खोजें।',tests:'गणित टेस्ट सीरीज़',testsDesc:'अभ्यास और मूल्यांकन संसाधन उपलब्ध होने पर प्रकाशित होंगे।',vision:'सीमाओं से परे गणित',visionDesc:'गणित शिक्षा को सुलभ, व्यवस्थित और अवधारणा-केंद्रित बनाना हमारा लक्ष्य है।',founder:'सौरव बायेन',founderDesc:'संस्थापक और शिक्षक, SΣB Academy।',developer:'कानन पंडित',developerDesc:'प्लेटफ़ॉर्म डिज़ाइन और विकास।',portfolio:'पोर्टफ़ोलियो देखें',explore:'शिक्षण मार्ग देखें'}
} as const;
export function defaultHomepageContent(locale:SiteLocale):HomepageContent{
 const t=copy[locale],l=labels[locale];
 return {schemaVersion:1,sections:[
 {id:'academy-updates',kind:'announcement',enabled:false,order:0,title:l.announcement,description:l.update},
 {id:'hero',kind:'hero',enabled:true,order:10,title:t.title,description:t.description,ctaLabel:t.cta,ctaHref:'#paths'},
 {id:'wb-slst',kind:'campaign',enabled:true,order:20,title:l.campaign,description:l.campaignDesc,ctaLabel:l.explore,ctaHref:'#paths'},
 {id:'paths',kind:'learning_paths',enabled:true,order:30,title:t.paths,description:t.note},
 {id:'featured-courses',kind:'featured_courses',enabled:true,order:40,title:l.courses,description:l.coursesDesc,ctaLabel:l.explore,ctaHref:'#paths'},
 {id:'test-series',kind:'test_series',enabled:true,order:50,title:l.tests,description:l.testsDesc},
 {id:'vision',kind:'academic_vision',enabled:true,order:60,title:l.vision,description:l.visionDesc},
 {id:'founder',kind:'founder',enabled:true,order:70,title:l.founder,description:l.founderDesc,ctaLabel:l.portfolio,ctaHref:'https://souravbayen.netlify.app/'},
 {id:'developer',kind:'developer',enabled:true,order:80,title:l.developer,description:l.developerDesc,ctaLabel:l.portfolio,ctaHref:'https://kananpanditportfolio.netlify.app/'}
 ]};
}
