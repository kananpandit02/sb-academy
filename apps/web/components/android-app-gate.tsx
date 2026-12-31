import type { Locale } from '@sb/i18n';
import { ArrowLeft, Download, Smartphone } from 'lucide-react';
import { ANDROID_APK_URL } from '../lib/feature-flags';
import { catalog } from '../lib/v1/student-server';
import MathSky from './math-globe';
import '../app/[locale]/login/portal.css';

const copy = {
  en: {
    home: 'Home',
    title: 'Learn on the SΣB Academy Android App',
    desc: 'All mock tests, video lessons, leaderboards, and live announcements are available on our official Android app.',
    cta: 'Download Official Android App',
    note: 'Web student access is currently locked. Use the official Android APK for the full student experience.',
  },
  bn: {
    home: 'হোম',
    title: 'SΣB Academy Android অ্যাপে পড়াশোনা করুন',
    desc: 'সব মক টেস্ট, ভিডিও ক্লাস, লিডারবোর্ড ও নোটিশ আমাদের অফিসিয়াল Android অ্যাপেই পাওয়া যাবে।',
    cta: 'অফিসিয়াল Android অ্যাপ ডাউনলোড করুন',
    note: 'ওয়েব স্টুডেন্ট পোর্টাল আপাতত লক করা আছে। সম্পূর্ণ অভিজ্ঞতার জন্য অফিসিয়াল Android APK ব্যবহার করুন।',
  },
  hi: {
    home: 'होम',
    title: 'SΣB Academy Android ऐप पर सीखें',
    desc: 'सभी मॉक टेस्ट, वीडियो कक्षाएँ, लीडरबोर्ड और सूचनाएँ हमारे आधिकारिक Android ऐप पर उपलब्ध हैं।',
    cta: 'आधिकारिक Android ऐप डाउनलोड करें',
    note: 'वेब छात्र पोर्टल अभी लॉक है। पूरे अनुभव के लिए आधिकारिक Android APK का उपयोग करें।',
  },
} as const;

export default async function AndroidAppGate({ locale }: { locale: Locale }) {
  const { apk } = await catalog().catch(() => ({ apk: null }));
  const downloadUrl = apk || ANDROID_APK_URL;
  const t = copy[locale];

  return (
    <main id="main" className="sb-portal">
      <header>
        <a href={'/' + locale}>
          <ArrowLeft size={17} />
          {t.home}
        </a>
      </header>
      <div className="portal-stage">
        <aside>
          <MathSky />
          <p>
            Beyond the Blackboard.
            <br />
            <strong>Beyond Boundaries.</strong>
          </p>
        </aside>
        <section className="portal-card">
          <div className="portal-brand">
            <img src="/brand/sb-aurora.svg" alt="" width="52" height="52" />
            SΣB Academy
          </div>
          <h1>
            <Smartphone size={28} />
            {t.title}
          </h1>
          <p>{t.desc}</p>
          <a
            className="aurora-cta"
            href={downloadUrl}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            <Download size={20} />
            {t.cta}
          </a>
          <small>{t.note}</small>
        </section>
      </div>
    </main>
  );
}
