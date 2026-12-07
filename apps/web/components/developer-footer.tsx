import {copy} from '@sb/i18n';
const labels={
 en:{credit:'Designed & developed by',role:'Platform Developer · AI/ML Engineer'},
 bn:{credit:'পরিকল্পনা ও সফটওয়্যার নির্মাণে',role:'প্ল্যাটফর্ম ডেভেলপার · AI/ML ইঞ্জিনিয়ার'},
 hi:{credit:'डिज़ाइन एवं विकास',role:'प्लेटफ़ॉर्म डेवलपर · AI/ML इंजीनियर'}
};
export default function DeveloperFooter({locale}:{locale:keyof typeof labels}){
 const t=labels[locale];
 return <footer className="academy-footer"><div className="academy-footer-inner"><div className="academy-footer-brand"><strong>SΣB Academy</strong><small>{copy[locale].footer}</small></div><div className="academy-footer-credit"><small>{t.credit}</small><strong lang="en"><a href="https://kananpanditportfolio.netlify.app/" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline",textUnderlineOffset:4}}>Kanan Pandit <span aria-hidden="true" style={{fontSize:12}}>↗</span></a></strong><small>{t.role}</small></div></div></footer>;
}
