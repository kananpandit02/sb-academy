import {copy} from '@sb/i18n';
const labels={
 en:{credit:'Designed & developed by',role:'Platform Developer · AI/ML Engineer'},
 bn:{credit:'পরিকল্পনা ও সফটওয়্যার নির্মাণে',role:'প্ল্যাটফর্ম ডেভেলপার · AI/ML ইঞ্জিনিয়ার'},
 hi:{credit:'डिज़ाइन एवं विकास',role:'प्लेटफ़ॉर्म डेवलपर · AI/ML इंजीनियर'}
};
export default function DeveloperFooter({locale}:{locale:keyof typeof labels}){
 const t=labels[locale];
 return <footer className="academy-footer"><div className="academy-footer-inner"><div className="academy-footer-brand"><strong>SΣB Academy</strong><small>{copy[locale].footer}</small></div><div className="academy-footer-credit"><small>{t.credit}</small><a className="academy-developer-link" lang="en" href="https://kananpanditportfolio.netlify.app/" target="_blank" rel="noopener noreferrer"><span>Kanan Pandit</span><svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9"/><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/></svg></a><small>{t.role}</small></div></div></footer>;
}
