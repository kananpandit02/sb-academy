'use client';

import { useState, type FormEvent } from 'react';
import ActionButton from '../../../components/action-button';
import { sendPasswordResetEmail } from './actions';

const copy = {
  en: {
    title: 'Reset your password',
    subtitle: 'Enter your registered email and we will send you a secure password reset link.',
    email: 'Registered email',
    send: 'Send reset link',
    sending: 'Sending reset link…',
    doneTitle: 'Check your email',
    doneBody: 'If an account exists for that email, a password reset link has been sent. Open it to set a new password.',
    back: 'Back to sign in',
    adminBack: 'Go to Admin login',
  },
  bn: {
    title: 'পাসওয়ার্ড রিসেট করুন',
    subtitle: 'আপনার নিবন্ধিত ইমেল দিন — আমরা আপনাকে নিরাপদ পাসওয়ার্ড রিসেট লিংক পাঠাবো।',
    email: 'নিবন্ধিত ইমেল',
    send: 'রিসেট লিংক পাঠান',
    sending: 'রিসেট লিংক পাঠানো হচ্ছে…',
    doneTitle: 'আপনার ইমেল চেক করুন',
    doneBody: 'ওই ইমেলে অ্যাকাউন্ট থাকলে একটি পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। লিংক খুলে নতুন পাসওয়ার্ড সেট করুন।',
    back: 'লগ ইন পৃষ্ঠায় ফিরুন',
    adminBack: 'Admin লগইনে যান',
  },
  hi: {
    title: 'अपना पासवर्ड रीसेट करें',
    subtitle: 'अपना पंजीकृत ईमेल दर्ज करें — हम आपको सुरक्षित पासवर्ड रीसेट लिंक भेजेंगे।',
    email: 'पंजीकृत ईमेल',
    send: 'रीसेट लिंक भेजें',
    sending: 'रीसेट लिंक भेजा जा रहा है…',
    doneTitle: 'अपना ईमेल देखें',
    doneBody: 'यदि इस ईमेल का खाता मौजूद है, तो रीसेट लिंक भेज दिया गया है। नया पासवर्ड सेट करने के लिए इसे खोलें।',
    back: 'साइन इन पर लौटें',
    adminBack: 'Admin लॉगिन पर जाएँ',
  },
} as const;

export default function Recovery({ locale }: { locale: keyof typeof copy; pilot?: boolean }) {
  const t = copy[locale];
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await sendPasswordResetEmail(email, locale);
      if (!res.ok) {
        setError(res.error || 'Could not send reset link.');
        return;
      }
      setSent(true);
    } catch {
      setError('Could not send reset link. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="login-card onboarding-card">
      {!sent ? (
        <>
          <h1>{t.title}</h1>
          <p className="note">{t.subtitle}</p>
          <form className="auth-form" onSubmit={onSubmit}>
            <label>
              {t.email}
              <input
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {error && (
              <p className="login-alert" role="alert">
                {error}
              </p>
            )}
            <ActionButton type="submit" className="button" busy={busy} pendingLabel={t.sending}>
              {t.send}
            </ActionButton>
          </form>
        </>
      ) : (
        <div className="onboard-success" role="status">
          <div className="onboard-seal" aria-hidden="true">
            <svg viewBox="0 0 50 50">
              <path d="M10 25 L21 36 L41 14" />
            </svg>
          </div>
          <h1>{t.doneTitle}</h1>
          <p>{t.doneBody}</p>
        </div>
      )}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 12 }}>
        <a className="card-link" href={`/${locale}/login`}>
          {t.back}
        </a>
        <a className="card-link" href={`/${locale}/admin-v1/login`}>
          {t.adminBack}
        </a>
      </div>
    </section>
  );
}
