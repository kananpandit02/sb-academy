'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

type HealthState =
  | { state: 'checking' }
  | { state: 'healthy'; latencyMs: number; checkedAt: string }
  | { state: 'not_configured'; message: string }
  | { state: 'paused'; message: string };

type AdminTab =
  | 'overview'
  | 'payments'
  | 'series'
  | 'tests'
  | 'students'
  | 'support'
  | 'categories'
  | 'settings'
  | 'audit';

interface PaymentRow {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  seriesId: string;
  seriesTitle: string;
  amountInr: number;
  utrNumber: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  screenshotLabel: string;
}

interface SeriesRow {
  id: string;
  title: string;
  category: string;
  accessType: 'free' | 'paid';
  priceInr: number;
  hasFreeDemo: boolean;
  isPublished: boolean;
}

interface TestPaperRow {
  id: string;
  seriesId: string;
  title: string;
  durationMinutes: number;
  positiveMarks: number;
  negativeMarks: number;
  isFreeDemo: boolean;
  leaderboardReleased: boolean;
  scheduledStart: string;
}

interface QuestionRow {
  id: string;
  testId: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface StudentRow {
  id: string;
  name: string;
  email: string;
  joinedAt: string;
  attempts: number;
  avgAccuracy: number;
  unlockedSeriesIds: string[];
}

interface SupportTicketRow {
  id: string;
  studentName: string;
  studentEmail: string;
  category: string;
  message: string;
  createdAt: string;
  status: 'open' | 'resolved';
  adminReply: string;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

interface AuditEntry {
  id: string;
  action: string;
  detail: string;
  actor: string;
  at: string;
}

const INITIAL_SERIES: SeriesRow[] = [
  { id: 's-c12-free', title: 'HS Class 12 Math Starter', category: 'Class 12', accessType: 'free', priceInr: 0, hasFreeDemo: true, isPublished: true },
  { id: 's-c10-free', title: 'Madhyamik Class 10 Mock', category: 'Class 10', accessType: 'free', priceInr: 0, hasFreeDemo: true, isPublished: true },
  { id: 's-wbjee', title: 'WBJEE 2026 Mega Test Series', category: 'WBJEE', accessType: 'paid', priceInr: 199, hasFreeDemo: true, isPublished: true },
  { id: 's-jee', title: 'JEE Main Mathematics Pro', category: 'JEE', accessType: 'paid', priceInr: 299, hasFreeDemo: true, isPublished: true },
  { id: 's-c11-paid', title: 'Class 11 Full Syllabus Series', category: 'Class 11', accessType: 'paid', priceInr: 149, hasFreeDemo: true, isPublished: true },
];

const INITIAL_TESTS: TestPaperRow[] = [
  { id: 't-1', seriesId: 's-wbjee', title: 'WBJEE Mock #1 (Demo)', durationMinutes: 45, positiveMarks: 4, negativeMarks: 1, isFreeDemo: true, leaderboardReleased: true, scheduledStart: 'Live Now' },
  { id: 't-2', seriesId: 's-wbjee', title: 'Calculus Core', durationMinutes: 60, positiveMarks: 4, negativeMarks: 1, isFreeDemo: false, leaderboardReleased: true, scheduledStart: 'Live Now' },
  { id: 't-3', seriesId: 's-c12-free', title: 'Matrices & Vectors', durationMinutes: 45, positiveMarks: 4, negativeMarks: 1, isFreeDemo: true, leaderboardReleased: true, scheduledStart: 'Live Now' },
];

const INITIAL_QUESTIONS: QuestionRow[] = [
  { id: 'q-1', testId: 't-1', topic: 'Calculus', prompt: 'If f(x) = x² + 3x + 2, find f′(2).', options: ['5', '7', '9', '12'], correctIndex: 1, explanation: 'f′(x) = 2x + 3 → f′(2) = 7.' },
  { id: 'q-2', testId: 't-1', topic: 'Limits', prompt: 'Evaluate lim(x→0) (sin 5x)/x.', options: ['0', '1', '5', '1/5'], correctIndex: 2, explanation: 'Standard limit gives 5.' },
  { id: 'q-3', testId: 't-3', topic: 'Matrices', prompt: 'For A = [[3,1],[2,4]], find det(A).', options: ['10', '12', '14', '8'], correctIndex: 0, explanation: '12 − 2 = 10.' },
];

const INITIAL_STUDENTS: StudentRow[] = [
  { id: 'u-1', name: 'Aarav Das', email: 'aarav.das@gmail.com', joinedAt: '12 Dec 2026', attempts: 7, avgAccuracy: 82, unlockedSeriesIds: ['s-jee'] },
  { id: 'u-2', name: 'Riya Sen', email: 'riya.sen@gmail.com', joinedAt: '15 Dec 2026', attempts: 12, avgAccuracy: 94, unlockedSeriesIds: ['s-wbjee', 's-jee'] },
  { id: 'u-3', name: 'Sreya Dey', email: 'sreya.dey@gmail.com', joinedAt: '22 Dec 2026', attempts: 3, avgAccuracy: 76, unlockedSeriesIds: [] },
];

const INITIAL_PAYMENTS: PaymentRow[] = [
  { id: 'pay-101', studentId: 'u-1', studentName: 'Aarav Das', studentEmail: 'aarav.das@gmail.com', seriesId: 's-c11-paid', seriesTitle: 'Class 11 Full Syllabus Series', amountInr: 149, utrNumber: '436512908411', submittedAt: 'Today, 6:40 PM', status: 'pending', adminNote: '', screenshotLabel: 'payment-proofs/u-1/436512908411.jpg' },
  { id: 'pay-104', studentId: 'u-3', studentName: 'Sreya Dey', studentEmail: 'sreya.dey@gmail.com', seriesId: 's-wbjee', seriesTitle: 'WBJEE 2026 Mega Test Series', amountInr: 199, utrNumber: '436599881204', submittedAt: 'Today, 7:15 PM', status: 'pending', adminNote: '', screenshotLabel: 'payment-proofs/u-3/436599881204.jpg' },
  { id: 'pay-102', studentId: 'u-2', studentName: 'Riya Sen', studentEmail: 'riya.sen@gmail.com', seriesId: 's-jee', seriesTitle: 'JEE Main Mathematics Pro', amountInr: 299, utrNumber: '436100239845', submittedAt: '24 Dec 2026', status: 'approved', adminNote: 'Verified by Admin. Series unlocked.', screenshotLabel: 'payment-proofs/u-2/436100239845.jpg' },
];

const INITIAL_TICKETS: SupportTicketRow[] = [
  { id: 'tk-1', studentName: 'Sreya Dey', studentEmail: 'sreya.dey@gmail.com', category: 'Payment Issue', message: 'I paid ₹199 for WBJEE Mega Series 30 minutes ago. Please verify.', createdAt: 'Today, 7:45 PM', status: 'open', adminReply: '' },
  { id: 'tk-2', studentName: 'Aarav Das', studentEmail: 'aarav.das@gmail.com', category: 'Wrong Question', message: 'Check sign in Q4 of Calculus Core demo test.', createdAt: 'Yesterday', status: 'resolved', adminReply: 'Checked and confirmed correct. Thanks for reporting!' },
];

const INITIAL_NOTICES: AnnouncementRow[] = [
  { id: 'n-1', title: 'WBJEE 2026 Mock #1 Live!', body: 'Attempt the free demo test before Sunday 8 PM to see your live rank.', createdAt: '2h ago' },
  { id: 'n-2', title: 'UPI Verification Window', body: 'Payments can be submitted 24×7 and are manually verified within 24 hours.', createdAt: '3d ago' },
];

export default function AdminV1Panel() {
  const [health, setHealth] = useState<HealthState>({ state: 'checking' });
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dark, setDark] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [proofZoom, setProofZoom] = useState(1);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Connected state
  const [payments, setPayments] = useState<PaymentRow[]>(INITIAL_PAYMENTS);
  const [series, setSeries] = useState<SeriesRow[]>(INITIAL_SERIES);
  const [tests, setTests] = useState<TestPaperRow[]>(INITIAL_TESTS);
  const [questions, setQuestions] = useState<QuestionRow[]>(INITIAL_QUESTIONS);
  const [students, setStudents] = useState<StudentRow[]>(INITIAL_STUDENTS);
  const [tickets, setTickets] = useState<SupportTicketRow[]>(INITIAL_TICKETS);
  const [categories, setCategories] = useState(['Class 10', 'Class 11', 'Class 12', 'WBJEE', 'JEE', 'Boards']);
  const [notices, setNotices] = useState<AnnouncementRow[]>(INITIAL_NOTICES);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([
    { id: 'aud-1', action: 'PAYMENT_APPROVED', detail: 'Approved ₹299 for Riya Sen (JEE Main Mathematics Pro)', actor: 'Admin', at: '24 Dec 2026, 8:10 PM' },
    { id: 'aud-2', action: 'TICKET_RESOLVED', detail: 'Replied to Aarav Das (Wrong Question)', actor: 'Admin', at: 'Yesterday, 9:05 PM' },
  ]);

  // Modal & form states
  const [previewProof, setPreviewProof] = useState<PaymentRow | null>(null);
  const [rejectDraft, setRejectDraft] = useState<Record<string, string>>({});
  const [ticketReplyDraft, setTicketReplyDraft] = useState<Record<string, string>>({});
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedTestId, setSelectedTestId] = useState('t-1');
  const [newCategory, setNewCategory] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  // New series / test / question forms
  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesCat, setNewSeriesCat] = useState('Class 12');
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newTestSeriesId, setNewTestSeriesId] = useState('s-wbjee');
  const [newTestMins, setNewTestMins] = useState('60');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQTopic, setNewQTopic] = useState('Calculus');
  const [newQOpts, setNewQOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState(0);
  const [newQExp, setNewQExp] = useState('');

  // Settings (UPI + App Version)
  const [upiId, setUpiId] = useState('sbacademy@upi');
  const [payeeName, setPayeeName] = useState('SΣB Academy');
  const [windowLabel, setWindowLabel] = useState('Submit 24×7 • Approved within 24 hours');
  const [qrPath, setQrPath] = useState('payment-settings/sb-qr.png');
  const [latestVersion, setLatestVersion] = useState('1.0.0');
  const [minVersionCode, setMinVersionCode] = useState('1');
  const [apkUrl, setApkUrl] = useState('');

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const logAudit = useCallback((action: string, detail: string) => {
    const entry: AuditEntry = {
      id: `aud-${Date.now()}`,
      action,
      detail,
      actor: 'Admin',
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' • Today',
    };
    setAuditLog((prev) => [entry, ...prev]);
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

  // Derived connected KPIs
  const pendingCount = useMemo(() => payments.filter((p) => p.status === 'pending').length, [payments]);
  const totalRevenue = useMemo(
    () => payments.filter((p) => p.status === 'approved').reduce((acc, p) => acc + p.amountInr, 0),
    [payments]
  );
  const openTicketsCount = useMemo(() => tickets.filter((t) => t.status === 'open').length, [tickets]);
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  }, [students, studentSearch]);

  // Connected Actions
  const reviewPayment = (row: PaymentRow, approve: boolean) => {
    const note = approve
      ? 'Verified by Admin. Series unlocked.'
      : (rejectDraft[row.id]?.trim() || 'UTR / screenshot could not be matched. Please re-submit.');

    setPayments((prev) =>
      prev.map((p) => (p.id === row.id ? { ...p, status: approve ? 'approved' : 'rejected', adminNote: note } : p))
    );
    if (approve) {
      setStudents((prev) =>
        prev.map((st) =>
          st.id === row.studentId && !st.unlockedSeriesIds.includes(row.seriesId)
            ? { ...st, unlockedSeriesIds: [...st.unlockedSeriesIds, row.seriesId] }
            : st
        )
      );
      logAudit('PAYMENT_APPROVED', `Approved ₹${row.amountInr} for ${row.studentName} (${row.seriesTitle}) — Auto-unlocked`);
      flash(`Approved! ${row.studentName} now has access to ${row.seriesTitle}.`);
    } else {
      logAudit('PAYMENT_REJECTED', `Rejected UTR ${row.utrNumber} (${row.studentName}): ${note}`);
      flash('Payment rejected with reason note.');
    }
  };

  const toggleSeriesAccess = (s: SeriesRow) => {
    const nextType = s.accessType === 'free' ? 'paid' : 'free';
    setSeries((prev) =>
      prev.map((x) => (x.id === s.id ? { ...x, accessType: nextType, priceInr: nextType === 'paid' ? Math.max(x.priceInr, 149) : 0 } : x))
    );
    logAudit('SERIES_ACCESS_CHANGED', `${s.title} set to ${nextType.toUpperCase()}`);
    flash(`${s.title} is now ${nextType.toUpperCase()}.`);
  };

  const createSeries = () => {
    const title = newSeriesTitle.trim();
    if (!title) return flash('Enter series title first');
    const created: SeriesRow = { id: `s-${Date.now()}`, title, category: newSeriesCat, accessType: 'free', priceInr: 0, hasFreeDemo: true, isPublished: true };
    setSeries((prev) => [created, ...prev]);
    setNewSeriesTitle('');
    logAudit('SERIES_CREATED', `Created "${title}" (${newSeriesCat})`);
    flash('New test series created.');
  };

  const createTestPaper = () => {
    const title = newTestTitle.trim();
    if (!title) return flash('Enter test title first');
    const t: TestPaperRow = {
      id: `t-${Date.now()}`,
      seriesId: newTestSeriesId,
      title,
      durationMinutes: Math.max(5, Number.parseInt(newTestMins, 10) || 60),
      positiveMarks: 4,
      negativeMarks: 1,
      isFreeDemo: false,
      leaderboardReleased: true,
      scheduledStart: 'Live Now',
    };
    setTests((prev) => [t, ...prev]);
    setSelectedTestId(t.id);
    setNewTestTitle('');
    logAudit('TEST_CREATED', `Added test "${title}" (${t.durationMinutes} min)`);
    flash('Test paper added.');
  };

  const addQuestion = () => {
    if (!newQPrompt.trim() || newQOpts.some((o) => !o.trim())) return flash('Fill prompt and all 4 options');
    const q: QuestionRow = {
      id: `q-${Date.now()}`,
      testId: selectedTestId,
      topic: newQTopic.trim() || 'General',
      prompt: newQPrompt.trim(),
      options: [...newQOpts] as [string, string, string, string],
      correctIndex: newQCorrect,
      explanation: newQExp.trim(),
    };
    setQuestions((prev) => [...prev, q]);
    setNewQPrompt('');
    setNewQOpts(['', '', '', '']);
    setNewQExp('');
    logAudit('QUESTION_ADDED', `Added MCQ to test ${selectedTestId} (${q.topic})`);
    flash('MCQ added to test paper!');
  };

  const toggleStudentEntitlement = (studentId: string, seriesId: string) => {
    const st = students.find((x) => x.id === studentId);
    const sr = series.find((x) => x.id === seriesId);
    if (!st || !sr) return;
    const has = st.unlockedSeriesIds.includes(seriesId);
    setStudents((prev) =>
      prev.map((x) =>
        x.id === studentId
          ? { ...x, unlockedSeriesIds: has ? x.unlockedSeriesIds.filter((id) => id !== seriesId) : [...x.unlockedSeriesIds, seriesId] }
          : x
      )
    );
    logAudit(has ? 'ACCESS_REVOKED' : 'ACCESS_GRANTED', `${has ? 'Revoked' : 'Granted'} "${sr.title}" for ${st.name}`);
    flash(`${has ? 'Revoked' : 'Granted'} ${sr.title} for ${st.name}.`);
  };

  const resolveTicket = (tk: SupportTicketRow) => {
    const reply = ticketReplyDraft[tk.id]?.trim() || 'Resolved by Admin.';
    setTickets((prev) => prev.map((x) => (x.id === tk.id ? { ...x, status: 'resolved', adminReply: reply } : x)));
    logAudit('TICKET_RESOLVED', `Replied to ${tk.studentName} (${tk.category})`);
    flash('Reply sent & ticket resolved!');
  };

  const palette = dark
    ? {
        bg: '#070E1C',
        sidebar: '#0B1528',
        card: 'rgba(17, 28, 51, 0.94)',
        card2: '#172542',
        border: 'rgba(196, 181, 253, 0.16)',
        text: '#F8FAFF',
        muted: '#A3B1D1',
        okBg: 'rgba(6, 78, 59, 0.28)',
        okBorder: 'rgba(52, 211, 153, 0.35)',
        okFg: '#6EE7B7',
        warnBg: 'rgba(120, 53, 15, 0.3)',
        warnBorder: 'rgba(251, 191, 36, 0.45)',
        warnFg: '#FDE68A',
        pausedBg: 'rgba(127, 29, 29, 0.42)',
        pausedBorder: 'rgba(244, 114, 182, 0.5)',
        pausedFg: '#FECDD3',
      }
    : {
        bg: '#F3F5FB',
        sidebar: '#FFFFFF',
        card: '#FFFFFF',
        card2: '#EBF0FA',
        border: 'rgba(15, 23, 42, 0.12)',
        text: '#0F172A',
        muted: '#475569',
        okBg: 'rgba(16, 185, 129, 0.1)',
        okBorder: 'rgba(5, 150, 105, 0.35)',
        okFg: '#047857',
        warnBg: 'rgba(245, 158, 11, 0.12)',
        warnBorder: 'rgba(217, 119, 6, 0.35)',
        warnFg: '#92400E',
        pausedBg: 'rgba(225, 29, 72, 0.08)',
        pausedBorder: 'rgba(225, 29, 72, 0.35)',
        pausedFg: '#9F1239',
      };

  const card: React.CSSProperties = {
    background: palette.card,
    border: `1px solid ${palette.border}`,
    borderRadius: 16,
    padding: 16,
  };
  const inputStyle: React.CSSProperties = {
    padding: '8px 12px',
    borderRadius: 10,
    border: `1px solid ${palette.border}`,
    background: dark ? '#081120' : '#F8FAFF',
    color: palette.text,
    fontSize: 12,
  };
  const gradBtn: React.CSSProperties = {
    padding: '8px 14px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)',
    color: '#fff',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  };

  const navItems: Array<{ id: AdminTab; icon: string; label: string; badge?: number }> = [
    { id: 'overview', icon: '📊', label: 'Overview & Revenue' },
    { id: 'payments', icon: '💳', label: 'Payment Queue', badge: pendingCount },
    { id: 'series', icon: '📚', label: 'Test Series' },
    { id: 'tests', icon: '📝', label: 'Tests & Questions' },
    { id: 'students', icon: '👥', label: 'Students & Access' },
    { id: 'support', icon: '🎧', label: 'Support Tickets', badge: openTicketsCount },
    { id: 'categories', icon: '🏷️', label: 'Categories & Notices' },
    { id: 'settings', icon: '⚙️', label: 'UPI / QR & APK' },
    { id: 'audit', icon: '🛡️', label: 'Audit Log' },
  ];

  const selectedTestQuestions = questions.filter((q) => q.testId === selectedTestId);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: palette.bg, color: palette.text }}>
      {/* Collapsible Left Side Navigation Bar */}
      <aside
        style={{
          width: collapsed ? 76 : 256,
          flexShrink: 0,
          background: palette.sidebar,
          borderRight: `1px solid ${palette.border}`,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          transition: 'width 0.2s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', flexDirection: collapsed ? 'column' : 'row', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="36" height="36" style={{ borderRadius: 10, flexShrink: 0 }}>
              <defs>
                <linearGradient id="admNavAurora" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#2563eb" />
                  <stop offset="0.5" stopColor="#9333ea" />
                  <stop offset="1" stopColor="#db2777" />
                </linearGradient>
              </defs>
              <rect width="120" height="120" rx="25" fill="url(#admNavAurora)" />
              <g fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
                <path stroke="#fff" d="M33 42H20c-12 0-12 18 0 18h4c12 0 12 18 0 18H11" />
                <path stroke="#a5f3fc" d="M71 41H47l14 19-14 19h24" />
                <path stroke="#fff" d="M87 41v38h10c16 0 16-19 0-19H87m10 0c14 0 14-19 0-19H87" />
              </g>
            </svg>
            {!collapsed && (
              <div>
                <div style={{ fontWeight: 800, fontSize: 14, lineHeight: 1.15 }}>SΣB Academy</div>
                <div style={{ fontSize: 11, color: palette.muted }}>Admin v1.0</div>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setCollapsed((c) => !c)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} style={{ ...inputStyle, width: 32, height: 32, padding: 0, cursor: 'pointer' }}>
              {collapsed ? '»' : '«'}
            </button>
            <button onClick={() => setDark((d) => !d)} title="Toggle Light/Dark mode" style={{ ...inputStyle, width: 32, height: 32, padding: 0, cursor: 'pointer' }}>
              {dark ? '☀️' : '🌙'}
            </button>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {navItems.map((it) => {
            const active = tab === it.id;
            return (
              <button
                key={it.id}
                title={it.label}
                onClick={() => setTab(it.id)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: 'none',
                  background: active ? 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)' : 'transparent',
                  color: active ? '#fff' : palette.muted,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'space-between',
                  gap: 8,
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 14 }}>{it.icon}</span>
                  {!collapsed && <span>{it.label}</span>}
                </span>
                {!collapsed && typeof it.badge === 'number' && it.badge > 0 && (
                  <span style={{ padding: '1px 7px', borderRadius: 999, background: active ? 'rgba(255,255,255,0.25)' : palette.warnBg, color: active ? '#fff' : palette.warnFg, fontSize: 11 }}>
                    {it.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: `1px solid ${palette.border}` }}>
          <button
            onClick={() => setDevModalOpen(true)}
            title="Contact Developer"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 12,
              border: `1px solid ${palette.border}`,
              background: palette.card,
              color: palette.text,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              gap: 8,
            }}
          >
            <span>👨‍💻</span>
            {!collapsed && <span>Contact Developer</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={{ flex: 1, minWidth: 280, padding: '20px 20px 48px' }}>
      {/* Header */}
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{navItems.find((n) => n.id === tab)?.label}</h1>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: palette.muted }}>
            All tabs are interconnected: approvals auto-unlock student access, update revenue, and record audit logs.
          </p>
        </div>
        <button onClick={() => void checkHealth()} style={{ ...inputStyle, cursor: 'pointer', fontWeight: 600 }}>
          Retry DB Check
        </button>
      </header>

      {/* Supabase Health / Sleep Warning Banner */}
      {health.state === 'paused' && (
        <div style={{ ...card, borderColor: palette.pausedBorder, background: palette.pausedBg, color: palette.pausedFg, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>⚠️ Database (Supabase) is paused or unreachable</div>
          <p style={{ margin: '6px 0 10px', fontSize: 12 }}>{health.message} Open Supabase Dashboard and click <strong>Restore</strong>.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" style={{ ...gradBtn, textDecoration: 'none' }}>Open Supabase Dashboard</a>
            <button onClick={() => void checkHealth()} style={{ ...inputStyle, cursor: 'pointer' }}>Retry Check</button>
          </div>
        </div>
      )}
      {health.state === 'not_configured' && (
        <div style={{ ...card, borderColor: palette.warnBorder, background: palette.warnBg, color: palette.warnFg, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Preview Mode — Supabase env keys not connected yet</div>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>{health.message} All 9 Admin tabs work interactively with connected sample data.</p>
        </div>
      )}
      {health.state === 'healthy' && (
        <div style={{ ...card, borderColor: palette.okBorder, background: palette.okBg, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: palette.okFg }}>● Supabase app config reachable ({health.latencyMs}ms). Admin edits are local previews.</span>
          <span style={{ fontSize: 11, color: palette.muted }}>3-day keep-alive workflow enabled</span>
        </div>
      )}

      {/* Tab 1: Overview & Revenue */}
      {tab === 'overview' && (
        <section style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
            {[
              { label: 'Verified Revenue', value: `₹${totalRevenue}`, color: '#34D399' },
              { label: 'Pending Payments', value: String(pendingCount), color: '#FBBF24' },
              { label: 'Students', value: String(students.length), color: '#60A5FA' },
              { label: 'Series / Tests / Qs', value: `${series.length} / ${tests.length} / ${questions.length}`, color: '#C4B5FD' },
              { label: 'Open Support Tickets', value: String(openTicketsCount), color: '#F472B6' },
            ].map((stat) => (
              <div key={stat.label} style={card}>
                <div style={{ fontSize: 12, color: '#9AA6C4' }}>{stat.label}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: stat.color, marginTop: 4 }}>{stat.value}</div>
              </div>
            ))}
          </div>

          <div style={card}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Daily Test Attempts (Last 7 Days)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, alignItems: 'end', height: 110 }}>
              {[['Mon', 42], ['Tue', 58], ['Wed', 49], ['Thu', 76], ['Fri', 91], ['Sat', 120], ['Sun', 105]].map(([day, val]) => (
                <div key={day as string} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#9AA6C4', marginBottom: 4 }}>{val}</div>
                  <div style={{ height: `${Math.round(((val as number) / 120) * 68)}px`, borderRadius: 8, background: 'linear-gradient(180deg, #EC4899, #8B5CF6, #2563EB)' }} />
                  <div style={{ fontSize: 11, color: '#9AA6C4', marginTop: 4 }}>{day}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Tab 2: Payment Queue + Screenshot Zoom Modal */}
      {tab === 'payments' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {payments.map((row) => (
            <div key={row.id} style={card}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{row.seriesTitle} — ₹{row.amountInr}</div>
                  <div style={{ fontSize: 12, color: '#9AA6C4', marginTop: 2 }}>
                    {row.studentName} ({row.studentEmail}) • UTR: <code style={{ color: '#E9D5FF' }}>{row.utrNumber}</code> • {row.submittedAt}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button onClick={() => setPreviewProof(row)} style={{ ...inputStyle, cursor: 'pointer' }}>View Screenshot</button>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', background: row.status === 'approved' ? 'rgba(52,211,153,0.16)' : row.status === 'rejected' ? 'rgba(244,114,182,0.16)' : 'rgba(251,191,36,0.16)', color: row.status === 'approved' ? '#34D399' : row.status === 'rejected' ? '#F472B6' : '#FBBF24' }}>
                    {row.status}
                  </span>
                </div>
              </div>
              {row.status === 'pending' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <input value={rejectDraft[row.id] ?? ''} onChange={(e) => setRejectDraft((p) => ({ ...p, [row.id]: e.target.value }))} placeholder="Optional rejection reason..." style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
                  <button onClick={() => reviewPayment(row, true)} style={{ padding: '8px 14px', borderRadius: 10, border: 'none', background: '#10B981', color: '#06281E', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>Approve & Unlock</button>
                  <button onClick={() => reviewPayment(row, false)} style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid rgba(244,114,182,0.4)', background: 'rgba(244,114,182,0.15)', color: '#F9A8D4', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Reject</button>
                </div>
              ) : (
                <div style={{ marginTop: 8, fontSize: 12, color: '#9AA6C4' }}>{row.adminNote}</div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Tab 3: Test Series (Create + Free/Paid) */}
      {tab === 'series' && (
        <section style={{ display: 'grid', gap: 12 }}>
          <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input value={newSeriesTitle} onChange={(e) => setNewSeriesTitle(e.target.value)} placeholder="New Test Series title..." style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
            <select value={newSeriesCat} onChange={(e) => setNewSeriesCat(e.target.value)} style={inputStyle}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button onClick={createSeries} style={gradBtn}>+ Create Series</button>
          </div>
          {series.map((s) => {
            const count = tests.filter((t) => t.seriesId === s.id).length;
            return (
              <div key={s.id} style={{ ...card, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{s.title}</div>
                  <div style={{ fontSize: 12, color: '#9AA6C4' }}>{s.category} • {count} Tests</div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <button onClick={() => toggleSeriesAccess(s)} style={{ padding: '6px 12px', borderRadius: 999, border: 'none', background: s.accessType === 'free' ? 'rgba(52,211,153,0.18)' : 'rgba(244,114,182,0.18)', color: s.accessType === 'free' ? '#34D399' : '#F472B6', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>
                    {s.accessType.toUpperCase()}
                  </button>
                  {s.accessType === 'paid' && (
                    <input type="number" min={0} value={s.priceInr} onChange={(e) => setSeries((p) => p.map((x) => (x.id === s.id ? { ...x, priceInr: Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0) } : x)))} style={{ ...inputStyle, width: 82 }} />
                  )}
                  <button onClick={() => setSeries((p) => p.map((x) => (x.id === s.id ? { ...x, hasFreeDemo: !x.hasFreeDemo } : x)))} style={{ ...inputStyle, cursor: 'pointer' }}>{s.hasFreeDemo ? 'Demo ✓' : 'No Demo'}</button>
                  <button onClick={() => setSeries((p) => p.map((x) => (x.id === s.id ? { ...x, isPublished: !x.isPublished } : x)))} style={{ ...inputStyle, cursor: 'pointer' }}>{s.isPublished ? 'Published' : 'Draft'}</button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Tab 4: Tests & Questions Manager */}
      {tab === 'tests' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            <div style={{ ...card, display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Add Test Paper to Series</div>
              <select value={newTestSeriesId} onChange={(e) => setNewTestSeriesId(e.target.value)} style={inputStyle}>
                {series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={newTestTitle} onChange={(e) => setNewTestTitle(e.target.value)} placeholder="Test title (e.g. Mock #2)" style={{ ...inputStyle, flex: 1 }} />
                <input type="number" value={newTestMins} onChange={(e) => setNewTestMins(e.target.value)} style={{ ...inputStyle, width: 70 }} />
              </div>
              <button onClick={createTestPaper} style={gradBtn}>+ Add Test</button>
            </div>
            {tests.map((t) => (
              <div key={t.id} onClick={() => setSelectedTestId(t.id)} style={{ ...card, cursor: 'pointer', borderColor: selectedTestId === t.id ? '#8B5CF6' : 'rgba(196,181,253,0.16)' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{t.title}</div>
                <div style={{ fontSize: 11, color: '#9AA6C4', marginTop: 3 }}>
                  {t.durationMinutes} min • +{t.positiveMarks}/−{t.negativeMarks} • {questions.filter((q) => q.testId === t.id).length} Qs • Leaderboard: {t.leaderboardReleased ? 'ON' : 'OFF'}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setTests((p) => p.map((x) => (x.id === t.id ? { ...x, leaderboardReleased: !x.leaderboardReleased } : x)));
                    logAudit('LEADERBOARD_TOGGLED', `Leaderboard ${!t.leaderboardReleased ? 'enabled' : 'hidden'} for ${t.title}`);
                  }}
                  style={{ ...inputStyle, marginTop: 8, cursor: 'pointer' }}
                >
                  Toggle Leaderboard ({t.leaderboardReleased ? 'ON' : 'OFF'})
                </button>
              </div>
            ))}
          </div>

          <div style={{ ...card, display: 'grid', gap: 10, alignContent: 'start' }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Questions in Selected Test ({selectedTestQuestions.length})</div>
            <input value={newQTopic} onChange={(e) => setNewQTopic(e.target.value)} placeholder="Topic (e.g. Calculus)" style={inputStyle} />
            <textarea rows={2} value={newQPrompt} onChange={(e) => setNewQPrompt(e.target.value)} placeholder="Question prompt..." style={inputStyle} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[0, 1, 2, 3].map((i) => (
                <input
                  key={i}
                  value={newQOpts[i]}
                  onChange={(e) => {
                    const next = [...newQOpts] as [string, string, string, string];
                    next[i] = e.target.value;
                    setNewQOpts(next);
                  }}
                  placeholder={`Option ${['A', 'B', 'C', 'D'][i]}`}
                  style={inputStyle}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: '#9AA6C4' }}>Correct:</span>
              <select value={newQCorrect} onChange={(e) => setNewQCorrect(Number(e.target.value))} style={inputStyle}>
                <option value={0}>Option A</option>
                <option value={1}>Option B</option>
                <option value={2}>Option C</option>
                <option value={3}>Option D</option>
              </select>
              <input value={newQExp} onChange={(e) => setNewQExp(e.target.value)} placeholder="Short explanation..." style={{ ...inputStyle, flex: 1 }} />
            </div>
            <button onClick={addQuestion} style={gradBtn}>+ Add MCQ</button>
            <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
              {selectedTestQuestions.map((q, idx) => (
                <div key={q.id} style={{ padding: 10, borderRadius: 12, background: '#081120', border: '1px solid rgba(196,181,253,0.14)', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>Q{idx + 1}. {q.prompt}</strong>
                    <button onClick={() => setQuestions((p) => p.filter((x) => x.id !== q.id))} style={{ background: 'none', border: 'none', color: '#F472B6', cursor: 'pointer', fontSize: 11 }}>Delete</button>
                  </div>
                  <div style={{ color: '#34D399', marginTop: 4 }}>Correct: {q.options[q.correctIndex]} ({q.topic})</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Tab 5: Students & Manual Access Grant/Revoke */}
      {tab === 'students' && (
        <section style={{ display: 'grid', gap: 12 }}>
          <input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Search student by name or email..." style={{ ...inputStyle, maxWidth: 360 }} />
          {filteredStudents.map((st) => (
            <div key={st.id} style={{ ...card, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{st.name}</div>
                  <div style={{ fontSize: 12, color: '#9AA6C4' }}>{st.email} • Joined {st.joinedAt} • {st.attempts} attempts • {st.avgAccuracy}% accuracy</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {series.filter((s) => s.accessType === 'paid').map((sr) => {
                  const has = st.unlockedSeriesIds.includes(sr.id);
                  return (
                    <button
                      key={sr.id}
                      onClick={() => toggleStudentEntitlement(st.id, sr.id)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 999,
                        border: '1px solid rgba(196,181,253,0.2)',
                        background: has ? 'rgba(52,211,153,0.18)' : 'transparent',
                        color: has ? '#34D399' : '#9AA6C4',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {has ? `✓ ${sr.title} (Revoke)` : `+ Grant ${sr.title}`}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Tab 6: Support Tickets Inbox */}
      {tab === 'support' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {tickets.map((tk) => (
            <div key={tk.id} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{tk.category} — {tk.studentName}</div>
                  <div style={{ fontSize: 11, color: '#9AA6C4' }}>{tk.studentEmail} • {tk.createdAt}</div>
                </div>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: tk.status === 'resolved' ? 'rgba(52,211,153,0.16)' : 'rgba(251,191,36,0.16)', color: tk.status === 'resolved' ? '#34D399' : '#FBBF24' }}>
                  {tk.status.toUpperCase()}
                </span>
              </div>
              <p style={{ margin: '8px 0', fontSize: 12 }}>{tk.message}</p>
              {tk.status === 'open' ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  <input value={ticketReplyDraft[tk.id] ?? ''} onChange={(e) => setTicketReplyDraft((p) => ({ ...p, [tk.id]: e.target.value }))} placeholder="Write reply to student..." style={{ ...inputStyle, flex: 1 }} />
                  <button onClick={() => resolveTicket(tk)} style={gradBtn}>Reply & Resolve</button>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#6EE7B7' }}>Admin Reply: {tk.adminReply}</div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Tab 7: Categories & Announcements */}
      {tab === 'categories' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <div style={{ ...card, display: 'grid', gap: 12, alignContent: 'start' }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Dynamic Categories (App Filter Chips)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((c) => (
                <span key={c} style={{ padding: '6px 12px', borderRadius: 999, background: '#172542', fontSize: 12, fontWeight: 600 }}>{c}</span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. NEET or Class 9" style={{ ...inputStyle, flex: 1 }} />
              <button onClick={() => { if (!newCategory.trim()) return; setCategories((p) => [...p, newCategory.trim()]); logAudit('CATEGORY_ADDED', `Added "${newCategory.trim()}"`); setNewCategory(''); flash('Category added.'); }} style={gradBtn}>Add</button>
            </div>
          </div>

          <div style={{ ...card, display: 'grid', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Publish Announcement</div>
            <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Title" style={inputStyle} />
            <textarea rows={2} value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} placeholder="Message for students..." style={inputStyle} />
            <button onClick={() => { if (!noticeTitle.trim()) return; setNotices((p) => [{ id: `n-${Date.now()}`, title: noticeTitle, body: noticeBody, createdAt: 'Just now' }, ...p]); logAudit('NOTICE_PUBLISHED', noticeTitle); setNoticeTitle(''); setNoticeBody(''); flash('Published to app & web!'); }} style={gradBtn}>Publish Notice</button>
            {notices.map((n) => (
              <div key={n.id} style={{ padding: 10, borderRadius: 12, background: '#081120', fontSize: 12 }}>
                <strong>{n.title}</strong> <span style={{ color: '#9AA6C4' }}>• {n.createdAt}</span>
                <div style={{ color: '#9AA6C4', marginTop: 2 }}>{n.body}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab 8: UPI / QR & App Force-Update Version Control */}
      {tab === 'settings' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <div style={{ ...card, display: 'grid', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Dynamic UPI & QR Settings</div>
            <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="UPI ID" style={inputStyle} />
            <input value={payeeName} onChange={(e) => setPayeeName(e.target.value)} placeholder="Payee Name" style={inputStyle} />
            <input value={windowLabel} onChange={(e) => setWindowLabel(e.target.value)} placeholder="Verification Window" style={inputStyle} />
            <input value={qrPath} onChange={(e) => setQrPath(e.target.value)} placeholder="QR image storage path" style={inputStyle} />
            <button onClick={() => { logAudit('UPI_SETTINGS_UPDATED', `Updated UPI ID to ${upiId}`); flash('UPI settings saved!'); }} style={gradBtn}>Save UPI Settings</button>
          </div>
          <div style={{ ...card, display: 'grid', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Android APK Version & Force-Update</div>
            <input value={latestVersion} onChange={(e) => setLatestVersion(e.target.value)} placeholder="Latest version (e.g. 1.0.0)" style={inputStyle} />
            <input type="number" value={minVersionCode} onChange={(e) => setMinVersionCode(e.target.value)} placeholder="Min version code" style={inputStyle} />
            <input value={apkUrl} onChange={(e) => setApkUrl(e.target.value)} placeholder="APK download URL" style={inputStyle} />
            <button onClick={() => { logAudit('APP_VERSION_UPDATED', `Latest ${latestVersion} (min code ${minVersionCode})`); flash('App version config saved!'); }} style={gradBtn}>Save Version Config</button>
          </div>
        </section>
      )}

      {/* Tab 9: Audit Log */}
      {tab === 'audit' && (
        <section style={{ display: 'grid', gap: 10 }}>
          {auditLog.map((a) => (
            <div key={a.id} style={{ ...card, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <span style={{ padding: '2px 8px', borderRadius: 6, background: 'rgba(139,92,246,0.22)', color: '#E9D5FF', fontSize: 11, fontWeight: 700, marginRight: 8 }}>{a.action}</span>
                <span style={{ fontSize: 12 }}>{a.detail}</span>
              </div>
              <span style={{ fontSize: 11, color: '#9AA6C4' }}>{a.actor} • {a.at}</span>
            </div>
          ))}
        </section>
      )}

      {/* Zoomable Screenshot Modal */}
      {previewProof && (
        <div onClick={() => setPreviewProof(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 60 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 480, width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong>Payment Screenshot Proof (Zoomable)</strong>
              <button onClick={() => setPreviewProof(null)} style={{ background: 'none', border: 'none', color: palette.muted, cursor: 'pointer' }}>Close ✕</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <button onClick={() => setProofZoom((z) => Math.max(0.8, Number((z - 0.25).toFixed(2))))} style={{ ...inputStyle, cursor: 'pointer' }}>−</button>
              <input type="range" min={80} max={250} value={Math.round(proofZoom * 100)} onChange={(e) => setProofZoom(Number(e.target.value) / 100)} style={{ flex: 1 }} />
              <button onClick={() => setProofZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))} style={{ ...inputStyle, cursor: 'pointer' }}>+</button>
              <span style={{ fontSize: 12, fontFamily: 'monospace' }}>{Math.round(proofZoom * 100)}%</span>
              <button onClick={() => setProofZoom(1)} style={{ ...inputStyle, cursor: 'pointer' }}>Reset</button>
            </div>
            <div style={{ height: 240, overflow: 'auto', borderRadius: 14, padding: 20, background: dark ? '#081120' : '#F3F5FB', border: `1px dashed ${palette.border}`, textAlign: 'center', fontSize: 12, color: palette.muted }}>
              <div style={{ transform: `scale(${proofZoom})`, transformOrigin: 'top center', transition: 'transform 0.15s ease', display: 'inline-block', padding: 18, borderRadius: 14, background: '#fff', color: '#0F172A' }}>
                <div style={{ fontWeight: 800, fontSize: 20, color: '#059669' }}>₹{previewProof.amountInr}.00</div>
                <div style={{ fontSize: 11, marginTop: 4 }}>From: <strong>{previewProof.studentName}</strong></div>
                <div style={{ fontSize: 11, marginTop: 2 }}>UTR: <strong style={{ fontFamily: 'monospace', color: '#4338CA' }}>{previewProof.utrNumber}</strong></div>
                <div style={{ fontSize: 10, color: '#64748B', marginTop: 6 }}>{previewProof.screenshotLabel}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', right: 20, bottom: 20, padding: '10px 16px', borderRadius: 12, background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', fontSize: 12, fontWeight: 700, zIndex: 70 }}>
          {toast}
        </div>
      )}

      {/* Contact Developer Modal */}
      {devModalOpen && (
        <div onClick={() => setDevModalOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 65 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 420, width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong style={{ fontSize: 15 }}>Contact Developer</strong>
              <button onClick={() => setDevModalOpen(false)} style={{ background: 'none', border: 'none', color: palette.muted, cursor: 'pointer' }}>Close ✕</button>
            </div>
            <div style={{ padding: 16, borderRadius: 14, background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)', color: '#fff', marginBottom: 12 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>Kanan Pandit</div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>App & Web Developer • SΣB Academy v1.0</div>
            </div>
            <div style={{ display: 'grid', gap: 8, fontSize: 12 }}>
              <div style={{ ...inputStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>kananpandit02@gmail.com</span>
                <button onClick={() => { navigator.clipboard?.writeText('kananpandit02@gmail.com'); flash('Developer email copied!'); }} style={{ background: 'none', border: 'none', color: '#8B5CF6', fontWeight: 700, cursor: 'pointer' }}>Copy</button>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <a href="mailto:kananpandit02@gmail.com?subject=SB%20Academy%20Support" style={{ ...gradBtn, flex: 1, textAlign: 'center', textDecoration: 'none' }}>Email Developer</a>
                <a href="https://github.com/kananpandit02/sb-academy" target="_blank" rel="noreferrer" style={{ ...inputStyle, flex: 1, textAlign: 'center', textDecoration: 'none', fontWeight: 700 }}>GitHub Repo</a>
              </div>
            </div>
          </div>
        </div>
      )}
      </main>
    </div>
  );
}
