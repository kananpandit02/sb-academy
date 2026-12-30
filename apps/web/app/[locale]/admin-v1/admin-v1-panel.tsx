'use client';

import { useCallback, useEffect, useState } from 'react';

type HealthState =
  | { state: 'checking' }
  | { state: 'healthy'; latencyMs: number; checkedAt: string }
  | { state: 'not_configured'; message: string }
  | { state: 'paused'; message: string };

type AdminTab = 'payments' | 'series' | 'upi' | 'categories';

interface PaymentRow {
  id: string;
  studentName: string;
  studentEmail: string;
  seriesTitle: string;
  amountInr: number;
  utrNumber: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
}

interface SeriesRow {
  id: string;
  title: string;
  category: string;
  testsCount: number;
  accessType: 'free' | 'paid';
  priceInr: number;
  hasFreeDemo: boolean;
  isPublished: boolean;
}

const INITIAL_PAYMENTS: PaymentRow[] = [
  {
    id: 'pay-101',
    studentName: 'Aarav Das',
    studentEmail: 'aarav.das@gmail.com',
    seriesTitle: 'Class 11 Full Syllabus Series',
    amountInr: 149,
    utrNumber: '436512908411',
    submittedAt: 'Today, 6:40 PM',
    status: 'pending',
    adminNote: '',
  },
  {
    id: 'pay-104',
    studentName: 'Sreya Dey',
    studentEmail: 'sreya.dey@gmail.com',
    seriesTitle: 'WBJEE 2026 Mega Test Series',
    amountInr: 199,
    utrNumber: '436599881204',
    submittedAt: 'Today, 7:15 PM',
    status: 'pending',
    adminNote: '',
  },
  {
    id: 'pay-102',
    studentName: 'Riya Sen',
    studentEmail: 'riya.sen@gmail.com',
    seriesTitle: 'JEE Main Mathematics Pro',
    amountInr: 299,
    utrNumber: '436100239845',
    submittedAt: '24 Dec 2026',
    status: 'approved',
    adminNote: 'Verified by Admin. Series unlocked.',
  },
];

const INITIAL_SERIES: SeriesRow[] = [
  { id: 's-c12-free', title: 'HS Class 12 Math Starter', category: 'Class 12', testsCount: 5, accessType: 'free', priceInr: 0, hasFreeDemo: true, isPublished: true },
  { id: 's-c10-free', title: 'Madhyamik Class 10 Mock', category: 'Class 10', testsCount: 4, accessType: 'free', priceInr: 0, hasFreeDemo: true, isPublished: true },
  { id: 's-wbjee', title: 'WBJEE 2026 Mega Test Series', category: 'WBJEE', testsCount: 15, accessType: 'paid', priceInr: 199, hasFreeDemo: true, isPublished: true },
  { id: 's-jee', title: 'JEE Main Mathematics Pro', category: 'JEE', testsCount: 20, accessType: 'paid', priceInr: 299, hasFreeDemo: true, isPublished: true },
  { id: 's-c11-paid', title: 'Class 11 Full Syllabus Series', category: 'Class 11', testsCount: 10, accessType: 'paid', priceInr: 149, hasFreeDemo: true, isPublished: true },
];

export default function AdminV1Panel() {
  const [health, setHealth] = useState<HealthState>({ state: 'checking' });
  const [tab, setTab] = useState<AdminTab>('payments');
  const [payments, setPayments] = useState<PaymentRow[]>(INITIAL_PAYMENTS);
  const [series, setSeries] = useState<SeriesRow[]>(INITIAL_SERIES);
  const [rejectDraft, setRejectDraft] = useState<Record<string, string>>({});
  const [upiId, setUpiId] = useState('sbacademy@upi');
  const [payeeName, setPayeeName] = useState('SΣB Academy');
  const [windowLabel, setWindowLabel] = useState('9 AM – 10 PM daily');
  const [categories, setCategories] = useState(['Class 10', 'Class 11', 'Class 12', 'WBJEE', 'JEE', 'Boards']);
  const [newCategory, setNewCategory] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const checkHealth = useCallback(async () => {
    setHealth({ state: 'checking' });
    try {
      const res = await fetch('/api/health/supabase', { cache: 'no-store' });
      const data = await res.json();
      if (data.status === 'healthy') {
        setHealth({ state: 'healthy', latencyMs: data.latencyMs, checkedAt: data.checkedAt });
      } else if (data.status === 'not_configured') {
        setHealth({ state: 'not_configured', message: data.message });
      } else {
        setHealth({ state: 'paused', message: data.message || 'Database is unreachable or paused.' });
      }
    } catch {
      setHealth({ state: 'paused', message: 'Network error while checking Supabase health.' });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const reviewPayment = (id: string, approve: boolean) => {
    const note = approve
      ? 'Verified by Admin. Series unlocked.'
      : (rejectDraft[id]?.trim() || 'UTR / screenshot could not be matched. Please re-submit.');
    setPayments((prev) =>
      prev.map((row) => (row.id === id ? { ...row, status: approve ? 'approved' : 'rejected', adminNote: note } : row))
    );
    flash(approve ? 'Approved! Student entitlement granted.' : 'Rejected with reason note.');
  };

  const toggleAccess = (id: string) => {
    setSeries((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              accessType: s.accessType === 'free' ? 'paid' : 'free',
              priceInr: s.accessType === 'free' ? Math.max(s.priceInr, 149) : 0,
            }
          : s
      )
    );
    flash('Series access type updated.');
  };

  const updatePrice = (id: string, raw: string) => {
    const num = Math.max(0, Number.parseInt(raw || '0', 10) || 0);
    setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, priceInr: num } : s)));
  };

  const toggleDemo = (id: string) => {
    setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, hasFreeDemo: !s.hasFreeDemo } : s)));
  };

  const togglePublish = (id: string) => {
    setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, isPublished: !s.isPublished } : s)));
  };

  const addCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed || categories.includes(trimmed)) return;
    setCategories((prev) => [...prev, trimmed]);
    setNewCategory('');
    flash(`Category "${trimmed}" added.`);
  };

  const pendingCount = payments.filter((p) => p.status === 'pending').length;
  const freeCount = series.filter((s) => s.accessType === 'free').length;
  const paidCount = series.filter((s) => s.accessType === 'paid').length;

  const cardStyle: React.CSSProperties = {
    background: 'rgba(17, 28, 51, 0.92)',
    border: '1px solid rgba(196, 181, 253, 0.16)',
    borderRadius: 18,
    padding: 16,
  };

  return (
    <main style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 16px 48px', color: '#F8FAFF' }}>
      {/* Header */}
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>SΣB Academy v1.0 — Admin Control Center</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#9AA6C4' }}>
            Verify manual UPI payments, toggle Free/Paid series, update QR settings, and manage categories.
          </p>
        </div>
        <button
          onClick={() => void checkHealth()}
          style={{
            padding: '8px 14px',
            borderRadius: 10,
            border: '1px solid rgba(196,181,253,0.22)',
            background: '#172542',
            color: '#F8FAFF',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Retry DB Check
        </button>
      </header>

      {/* Supabase Health / Sleep Warning Banner */}
      {health.state === 'paused' && (
        <div style={{ ...cardStyle, borderColor: 'rgba(244, 114, 182, 0.5)', background: 'rgba(127, 29, 29, 0.35)', marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>⚠️ Database (Supabase) is paused or unreachable</div>
          <p style={{ margin: '6px 0 10px', fontSize: 12, color: '#FECDD3' }}>
            {health.message} If inactive for 7 days, open the Supabase Dashboard and click <strong>Restore</strong>.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <a
              href="https://supabase.com/dashboard"
              target="_blank"
              rel="noreferrer"
              style={{
                padding: '7px 12px',
                borderRadius: 10,
                background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Open Supabase Dashboard
            </a>
            <button
              onClick={() => void checkHealth()}
              style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.25)', background: 'transparent', color: '#fff', fontSize: 12, cursor: 'pointer' }}
            >
              Retry Check
            </button>
          </div>
        </div>
      )}

      {health.state === 'not_configured' && (
        <div style={{ ...cardStyle, borderColor: 'rgba(251, 191, 36, 0.45)', background: 'rgba(120, 53, 15, 0.28)', marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Preview Mode — Supabase env keys not connected yet</div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#FDE68A' }}>
            {health.message} You can test all Admin controls below safely with local sample data.
          </p>
        </div>
      )}

      {health.state === 'healthy' && (
        <div style={{ ...cardStyle, borderColor: 'rgba(52, 211, 153, 0.35)', background: 'rgba(6, 78, 59, 0.26)', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#6EE7B7' }}>● Supabase is awake & healthy ({health.latencyMs}ms)</span>
          <span style={{ fontSize: 11, color: '#9AA6C4' }}>Keep-alive ping active every 3 days</span>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', right: 20, bottom: 20, padding: '10px 16px', borderRadius: 12, background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', fontSize: 12, fontWeight: 700, zIndex: 50 }}>
          {toast}
        </div>
      )}

      {/* Stats */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 18 }}>
        {[
          { label: 'Pending Payments', value: String(pendingCount), color: '#FBBF24' },
          { label: 'Total Series', value: String(series.length), color: '#F8FAFF' },
          { label: 'Free Series', value: String(freeCount), color: '#34D399' },
          { label: 'Paid Series', value: String(paidCount), color: '#F472B6' },
        ].map((stat) => (
          <div key={stat.label} style={cardStyle}>
            <div style={{ fontSize: 12, color: '#9AA6C4' }}>{stat.label}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: stat.color, marginTop: 4 }}>{stat.value}</div>
          </div>
        ))}
      </section>

      {/* Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {(
          [
            ['payments', `Payment Queue (${pendingCount})`],
            ['series', 'Test Series (Free/Paid)'],
            ['upi', 'UPI & QR Settings'],
            ['categories', 'Categories & Notices'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{
              padding: '9px 14px',
              borderRadius: 12,
              border: '1px solid rgba(196,181,253,0.18)',
              background: tab === id ? 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)' : '#111C33',
              color: tab === id ? '#fff' : '#9AA6C4',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Payment Verification Queue */}
      {tab === 'payments' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {payments.map((row) => (
            <div key={row.id} style={cardStyle}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{row.seriesTitle} — ₹{row.amountInr}</div>
                  <div style={{ fontSize: 12, color: '#9AA6C4', marginTop: 2 }}>
                    {row.studentName} ({row.studentEmail}) • UTR: <code style={{ color: '#E9D5FF' }}>{row.utrNumber}</code> • {row.submittedAt}
                  </div>
                </div>
                <span
                  style={{
                    alignSelf: 'flex-start',
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background:
                      row.status === 'approved'
                        ? 'rgba(52,211,153,0.16)'
                        : row.status === 'rejected'
                          ? 'rgba(244,114,182,0.16)'
                          : 'rgba(251,191,36,0.16)',
                    color: row.status === 'approved' ? '#34D399' : row.status === 'rejected' ? '#F472B6' : '#FBBF24',
                  }}
                >
                  {row.status}
                </span>
              </div>

              {row.status === 'pending' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <input
                    value={rejectDraft[row.id] ?? ''}
                    onChange={(e) => setRejectDraft((prev) => ({ ...prev, [row.id]: e.target.value }))}
                    placeholder="Optional rejection reason..."
                    style={{
                      flex: 1,
                      minWidth: 200,
                      padding: '8px 12px',
                      borderRadius: 10,
                      border: '1px solid rgba(196,181,253,0.2)',
                      background: '#081120',
                      color: '#F8FAFF',
                      fontSize: 12,
                    }}
                  />
                  <button
                    onClick={() => reviewPayment(row.id, true)}
                    style={{ padding: '8px 14px', borderRadius: 10, border: 'none', background: '#10B981', color: '#06281E', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                  >
                    Approve & Unlock
                  </button>
                  <button
                    onClick={() => reviewPayment(row.id, false)}
                    style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid rgba(244,114,182,0.4)', background: 'rgba(244,114,182,0.15)', color: '#F9A8D4', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <div style={{ marginTop: 8, fontSize: 12, color: '#9AA6C4' }}>{row.adminNote}</div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Tab 2: Free/Paid Test Series Controls */}
      {tab === 'series' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {series.map((s) => (
            <div key={s.id} style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{s.title}</div>
                <div style={{ fontSize: 12, color: '#9AA6C4', marginTop: 2 }}>{s.category} • {s.testsCount} Tests</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <button
                  onClick={() => toggleAccess(s.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: 'none',
                    background: s.accessType === 'free' ? 'rgba(52,211,153,0.18)' : 'rgba(244,114,182,0.18)',
                    color: s.accessType === 'free' ? '#34D399' : '#F472B6',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {s.accessType.toUpperCase()}
                </button>
                {s.accessType === 'paid' && (
                  <input
                    type="number"
                    min={0}
                    value={s.priceInr}
                    onChange={(e) => updatePrice(s.id, e.target.value)}
                    style={{ width: 84, padding: '6px 10px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 12 }}
                  />
                )}
                <button
                  onClick={() => toggleDemo(s.id)}
                  style={{ padding: '6px 10px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: s.hasFreeDemo ? 'rgba(59,130,255,0.2)' : 'transparent', color: '#F8FAFF', fontSize: 11, cursor: 'pointer' }}
                >
                  {s.hasFreeDemo ? '1 Free Demo ✓' : 'No Demo'}
                </button>
                <button
                  onClick={() => togglePublish(s.id)}
                  style={{ padding: '6px 10px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: s.isPublished ? 'rgba(139,92,246,0.22)' : 'transparent', color: '#F8FAFF', fontSize: 11, cursor: 'pointer' }}
                >
                  {s.isPublished ? 'Published' : 'Draft'}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Tab 3: UPI & QR Settings */}
      {tab === 'upi' && (
        <section style={{ ...cardStyle, maxWidth: 520, display: 'grid', gap: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Dynamic UPI & QR Payment Settings</div>
          <label style={{ fontSize: 12, color: '#9AA6C4' }}>
            UPI ID
            <input value={upiId} onChange={(e) => setUpiId(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 13 }} />
          </label>
          <label style={{ fontSize: 12, color: '#9AA6C4' }}>
            Payee Name
            <input value={payeeName} onChange={(e) => setPayeeName(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 13 }} />
          </label>
          <label style={{ fontSize: 12, color: '#9AA6C4' }}>
            Verification Window Note
            <input value={windowLabel} onChange={(e) => setWindowLabel(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 13 }} />
          </label>
          <button
            onClick={() => flash('UPI & QR settings saved! App will pick up changes automatically.')}
            style={{ padding: '10px 16px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            Save UPI Settings
          </button>
        </section>
      )}

      {/* Tab 4: Categories & Announcements */}
      {tab === 'categories' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          <div style={{ ...cardStyle, display: 'grid', gap: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Dynamic Categories (App Chips)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((c) => (
                <span key={c} style={{ padding: '6px 12px', borderRadius: 999, background: '#172542', fontSize: 12, fontWeight: 600 }}>
                  {c}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="e.g. NEET or Class 9"
                style={{ flex: 1, padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 12 }}
              />
              <button onClick={addCategory} style={{ padding: '8px 14px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                Add
              </button>
            </div>
          </div>

          <div style={{ ...cardStyle, display: 'grid', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Publish Announcement</div>
            <input
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Title (e.g. WBJEE Mock #2 Live!)"
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 12 }}
            />
            <textarea
              rows={3}
              value={noticeBody}
              onChange={(e) => setNoticeBody(e.target.value)}
              placeholder="Short message for students..."
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(196,181,253,0.2)', background: '#081120', color: '#F8FAFF', fontSize: 12, resize: 'vertical' }}
            />
            <button
              onClick={() => {
                if (!noticeTitle.trim()) return flash('Enter announcement title first');
                setNoticeTitle('');
                setNoticeBody('');
                flash('Announcement published to app & web!');
              }}
              style={{ padding: '9px 14px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
            >
              Publish Notice
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
