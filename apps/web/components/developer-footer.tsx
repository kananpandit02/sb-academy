import {copy} from '@sb/i18n';
import {publicCopy} from './public-copy';
const labels={
 en:{founder:'Founder & educator',links:'Explore',account:'Account',login:'Sign in',signup:'Sign up',workspace:'My workspace',credit:'Designed & developed by',role:'Platform Developer · AI/ML Engineer'},
 bn:{founder:'প্রতিষ্ঠাতা ও শিক্ষক',links:'ঘুরে দেখুন',account:'অ্যাকাউন্ট',login:'লগ ইন',signup:'নিবন্ধন',workspace:'আমার ওয়ার্কস্পেস',credit:'পরিকল্পনা ও সফটওয়্যার নির্মাণে',role:'প্ল্যাটফর্ম ডেভেলপার · AI/ML ইঞ্জিনিয়ার'},
 hi:{founder:'संस्थापक और शिक्षक',links:'जानें',account:'खाता',login:'साइन इन',signup:'साइन अप',workspace:'मेरा कार्यक्षेत्र',credit:'डिज़ाइन एवं विकास',role:'प्लेटफ़ॉर्म डेवलपर · AI/ML इंजीनियर'}
};
function ExternalMark(){return <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9"/><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/></svg>}
export default function DeveloperFooter({locale}:{locale:keyof typeof labels}){
 const t=labels[locale],p=publicCopy[locale];
 return <footer className="academy-footer signature-footer"><div className="academy-footer-inner">
 <div className="signature-footer-top"><div className="academy-footer-brand"><strong>SΣB Academy</strong><small>{copy[locale].footer}</small></div>
 <nav aria-label={t.links}><strong>{t.links}</strong>{(['courses','educators','admission','about'] as const).map(item=><a key={item} href={'/'+locale+'/'+item}>{p[item]}</a>)}</nav>
 <nav aria-label={t.account}><strong>{t.account}</strong><a href={'/'+locale+'/login'}>{t.login}</a><a href={'/'+locale+'/register'}>{t.signup}</a><a href={'/'+locale+'/account'}>{t.workspace}</a></nav></div>
 <div className="signature-footer-credits"><div className="academy-footer-credit signature-founder"><small>{t.founder}</small><a className="academy-developer-link" href="https://souravbayen.netlify.app/" target="_blank" rel="noopener noreferrer">Sourav Bayen <ExternalMark/></a></div>
 <div className="academy-footer-credit signature-developer"><small>{t.credit}</small><a className="academy-developer-link" lang="en" href="https://kananpanditportfolio.netlify.app/" target="_blank" rel="noopener noreferrer">Kanan Pandit <ExternalMark/></a><small>{t.role}</small></div></div>
 <div className="signature-footer-bottom"><small>© {new Date().getUTCFullYear()} SΣB Academy</small><small>English · বাংলা · हिन्दी</small></div>
 </div></footer>;
}
