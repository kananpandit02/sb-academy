'use client';
import {academyChannel} from '../../../lib/academy-channel';
import VideoManager from './video-manager';
import ThumbnailPreview from './thumbnail-preview';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {QRCodeSVG} from 'qrcode.react';
import Students from './students';
import {changeAdmin,loadAdmin,proofUrl} from './actions';
import {importDocument} from '../account/document-import';
type HealthState =
  | { state: 'checking' }
  | { state: 'healthy'; latencyMs: number; checkedAt: string }
  | { state: 'not_configured'; message: string }
  | { state: 'paused'; message: string };

type AdminTab =
  | 'videos'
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
  isPublished: boolean;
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

type Snapshot = NonNullable<Awaited<ReturnType<typeof loadAdmin>>>;
export default function AdminV1Panel({initial,locale,canManageTeam}:{initial:Snapshot;locale:string;canManageTeam:boolean}) {
  const [snapshot,setSnapshot] = useState(initial);
  const {series,tests,questions,students,tickets,categories,notices,payments,auditLog,days,sections,clickSummary} = snapshot;
  const [health, setHealth] = useState<HealthState>({ state: 'checking' });
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dark, setDark] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [proofZoom, setProofZoom] = useState(1);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);



  // Modal & form states
  const [previewProof, setPreviewProof] = useState<PaymentRow | null>(null);
  const [rejectDraft, setRejectDraft] = useState<Record<string, string>>({});
  const [ticketReplyDraft, setTicketReplyDraft] = useState<Record<string, string>>({});
  const [testChoice,setSelectedTestId] = useState('');
  const selectedTestId = testChoice || tests[0]?.id || '';
  const [newCategory, setNewCategory] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  // New series / test / question forms
  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesCat,setNewSeriesCat]=useState(categories[0]??'');
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newTestSeriesId,setNewTestSeriesId]=useState('');
  const [newTestMins, setNewTestMins] = useState('60');
  const [newTestPos, setNewTestPos] = useState('4');
  const [newTestNeg, setNewTestNeg] = useState('1');
  const [studioCategory, setStudioCategory] = useState('All');
  const [questionMode, setQuestionMode] = useState<'manual' | 'upload'>('manual');
  const [quickSeriesOpen, setQuickSeriesOpen] = useState(false);
  const [previewExam, setPreviewExam] = useState<{
    test: TestPaperRow;
    questions: QuestionRow[];
    idx: number;
    answers: Record<string, number>;
    submitted: boolean;
    secondsLeft: number;
  } | null>(null);
  const [editingSeries, setEditingSeries] = useState<{id:string;title:string;category:string}|null>(null);
  const [editingTest, setEditingTest] = useState<{id:string;title:string;minutes:string;positive:string;negative:string}|null>(null);
  const [editingQ, setEditingQ] = useState<{id:string;topic:string;prompt:string;options:[string,string,string,string];correct:number;explanation:string}|null>(null);
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQTopic, setNewQTopic] = useState('Calculus');
  const [newQOpts, setNewQOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState(0);
  const [newQExp, setNewQExp] = useState('');

  // Settings (UPI + App Version)
  async function importQr(file?:File){
    if(!file)return;
    try{
      if(file.size>5*1024*1024||!['image/png','image/jpeg'].includes(file.type))throw Error();
      const bitmap=await createImageBitmap(file);
      const k=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=bitmap.width*k;canvas.height=bitmap.height*k;
      const ctx=canvas.getContext('2d')!;
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      const {default:decode}=await import('jsqr');
      const result=decode(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
      const uri=new URL(result?.data??'');
      const id=uri.searchParams.get('pa')?.trim();
      if(uri.protocol!=='upi:'||uri.host!=='pay'||!id)throw Error();
      setUpiId(id);setPayeeName(uri.searchParams.get('pn')??'');
      flash('Check the payee before saving. QR codes use the series price.');
    }catch{flash('Select a readable UPI QR in a JPG or PNG under 5 MB.');}
  }
  const [upiId,setUpiId]=useState<string>(initial.settings?.upi_id??'');
  const [payeeName,setPayeeName]=useState<string>(initial.settings?.payee_name??'');
  const [windowLabel,setWindowLabel]=useState<string>(initial.settings?.verification_window??'');
  const [latestVersion,setLatestVersion]=useState<string>(initial.config?.latest_version_name??'');
  const [minVersionCode,setMinVersionCode]=useState(String(initial.config?.min_version_code??1));
  const [apkUrl,setApkUrl]=useState<string>(initial.config?.apk_download_url??'');
  const [supportEmail,setSupportEmail]=useState<string>(initial.config?.support_email??'');
  const [supportPhone,setSupportPhone]=useState<string>(initial.config?.support_whatsapp??'');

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

  useEffect(() => {
    if (!previewExam || previewExam.submitted) return;
    const id = setInterval(() => {
      setPreviewExam((prev) => {
        if (!prev || prev.submitted) return prev;
        if (prev.secondsLeft <= 1) return { ...prev, secondsLeft: 0, submitted: true };
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [previewExam?.submitted, Boolean(previewExam)]);

  // Derived connected KPIs
  const pendingCount = useMemo(() => payments.filter((p) => p.status === 'pending').length, [payments]);
  const totalRevenue = useMemo(
    () => payments.filter((p) => p.status === 'approved').reduce((acc, p) => acc + p.amountInr, 0),
    [payments]
  );
  const openTicketsCount = useMemo(() => tickets.filter((t) => t.status === 'open').length, [tickets]);

  const [busy,setBusy] = useState(false);
  const [proof,setProof] = useState('');
  const [pricing,setPricing] = useState<Record<string,{paid:boolean;amount:string}>>({});
  const [seriesQuery,setSeriesQuery] = useState('');
  const [memberQuery,setMemberQuery] = useState('');
  async function refresh() {
    const next = await loadAdmin();
    if (!next) { window.location.reload(); return; }
    setSnapshot(next);
  }
  async function save(change:Parameters<typeof changeAdmin>[0], clear?:()=>void) {
    if (busy) return;
    setBusy(true);
    try {
      const error = await changeAdmin(change);
      if (error) return flash(error);
      clear?.();
      await refresh();
      flash('Saved to Supabase');
    } catch { flash('Could not confirm changes. Refresh before retrying.'); }
    finally { setBusy(false); }
  }
  async function viewProof(row:PaymentRow) {
    try {
      const url = await proofUrl(row.id);
      if (!url) return flash('Private proof unavailable');
      setProof(url);
      setPreviewProof(row);
    } catch { flash('Could not open proof'); }
  }
  function reviewPayment(row:PaymentRow,approve:boolean) {
    if (!window.confirm(approve ? 'Confirm the bank credit and unlock this series?' : 'Reject this payment?')) return;
    void save({kind:'payment',id:row.id,approve,note:approve?'':rejectDraft[row.id]??''});
  }
  const updateSeries = (s:SeriesRow,paid:boolean,published:boolean) =>
    save({kind:'access',id:s.id,price:s.priceInr,paid,published});
  const createSeries = () => save({kind:'series',title:newSeriesTitle,category:newSeriesCat || categories[0] || ''},()=>setNewSeriesTitle(''));
  const createTestPaper = () => save({kind:'test',series:newTestSeriesId||series[0]?.id,title:newTestTitle,minutes:Number(newTestMins),positive:Number(newTestPos),negative:Number(newTestNeg)},()=>setNewTestTitle(''));
  const addQuestion = () => save({kind:'question',test:selectedTestId,prompt:newQPrompt,topic:newQTopic,options:newQOpts,correct:newQCorrect,explanation:newQExp},()=>{
    setNewQPrompt('');setNewQOpts(['','','','']);setNewQExp('');
  });
  function toggleStudentEntitlement(student:string,series:string) {
    const active = !students.find(s=>s.id===student)?.unlockedSeriesIds.includes(series);
    if(window.confirm(active?'Grant access without payment?':'Revoke access?')) void save({kind:'grant',student,series,active});
  }
  const resolveTicket = (tk:SupportTicketRow) => save({kind:'ticket',id:tk.id,reply:ticketReplyDraft[tk.id]??''});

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
    padding: 18,
    fontSize: 14,
    minWidth: 0,
    boxSizing: 'border-box',
  };
  const inputStyle: React.CSSProperties = {
    padding: '10px 14px',
    borderRadius: 11,
    border: `1px solid ${palette.border}`,
    background: dark ? '#081120' : '#F8FAFF',
    color: palette.text,
    fontSize: 14,
    minWidth: 0,
    maxWidth: '100%',
    boxSizing: 'border-box',
  };
  const gradBtn: React.CSSProperties = {
    padding: '10px 16px',
    borderRadius: 11,
    border: 'none',
    background: 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
  };

  const navItems: Array<{ id: AdminTab; icon: string; label: string; badge?: number }> = [
    { id: 'overview', icon: '📊', label: 'Overview & Analytics' },
    { id: 'videos', icon: '▶', label: 'Video Management' },
    { id: 'tests', icon: '📝', label: 'Test Studio (Create & Publish)' },
    { id: 'series', icon: '📚', label: 'Packages & Series' },
    { id: 'payments', icon: '💳', label: 'Payment Queue', badge: pendingCount },
    { id: 'students', icon: '👥', label: 'Students & Access' },
    { id: 'support', icon: '🎧', label: 'Support Tickets', badge: openTicketsCount },
    { id: 'categories', icon: '🏷️', label: 'Categories, Notices & App' },
    { id: 'settings', icon: '⚙️', label: 'UPI / QR & APK' },
    { id: 'audit', icon: '🛡️', label: 'Audit Log' },
  ];

  const filteredStudioSeries = studioCategory === 'All' ? series : series.filter((s) => s.category === studioCategory);
  const filteredStudioSeriesIds = new Set(filteredStudioSeries.map((s) => s.id));
  const filteredStudioTests = studioCategory === 'All' ? tests : tests.filter((t) => filteredStudioSeriesIds.has(t.seriesId));
  const activeTest = tests.find((t) => t.id === selectedTestId) ?? null;
  const activeTestSeries = activeTest ? series.find((s) => s.id === activeTest.seriesId) : null;
  const selectedTestQuestions = questions.filter((q) => q.testId === selectedTestId);

  const tabDescriptions: Record<AdminTab, string> = {
    overview: 'Your live academy snapshot, quick actions, and 7-day click analytics.',
    videos: 'Review YouTube uploads and publish lessons by class, category and chapter.',
    payments: 'Review student UPI receipts, match UTR against bank credit, then approve to unlock.',
    series: 'Create Free or Paid test series, set ₹ price, publish, or jump straight to Test Studio.',
    tests: 'Pick a Category (e.g. Class 11) → Create Test → Add/Upload Questions → Publish Test, Result & Solutions.',
    students: 'View student progress, grant/revoke paid access, or manage account blocks.',
    support: 'Reply to student help requests and resolve open tickets.',
    categories: 'Manage categories, student announcements, and live app section toggles.',
    settings: 'Configure UPI QR payment details and Android APK update notifications.',
    audit: 'Review every recent admin action recorded in Mumbai Supabase.',
  };

  return (
    <div className="aurora-admin" data-dark={dark} data-small={collapsed} style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: dark ? `radial-gradient(circle at 92% 4%, rgba(124,58,237,0.16), transparent 34%), radial-gradient(circle at 18% 92%, rgba(236,72,153,0.10), transparent 38%), ${palette.bg}` : palette.bg, color: palette.text }}>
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
                <div style={{ fontSize: 11, color: palette.muted }}>Control Center</div>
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
                  fontSize: 13.5,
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
          {canManageTeam && (
            <a
              href={'/' + locale + '/admin-v1/team'}
              title={locale === 'bn' ? 'অ্যাডমিন ম্যানেজ' : locale === 'hi' ? 'एडमिन प्रबंधन' : 'Manage Admins'}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                border: `1px solid ${palette.border}`,
                background: palette.card2,
                color: palette.text,
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                gap: 10,
                marginTop: 6,
              }}
            >
              <span style={{ fontSize: 14 }}>👑</span>
              {!collapsed && (
                <span>{locale === 'bn' ? 'অ্যাডমিন ম্যানেজ' : locale === 'hi' ? 'एडमिन प्रबंधन' : 'Manage Admins'}</span>
              )}
            </a>
          )}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: 12, paddingBottom: 68, borderTop: `1px solid ${palette.border}` }}>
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
      <main id="main" style={{ flex: 1, minWidth: 280, padding: '22px 24px 52px', maxWidth: 1320, margin: '0 auto', width: '100%' }}>
      {/* Clean Context-Aware Header with Compact Live Pill */}
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18, paddingBottom: 14, borderBottom: `1px solid ${palette.border}` }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>{navItems.find((n) => n.id === tab)?.label}</h1>
          <p style={{ margin: '5px 0 0', fontSize: 14, color: palette.muted }}>
            {tabDescriptions[tab]}
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {health.state === 'healthy' && (
            <span style={{ padding: '6px 12px', borderRadius: 999, background: palette.okBg, border: `1px solid ${palette.okBorder}`, color: palette.okFg, fontSize: 11.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: '#10B981' }} />
              Live • {health.latencyMs}ms
            </span>
          )}
          <button style={{ ...inputStyle, cursor: 'pointer', fontWeight: 600 }} disabled={busy} onClick={()=>refresh().catch(()=>flash('Refresh failed'))}>
            {busy ? 'Saving…' : '↻ Refresh'}
          </button>
          <button onClick={() => void checkHealth()} style={{ ...inputStyle, cursor: 'pointer', fontWeight: 600 }}>
            DB Check
          </button>
        </div>
      </header>

      {/* Supabase Health / Sleep Warning Banner */}
      {health.state === 'paused' && (
        <div style={{ ...card, borderColor: palette.pausedBorder, background: palette.pausedBg, color: palette.pausedFg, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Could not verify the Supabase connection</div>
          <p style={{ margin: '6px 0 10px', fontSize: 12 }}>{health.message}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" style={{ ...gradBtn, textDecoration: 'none' }}>Open Supabase Dashboard</a>
            <button onClick={() => void checkHealth()} style={{ ...inputStyle, cursor: 'pointer' }}>Retry Check</button>
          </div>
        </div>
      )}
      {health.state === 'not_configured' && (
        <div style={{ ...card, borderColor: palette.warnBorder, background: palette.warnBg, color: palette.warnFg, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Supabase connection unavailable</div>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>{health.message}</p>
        </div>
      )}

      {/* Tab 1: Overview & Quick Actions */}
      {tab==='videos'&&<VideoManager series={series.filter(s=>s.accessType==='paid')} students={students} pricing={()=>setTab('series')}/>}
      {tab === 'overview' && (
        <section style={{ display: 'grid', gap: 16 }}>
          {/* Quick Action Cards */}
          <div style={{ ...card, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: dark ? 'linear-gradient(125deg, rgba(37,99,235,0.22), rgba(139,92,246,0.22), rgba(236,72,153,0.16))' : 'linear-gradient(125deg, #EEF2FF, #F5F3FF, #FDF2F8)' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>SΣB Academy · Quick Actions</div>
              <div style={{ fontSize: 12, color: palette.muted, marginTop: 2 }}>Jump straight to creating tests, adding questions, or reviewing payments.</div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button style={gradBtn} onClick={() => setTab('series')}>+ New Test Series</button>
              <button style={{ ...inputStyle, fontWeight: 700, cursor: 'pointer' }} onClick={() => setTab('tests')}>+ Add Test / Questions</button>
              <button style={{ ...inputStyle, fontWeight: 700, cursor: 'pointer' }} onClick={() => setTab('payments')}>
                Payments {pendingCount > 0 ? `(${pendingCount})` : ''}
              </button>
              <button style={{ ...inputStyle, fontWeight: 700, cursor: 'pointer' }} onClick={() => setTab('categories')}>Post Notice</button>
              <a href={academyChannel} target="_blank" rel="noopener noreferrer"
                style={{ ...gradBtn, background: '#bf2344', color: 'white', textDecoration: 'none' }}>
                View YouTube channel ↗
              </a>
            </div>
          </div>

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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
            <div style={card}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Daily Test Attempts (Last 7 Days)</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, alignItems: 'end', height: 110 }}>
                  {days.map(({day,count:val}) => (
                  <div key={day as string} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: '#9AA6C4', marginBottom: 4 }}>{val}</div>
                      <div style={{height:Math.round(val / Math.max(1,...days.map(d=>d.count))*68),background:'#8B5CF6',borderRadius:6}}/>
                      <div style={{fontSize:11,color:palette.muted}}>{day.slice(5)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={card}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Click Analytics — Where Users Clicked (7 Days)</div>
              {clickSummary.length === 0 ? (
                <p style={{ fontSize: 12, color: palette.muted, margin: 0 }}>No click events recorded yet. Web & Android clicks appear here automatically.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {clickSummary.map((item) => {
                    const max = Math.max(1, ...clickSummary.map((c) => c.total));
                    return (
                      <div key={item.eventKey} style={{ display: 'grid', gap: 3 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                          <span style={{ fontWeight: 600 }}>{item.eventKey.replaceAll('_', ' ')}</span>
                          <span style={{ color: palette.muted }}>{item.total} (Web {item.web} • App {item.android})</span>
                        </div>
                        <div style={{ height: 7, borderRadius: 999, background: palette.card2, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.round((item.total / max) * 100)}%`, height: '100%', background: 'linear-gradient(90deg, #2563EB, #8B5CF6, #EC4899)' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Tab 2: Payment Queue + Screenshot Zoom Modal */}
      {tab === 'payments' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {payments.length===0 && <p>No payment submissions yet.</p>}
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
                  <button onClick={() => viewProof(row)} style={{ ...inputStyle, cursor: 'pointer' }}>View Screenshot</button>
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
          <div style={card}>Create a paid series to sell a package. Attach lessons in Video Management and grant or revoke access in Students. Tests are optional.</div>
          <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input value={newSeriesTitle} onChange={(e) => setNewSeriesTitle(e.target.value)} placeholder="New Test Series title..." style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
            <select value={newSeriesCat} onChange={(e) => setNewSeriesCat(e.target.value)} style={inputStyle}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button onClick={createSeries} style={gradBtn}>+ Create Series</button>
          </div>
          <input type="search" style={inputStyle} aria-label="Find series" placeholder="Search series or category" value={seriesQuery} onChange={e=>setSeriesQuery(e.target.value)}/>
          {series.filter(s=>(s.title+' '+s.category).toLowerCase().includes(seriesQuery.trim().toLowerCase())).map((s) => {
            const papers = tests.filter(t=>t.seriesId===s.id);
            const count = papers.length;
            const isPaid = s.accessType === 'paid';
            const draftPaid=pricing[s.id]?.paid??isPaid;
            const amount=pricing[s.id]?.amount??(s.priceInr?String(s.priceInr):'');
            const valid=!draftPaid||(/^[0-9]+$/.test(amount)&&Number(amount)>0&&Number(amount)<=2147483647);
            const dirty=draftPaid!==isPaid||(draftPaid&&(!valid||Number(amount)!==s.priceInr));
            const members=students.filter(u=>u.unlockedSeriesIds.includes(s.id));
            return (
              <div key={s.id} style={{ ...card, display: 'grid', gap: 14 }}>
                {/* Row 1: Series Info + Clear Status & Price Badges */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 16 }}>{s.title}</span>
                      <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: palette.card2, border: `1px solid ${palette.border}`, color: palette.text }}>
                        {s.category}
                      </span>
                      <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 800, background: isPaid ? 'rgba(236,72,153,0.16)' : 'rgba(16,185,129,0.16)', color: isPaid ? '#F472B6' : '#34D399' }}>
                        {isPaid ? `PAID • ₹${s.priceInr}` : 'FREE'}
                      </span>
                      <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 800, background: s.isPublished ? palette.okBg : palette.warnBg, color: s.isPublished ? palette.okFg : palette.warnFg }}>
                        {s.isPublished ? '● LIVE' : 'DRAFT'}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: palette.muted }}>{count} Test Paper(s) inside this series</div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button style={gradBtn} onClick={() => { setNewTestSeriesId(s.id); const first = tests.find((t) => t.seriesId === s.id); if (first) setSelectedTestId(first.id); setTab('tests'); }}>
                      Open in Test Studio →
                    </button>
                  </div>
                </div>

                <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:12,paddingTop:12,borderTop:`1px solid ${palette.border}`}}>
                  <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
                    <select aria-label={s.title+' access'} style={inputStyle} disabled={busy}
                      value={draftPaid?'paid':'free'} onChange={e=>setPricing(old=>({...old,[s.id]:{paid:e.target.value==='paid',amount}}))}>
                      <option value="free">Free</option><option value="paid">Paid</option>
                    </select>
                    {draftPaid&&<label>₹ <input aria-label={s.title+' price in rupees'} style={{...inputStyle,width:110}}
                      value={amount} type="number" min={1} step={1} disabled={busy} placeholder="Price"
                      onChange={e=>setPricing(old=>({...old,[s.id]:{paid:true,amount:e.target.value}}))}/></label>}
                    <button style={{...gradBtn,opacity:(busy||!dirty||!valid) ? 0.5 : 1}} disabled={busy||!dirty||!valid}
                      onClick={()=>void save({kind:'access',id:s.id,paid:draftPaid,price:draftPaid?Number(amount):0,published:s.isPublished},()=>{
                        setPricing(old=>{const next={...old};delete next[s.id];return next;});
                      })}>Save pricing</button>
                    {dirty&&<button disabled={busy} style={inputStyle} onClick={()=>setPricing(old=>{const next={...old};delete next[s.id];return next;})}>Cancel</button>}
                    {!valid&&<small role="alert">Enter a whole rupee amount above zero.</small>}
                  </div>
                  <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
                    <button
                      style={s.isPublished ? inputStyle : { ...inputStyle, background: '#10B981', color: '#06281E', borderColor: 'transparent', fontWeight: 800, cursor: 'pointer' }}
                      disabled={busy||dirty} title={dirty?'Save or cancel the pricing change first':undefined}
                      onClick={() => updateSeries(s, isPaid, !s.isPublished)}
                    >
                      {s.isPublished ? 'Unpublish' : 'Publish Live'}
                    </button>
                    <button style={{ ...inputStyle, cursor: 'pointer' }} onClick={() => setEditingSeries({ id: s.id, title: s.title, category: s.category })}>
                      ✏️ Edit
                    </button>
                    <button
                      style={{ ...inputStyle, color: '#F472B6', borderColor: 'rgba(244,114,182,0.35)', cursor: 'pointer' }}
                      onClick={() => { if (confirm(`Delete series "${s.title}" and all its tests?`)) void save({ kind: 'deleteSeries', id: s.id }); }}
                    >
                      🗑 Delete
                    </button>
                  </div>
                </div>

                <details>
                  <summary style={{cursor:'pointer',fontWeight:700}}>Included tests ({count}) · {isPaid?members.length+' active grants':'Free access'}</summary>
                  <ul>{papers.map(t=><li key={t.id}>{t.title} · {t.isPublished?'Live':'Draft'}{isPaid&&t.isFreeDemo?' · Free demo':''}</li>)}</ul>
                  {isPaid&&<>
                    <input type="search" style={{...inputStyle,width:'100%'}} placeholder="Find student by name or email" aria-label={'Student access for '+s.title}
                      value={memberQuery} onChange={e=>setMemberQuery(e.target.value)}/>
                    <div style={{maxHeight:255,overflowY:'auto'}}>
                     {(memberQuery.trim()?students.filter(u=>(u.name+' '+u.email).toLowerCase().includes(memberQuery.trim().toLowerCase())):members).map(u=>{
                       const active=u.unlockedSeriesIds.includes(s.id);
                       const payment=payments.find(p=>p.studentId===u.id&&p.seriesId===s.id);
                       return <div key={u.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',paddingBlock:8}}>
                        <span>{u.name} · {u.email}{u.blocked?' · Blocked':''}
                          {payment&&<small> · ₹{payment.amountInr} {payment.status}</small>}</span>
                        <button style={inputStyle} disabled={busy} onClick={()=>toggleStudentEntitlement(u.id,s.id)}>{active?'Revoke':'Grant'} access</button>
                       </div>;
                     })}
                    </div>
                  </>}
                </details>
                <ThumbnailPreview series={s}/>
                {editingSeries && editingSeries.id===s.id && (
                  <div style={{width:'100%',display:'flex',flexWrap:'wrap',gap:8,marginTop:4,paddingTop:10,borderTop:`1px solid ${palette.border}`}}>
                    <input value={editingSeries.title} onChange={e=>setEditingSeries(p=>p?{...p,title:e.target.value}:null)} placeholder="Series title..." style={{...inputStyle,flex:1,minWidth:180}} />
                    <select value={editingSeries.category} onChange={e=>setEditingSeries(p=>p?{...p,category:e.target.value}:null)} style={inputStyle}>
                      {categories.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <button style={gradBtn} onClick={()=>save({kind:'editSeries',id:editingSeries.id,title:editingSeries.title,category:editingSeries.category},()=>setEditingSeries(null))}>Save Series</button>
                    <button style={inputStyle} onClick={()=>setEditingSeries(null)}>Cancel</button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Tab 4: Pro Test Studio (Category -> Series -> Test -> Questions -> Publish & Results) */}
      {tab === 'tests' && (
        <section style={{ display: 'grid', gap: 14 }}>
          {/* Clean 3-Step Visual Guide + Category Filter */}
          <div style={{ ...card, display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottom: `1px solid ${palette.border}` }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                <span style={{ padding: '5px 12px', borderRadius: 999, background: palette.card2, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>1. Pick Class / Category</span>
                <span style={{ color: palette.muted }}>→</span>
                <span style={{ padding: '5px 12px', borderRadius: 999, background: palette.card2, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>2. Create or Click Exam</span>
                <span style={{ color: palette.muted }}>→</span>
                <span style={{ padding: '5px 12px', borderRadius: 999, background: palette.card2, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>3. Add Questions & Publish</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={inputStyle} onClick={() => setQuickSeriesOpen((o) => !o)}>
                  {quickSeriesOpen ? '✕ Close' : '+ New Series / Batch'}
                </button>
                <button style={inputStyle} onClick={() => setTab('series')}>Manage Pricing →</button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: palette.muted, marginRight: 4 }}>Class / Category:</span>
              {['All', ...categories].map((cat) => {
                const activeCat = studioCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setStudioCategory(cat);
                      if (cat !== 'All') {
                        setNewSeriesCat(cat);
                        const match = series.find((s) => s.category === cat);
                        if (match) setNewTestSeriesId(match.id);
                      }
                    }}
                    style={{
                      padding: '6px 13px',
                      borderRadius: 999,
                      border: `1px solid ${activeCat ? 'transparent' : palette.border}`,
                      background: activeCat ? 'linear-gradient(135deg, #2563EB, #8B5CF6, #EC4899)' : palette.card2,
                      color: activeCat ? '#fff' : palette.text,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {quickSeriesOpen && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 10, borderTop: `1px solid ${palette.border}`, alignItems: 'center' }}>
                <select value={newSeriesCat} onChange={(e) => setNewSeriesCat(e.target.value)} style={inputStyle}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={newSeriesTitle} onChange={(e) => setNewSeriesTitle(e.target.value)} placeholder="Batch / Series name (e.g. Class 12 Full Mock)..." style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
                <button onClick={() => { createSeries(); setQuickSeriesOpen(false); }} style={gradBtn}>+ Create Series</button>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 18, alignItems: 'start' }}>
            {/* Left Column: Create Exam + Clean Exam List */}
            <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
              <div style={{ ...card, display: 'grid', gap: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 15 }}>+ Create New Exam</div>
                <label style={{ display: 'grid', gap: 4, fontSize: 11.5, color: palette.muted }}>
                  Batch / Series
                  <select
                    value={(filteredStudioSeries.some((s) => s.id === newTestSeriesId) ? newTestSeriesId : filteredStudioSeries[0]?.id) || ''}
                    onChange={(e) => setNewTestSeriesId(e.target.value)}
                    style={inputStyle}
                  >
                    {filteredStudioSeries.length === 0 ? (
                      <option value="">No series in {studioCategory} — click "+ New Series / Batch" above</option>
                    ) : (
                      filteredStudioSeries.map((s) => <option key={s.id} value={s.id}>{s.category} • {s.title} ({s.accessType.toUpperCase()})</option>)
                    )}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 11.5, color: palette.muted }}>
                  Exam Title
                  <input value={newTestTitle} onChange={(e) => setNewTestTitle(e.target.value)} placeholder="e.g. Chapter 1: Calculus Mock Test" style={inputStyle} />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <label style={{ display: 'grid', gap: 4, fontSize: 11, color: palette.muted }}>
                    Time (Min)
                    <input type="number" min={1} value={newTestMins} onChange={(e) => setNewTestMins(e.target.value)} style={inputStyle} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 11, color: palette.muted }}>
                    Right (+Marks)
                    <input type="number" step="0.5" min={0} value={newTestPos} onChange={(e) => setNewTestPos(e.target.value)} style={inputStyle} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 11, color: palette.muted }}>
                    Wrong (−Neg)
                    <input type="number" step="0.25" min={0} value={newTestNeg} onChange={(e) => setNewTestNeg(e.target.value)} style={inputStyle} />
                  </label>
                </div>
                <button
                  disabled={filteredStudioSeries.length === 0}
                  onClick={() => {
                    const targetSeries = (filteredStudioSeries.some((s) => s.id === newTestSeriesId) ? newTestSeriesId : filteredStudioSeries[0]?.id) || '';
                    if (!targetSeries) return;
                    void save({ kind: 'test', series: targetSeries, title: newTestTitle, minutes: Number(newTestMins), positive: Number(newTestPos), negative: Number(newTestNeg) }, () => setNewTestTitle(''));
                  }}
                  style={gradBtn}
                >
                  + Create Exam
                </button>
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, color: palette.muted, paddingLeft: 2 }}>
                Your Exams ({filteredStudioTests.length}) — click one to manage
              </div>

              {filteredStudioTests.length === 0 && (
                <div style={{ ...card, fontSize: 12, color: palette.muted }}>
                  No exams in <strong>{studioCategory}</strong> yet. Create one above!
                </div>
              )}

              {filteredStudioTests.map((t) => {
                const parent = series.find((s) => s.id === t.seriesId);
                const active = selectedTestId === t.id;
                const qCount = questions.filter((q) => q.testId === t.id).length;
                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTestId(t.id)}
                    style={{
                      ...card,
                      cursor: 'pointer',
                      borderColor: active ? '#8B5CF6' : palette.border,
                      boxShadow: active ? '0 0 0 1px rgba(139,92,246,0.5)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11, color: palette.muted }}>{parent?.category ?? 'Category'} • {parent?.title ?? 'Series'}</div>
                        <div style={{ fontWeight: 800, fontSize: 14.5, marginTop: 2 }}>{t.title}</div>
                      </div>
                      <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 800, background: t.isPublished ? palette.okBg : palette.warnBg, color: t.isPublished ? palette.okFg : palette.warnFg }}>
                        {t.isPublished ? '● LIVE' : 'DRAFT'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 11.5, color: palette.muted, marginTop: 8 }}>
                      <span>⏱ {t.durationMinutes} min</span>
                      <span>+{t.positiveMarks} / −{t.negativeMarks}</span>
                      <span style={{ color: palette.text, fontWeight: 600 }}>{qCount} Questions</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Column: Selected Test Controls + Question Builder + Question List */}
            <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
              {!activeTest ? (
                <div style={{ ...card, padding: 28, textAlign: 'center', color: palette.muted }}>
                  <div style={{ fontSize: 24, marginBottom: 6 }}>📝</div>
                  <strong style={{ color: palette.text, fontSize: 15 }}>Select or Create a Test Paper</strong>
                  <p style={{ fontSize: 12, marginTop: 6 }}>Pick any test on the left to add questions, edit marks, publish the test, or release results & solutions.</p>
                </div>
              ) : (
                <>
                  {/* Transparent 3-Step Publish & Release Control Panel */}
                  <div style={{ ...card, display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11, color: palette.muted }}>{activeTestSeries?.category} • {activeTestSeries?.title}</div>
                        <h2 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 800 }}>{activeTest.title}</h2>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button
                          style={{ ...inputStyle, cursor: 'pointer', fontWeight: 700, background: palette.card2, borderColor: '#38BDF8', color: '#38BDF8' }}
                          onClick={() => {
                            if (selectedTestQuestions.length === 0) return flash('Add at least 1 question before previewing.');
                            setPreviewExam({
                              test: activeTest,
                              questions: selectedTestQuestions,
                              idx: 0,
                              answers: {},
                              submitted: false,
                              secondsLeft: Math.max(60, activeTest.durationMinutes * 60),
                            });
                          }}
                        >
                          👁️ Test Myself
                        </button>
                        <button style={inputStyle} onClick={() => setEditingTest({ id: activeTest.id, title: activeTest.title, minutes: String(activeTest.durationMinutes), positive: String(activeTest.positiveMarks), negative: String(activeTest.negativeMarks) })}>✏️ Edit Test</button>
                        <button style={{ ...inputStyle, color: '#F472B6' }} onClick={() => { if (confirm(`Delete test "${activeTest.title}"?`)) void save({ kind: 'deleteTest', id: activeTest.id }, () => setSelectedTestId('')); }}>🗑 Delete</button>
                      </div>
                    </div>

                    {editingTest && editingTest.id === activeTest.id && (
                      <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 12, background: palette.card2, border: `1px solid ${palette.border}` }}>
                        <input value={editingTest.title} onChange={(e) => setEditingTest((p) => (p ? { ...p, title: e.target.value } : null))} placeholder="Test title" style={inputStyle} />
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          <label style={{ fontSize: 11, color: palette.muted }}>Min <input type="number" min={1} value={editingTest.minutes} onChange={(e) => setEditingTest((p) => (p ? { ...p, minutes: e.target.value } : null))} style={{ ...inputStyle, width: 68 }} /></label>
                          <label style={{ fontSize: 11, color: palette.muted }}>+Marks <input type="number" step="0.5" min={0} value={editingTest.positive} onChange={(e) => setEditingTest((p) => (p ? { ...p, positive: e.target.value } : null))} style={{ ...inputStyle, width: 62 }} /></label>
                          <label style={{ fontSize: 11, color: palette.muted }}>−Neg <input type="number" step="0.25" min={0} value={editingTest.negative} onChange={(e) => setEditingTest((p) => (p ? { ...p, negative: e.target.value } : null))} style={{ ...inputStyle, width: 62 }} /></label>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button style={gradBtn} onClick={() => save({ kind: 'editTest', id: editingTest.id, title: editingTest.title, minutes: Number(editingTest.minutes), positive: Number(editingTest.positive), negative: Number(editingTest.negative) }, () => setEditingTest(null))}>Save Changes</button>
                          <button style={inputStyle} onClick={() => setEditingTest(null)}>Cancel</button>
                        </div>
                      </div>
                    )}

                    {/* Clear 4-Switch Release Strip */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: 8 }}>
                      <button
                        onClick={() => save({ kind: 'publish', id: activeTest.id, published: !activeTest.isPublished, demo: activeTest.isFreeDemo, leaderboard: activeTest.leaderboardReleased })}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: `1px solid ${activeTest.isPublished ? palette.okBorder : 'transparent'}`,
                          background: activeTest.isPublished ? palette.okBg : '#10B981',
                          color: activeTest.isPublished ? palette.okFg : '#06281E',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 10, opacity: 0.8 }}>1. TEST STATUS</div>
                        <div>{activeTest.isPublished ? '● Live (Unpublish)' : 'Publish Test →'}</div>
                      </button>

                      <button
                        onClick={() => save({ kind: 'publish', id: activeTest.id, published: activeTest.isPublished, demo: activeTest.isFreeDemo, leaderboard: !activeTest.leaderboardReleased })}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: `1px solid ${activeTest.leaderboardReleased ? palette.okBorder : palette.border}`,
                          background: activeTest.leaderboardReleased ? palette.okBg : palette.card2,
                          color: activeTest.leaderboardReleased ? palette.okFg : palette.text,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 10, opacity: 0.75 }}>2. RESULT / RANK</div>
                        <div>{activeTest.leaderboardReleased ? '🏆 Published' : 'Publish Result'}</div>
                      </button>

                      <button
                        onClick={() => { if (activeTest.solutions || confirm('Release correct answers and explanations to students who have submitted this paper?')) void save({ kind: 'solutions', id: activeTest.id, enabled: !activeTest.solutions }); }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: `1px solid ${activeTest.solutions ? palette.okBorder : palette.border}`,
                          background: activeTest.solutions ? palette.okBg : palette.card2,
                          color: activeTest.solutions ? palette.okFg : palette.text,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 10, opacity: 0.75 }}>3. SOLUTIONS</div>
                        <div>{activeTest.solutions ? '💡 Released' : 'Release Solutions'}</div>
                      </button>

                      <button
                        onClick={() => save({ kind: 'publish', id: activeTest.id, published: activeTest.isPublished, demo: !activeTest.isFreeDemo, leaderboard: activeTest.leaderboardReleased })}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: `1px solid ${activeTest.isFreeDemo ? 'rgba(56,189,248,0.45)' : palette.border}`,
                          background: activeTest.isFreeDemo ? 'rgba(56,189,248,0.14)' : palette.card2,
                          color: activeTest.isFreeDemo ? '#38BDF8' : palette.text,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 10, opacity: 0.75 }}>4. ACCESS</div>
                        <div>{activeTest.isFreeDemo ? '★ Free Demo ON' : 'Paid / Normal'}</div>
                      </button>
                    </div>
                  </div>

                  {/* Clean Question Builder (Write Manually OR Upload PDF/DOCX/Excel) */}
                  <div style={{ ...card, display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>2. Add Questions ({selectedTestQuestions.length})</div>
                      <div style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 10, background: palette.card2, border: `1px solid ${palette.border}` }}>
                        <button
                          onClick={() => setQuestionMode('manual')}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: questionMode === 'manual' ? 'linear-gradient(135deg, #2563EB, #8B5CF6)' : 'transparent',
                            color: questionMode === 'manual' ? '#fff' : palette.muted,
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ✍️ Write Question
                        </button>
                        <button
                          onClick={() => setQuestionMode('upload')}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: questionMode === 'upload' ? 'linear-gradient(135deg, #2563EB, #8B5CF6)' : 'transparent',
                            color: questionMode === 'upload' ? '#fff' : palette.muted,
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          📄 Upload PDF / DOCX / Excel
                        </button>
                      </div>
                    </div>

                    {questionMode === 'upload' ? (
                      <label style={{ padding: 18, borderRadius: 12, border: `1px dashed ${palette.border}`, background: palette.card2, display: 'grid', gap: 8, justifyItems: 'center', textAlign: 'center', cursor: 'pointer' }}>
                        <strong style={{ fontSize: 13 }}>📄 Select .pdf, .docx, or .xlsx to bulk-import questions into "{activeTest.title}"</strong>
                        <span style={{ fontSize: 11.5, color: palette.muted }}>Default topic below will be tagged if not specified in the file.</span>
                        <input
                          type="file"
                          accept=".pdf,.docx,.xlsx"
                          disabled={busy}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const parsed = await importDocument(file);
                              const items = parsed.map((q) => ({
                                topic: newQTopic.trim() || 'General',
                                prompt: q.prompt,
                                options: q.options.length === 4 ? q.options : ['Option A', 'Option B', 'Option C', 'Option D'],
                                correct: typeof q.correct === 'number' && q.correct >= 0 && q.correct <= 3 ? q.correct : 0,
                                explanation: '',
                              }));
                              await save({ kind: 'bulkQuestions', test: activeTest.id, items });
                              flash(`Imported ${items.length} question(s) from ${file.name}`);
                            } catch (err) {
                              flash(err instanceof Error ? err.message : 'Could not import document.');
                            }
                          }}
                        />
                      </label>
                    ) : (
                      <div style={{ display: 'grid', gap: 8 }}>
                        <input value={newQTopic} onChange={(e) => setNewQTopic(e.target.value)} placeholder="Topic / Chapter (e.g. Calculus, Algebra)" style={inputStyle} />
                        <textarea rows={2} value={newQPrompt} onChange={(e) => setNewQPrompt(e.target.value)} placeholder="Write your question here..." style={inputStyle} />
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
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 12, color: palette.muted }}>Correct:</span>
                          <select value={newQCorrect} onChange={(e) => setNewQCorrect(Number(e.target.value))} style={inputStyle}>
                            <option value={0}>Option A</option>
                            <option value={1}>Option B</option>
                            <option value={2}>Option C</option>
                            <option value={3}>Option D</option>
                          </select>
                          <input value={newQExp} onChange={(e) => setNewQExp(e.target.value)} placeholder="Solution / explanation (shown when solutions are released)..." style={{ ...inputStyle, flex: 1, minWidth: 180 }} />
                        </div>
                        <button onClick={addQuestion} style={gradBtn}>+ Save Question to "{activeTest.title}"</button>
                      </div>
                    )}

                    {/* Questions List */}
                    <div style={{ display: 'grid', gap: 10, marginTop: 6 }}>
                      {selectedTestQuestions.map((q, idx) => (
                        <div key={q.id} style={{ padding: 14, borderRadius: 12, background: dark ? '#081120' : '#F8FAFF', border: `1px solid ${palette.border}`, fontSize: 13.5 }}>
                  {editingQ && editingQ.id===q.id ? (
                    <div style={{display:'grid',gap:6}}>
                      <input value={editingQ.topic} onChange={e=>setEditingQ(p=>p?{...p,topic:e.target.value}:null)} placeholder="Topic" style={inputStyle} />
                      <textarea rows={2} value={editingQ.prompt} onChange={e=>setEditingQ(p=>p?{...p,prompt:e.target.value}:null)} placeholder="Question prompt" style={inputStyle} />
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>
                        {[0,1,2,3].map(i=>(
                          <input key={i} value={editingQ.options[i]} onChange={e=>setEditingQ(p=>{if(!p)return null;const next=[...p.options] as [string,string,string,string];next[i]=e.target.value;return {...p,options:next};})} placeholder={`Option ${['A','B','C','D'][i]}`} style={inputStyle} />
                        ))}
                      </div>
                      <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}>
                        <select value={editingQ.correct} onChange={e=>setEditingQ(p=>p?{...p,correct:Number(e.target.value)}:null)} style={inputStyle}>
                          <option value={0}>Option A</option><option value={1}>Option B</option><option value={2}>Option C</option><option value={3}>Option D</option>
                        </select>
                        <input value={editingQ.explanation} onChange={e=>setEditingQ(p=>p?{...p,explanation:e.target.value}:null)} placeholder="Explanation" style={{...inputStyle,flex:1}} />
                      </div>
                      <div style={{display:'flex',gap:6}}>
                        <button style={gradBtn} onClick={()=>save({kind:'editQuestion',id:editingQ.id,topic:editingQ.topic,prompt:editingQ.prompt,options:editingQ.options,correct:editingQ.correct,explanation:editingQ.explanation},()=>setEditingQ(null))}>Save Question</button>
                        <button style={inputStyle} onClick={()=>setEditingQ(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'start' }}>
                        <strong>Q{idx + 1}. {q.prompt}</strong>
                        <div style={{display:'flex',gap:4,flexShrink:0}}>
                          <button style={inputStyle} onClick={()=>setEditingQ({id:q.id,topic:q.topic,prompt:q.prompt,options:[...q.options] as [string,string,string,string],correct:q.correctIndex,explanation:q.explanation||''})}>Edit</button>
                          <button style={{...inputStyle,color:'#F472B6'}} onClick={()=>{if(confirm('Delete draft question?')) void save({kind:'deleteQuestion',id:q.id})}}>Delete</button>
                        </div>
                      </div>
                      <div style={{ color: '#10B981', marginTop: 4 }}>Correct: {q.options[q.correctIndex]} ({q.topic})</div>
                    </>
                  )}
                </div>
              ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Tab 5: Students & Manual Access Grant/Revoke */}
      {tab === 'students' && <Students data={snapshot} dark={dark} busy={busy} flash={flash}
        grant={toggleStudentEntitlement} block={(id,blocked)=>void save({kind:'block',id,blocked})}/>}

      {/* Tab 6: Support Tickets Inbox */}
      {tab === 'support' && (
        <section style={{ display: 'grid', gap: 12 }}>
          {tickets.length===0 && <p>No support tickets yet.</p>}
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
            <div style={{ fontWeight: 800, fontSize: 15 }}>Dynamic Categories (App Filter Chips)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((c) => (
                <span key={c} style={{ padding: '6px 13px', borderRadius: 999, background: palette.card2, border: `1px solid ${palette.border}`, color: palette.text, fontSize: 13, fontWeight: 600 }}>{c}</span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. NEET or Class 9" style={{ ...inputStyle, flex: 1 }} />
              <button style={gradBtn} onClick={()=>save({kind:'category',name:newCategory},()=>setNewCategory(''))}>Add</button>
            </div>
          </div>

          <div style={{ ...card, display: 'grid', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Publish Announcement</div>
            <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Title" style={inputStyle} />
            <textarea rows={2} value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} placeholder="Message for students..." style={inputStyle} />
              <button style={gradBtn} onClick={()=>save({kind:'notice',title:noticeTitle,body:noticeBody},()=>{setNoticeTitle('');setNoticeBody('')})}>Publish notice</button>
            {notices.map((n) => (
              <div key={n.id} style={{ padding: 10, borderRadius: 12, background: dark ? '#081120' : '#F3F5FB', fontSize: 12, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                <div>
                  <strong>{n.title}</strong> <span style={{ color: palette.muted }}>• {n.createdAt}</span>
                  <div style={{ color: palette.muted, marginTop: 2 }}>{n.body}</div>
                </div>
                <button style={{...inputStyle,color:'#F472B6'}} onClick={()=>{if(confirm(`Delete notice "${n.title}"?`)) void save({kind:'deleteNotice',id:n.id})}}>Delete</button>
              </div>
            ))}
          </div>

          <div style={{ ...card, display: 'grid', gap: 10, alignContent: 'start' }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>App & Web Sections (ON / OFF)</div>
            <p style={{ fontSize: 12, color: palette.muted, margin: 0 }}>Student menus and catalog visibility update on refresh. Hiding a section keeps purchases and existing access intact.</p>
            {!sections.length&&<p role="alert">No visibility settings loaded. Check section permissions and migrations.</p>}
            {sections.map((sec) => (
              <div key={sec.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 12, background: dark ? '#081120' : '#F3F5FB', fontSize: 12 }}>
                <span style={{ fontWeight: 600 }}>{sec.label}</span>
                <button
                  style={{
                    ...inputStyle,
                    cursor: 'pointer',
                    fontWeight: 700,
                    background: sec.enabled ? 'rgba(52,211,153,0.18)' : 'rgba(244,114,182,0.18)',
                    color: sec.enabled ? '#34D399' : '#F472B6',
                    borderColor: 'transparent',
                  }}
                  onClick={() => void save({kind: 'toggleSection', key: sec.key, enabled: !sec.enabled})}
                >
                  {sec.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab==='categories'&&<div style={{...card,display:'grid',gap:10,marginTop:16}}>
        <strong>Student support contacts</strong>
        <small>These contacts are public. Leave a field empty to hide its button.</small>
        <label>Email <input type="email" style={inputStyle} value={supportEmail} onChange={e=>setSupportEmail(e.target.value)}/></label>
        <label>WhatsApp with country code <input type="tel" style={inputStyle} value={supportPhone} onChange={e=>setSupportPhone(e.target.value)}/></label>
        <button disabled={busy} style={gradBtn} onClick={()=>save({kind:'supportContacts',email:supportEmail,phone:supportPhone})}>Save support contacts</button>
      </div>}

      {/* Tab 8: UPI / QR & App Force-Update Version Control */}
      {tab === 'settings' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 14 }}>
          <div style={{ ...card, display: 'grid', gap: 12 }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Dynamic UPI & QR Settings</div>
            <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: palette.muted }}>
              Import UPI QR Image (PNG / JPG)
              <input type="file" accept="image/png,image/jpeg" onChange={e=>void importQr(e.target.files?.[0])}/>
            </label>
            {upiId.includes('@')&&payeeName&&<QRCodeSVG size={156} marginSize={4} value={'upi://pay?'+new URLSearchParams({pa:upiId,pn:payeeName,cu:'INR'}).toString().replaceAll('+','%20')}/>}
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              UPI ID
              <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="e.g. name@okicici" style={inputStyle} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              Payee Name
              <input value={payeeName} onChange={(e) => setPayeeName(e.target.value)} placeholder="e.g. Sourav Bayen" style={inputStyle} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              Verification Window
              <input value={windowLabel} onChange={(e) => setWindowLabel(e.target.value)} placeholder="e.g. Within 24 hours" style={inputStyle} />
            </label>
            <button style={gradBtn} onClick={()=>{if(confirm('Use this verified payment destination for student QR codes?')) void save({kind:'upi',upi:upiId,name:payeeName,window:windowLabel})}}>Save UPI Settings</button>
          </div>
          <div style={{ ...card, display: 'grid', gap: 12, alignContent: 'start' }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Android APK Version & Force-Update</div>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              Latest Version Name
              <input value={latestVersion} onChange={(e) => setLatestVersion(e.target.value)} placeholder="e.g. 1.0.2" style={inputStyle} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              Minimum Version Code (triggers update popup when higher than installed app)
              <input type="number" value={minVersionCode} onChange={(e) => setMinVersionCode(e.target.value)} placeholder="e.g. 14" style={inputStyle} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: palette.muted }}>
              Direct APK Download URL
              <input value={apkUrl} onChange={(e) => setApkUrl(e.target.value)} placeholder="https://github.com/.../SB-Academy.apk" style={inputStyle} />
            </label>
            <button style={gradBtn} onClick={()=>save({kind:'version',version:latestVersion,minimum:Number(minVersionCode),url:apkUrl})}>Save Version Config</button>
          </div>
        </section>
      )}

      {/* Tab 9: Audit Log */}
      {tab === 'audit' && (
        <section style={{ display: 'grid', gap: 10 }}>
          {auditLog.map((a) => (
            <div key={a.id} style={{ ...card, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <span style={{ padding: '3px 9px', borderRadius: 8, background: palette.card2, border: `1px solid ${palette.border}`, color: palette.text, fontSize: 12, fontWeight: 700, marginRight: 8 }}>{a.action}</span>
                <span style={{ fontSize: 13.5 }}>{a.detail}</span>
              </div>
              <span style={{ fontSize: 12, color: palette.muted }}>{a.actor} • {a.at}</span>
            </div>
          ))}
        </section>
      )}

      {/* Admin Preview / Test Myself Modal (Zero DB writes — safe for Draft verification) */}
      {previewExam && (
        <div onClick={() => setPreviewExam(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(4,9,20,0.82)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 80 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 760, width: '100%', maxHeight: '90vh', overflowY: 'auto', display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: `1px solid ${palette.border}` }}>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase' }}>Admin Preview Mode (Not Saved to Student Leaderboard)</div>
                <strong style={{ fontSize: 18 }}>{previewExam.test.title}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {!previewExam.submitted && (
                  <span style={{ padding: '6px 12px', borderRadius: 999, background: palette.card2, border: `1px solid ${palette.border}`, fontFamily: 'monospace', fontWeight: 800 }}>
                    ⏱ {String(Math.floor(previewExam.secondsLeft / 60)).padStart(2, '0')}:{String(previewExam.secondsLeft % 60).padStart(2, '0')}
                  </span>
                )}
                <button style={inputStyle} onClick={() => setPreviewExam(null)}>Close ✕</button>
              </div>
            </div>

            {!previewExam.submitted ? (() => {
              const q = previewExam.questions[previewExam.idx];
              const chosen = previewExam.answers[q.id];
              return (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {previewExam.questions.map((item, i) => {
                      const answered = typeof previewExam.answers[item.id] === 'number';
                      const activeQ = i === previewExam.idx;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setPreviewExam((p) => (p ? { ...p, idx: i } : null))}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            border: `1px solid ${activeQ ? '#8B5CF6' : palette.border}`,
                            background: activeQ ? 'linear-gradient(135deg, #2563EB, #8B5CF6)' : answered ? palette.okBg : palette.card2,
                            color: activeQ ? '#fff' : answered ? palette.okFg : palette.text,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ padding: 16, borderRadius: 14, background: palette.card2, border: `1px solid ${palette.border}`, display: 'grid', gap: 12 }}>
                    <div style={{ fontSize: 12, color: palette.muted }}>Question {previewExam.idx + 1} of {previewExam.questions.length} • Topic: {q.topic}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.45 }}>{q.prompt}</div>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {q.options.map((opt, optIdx) => {
                        const selected = chosen === optIdx;
                        return (
                          <button
                            key={optIdx}
                            onClick={() => setPreviewExam((p) => (p ? { ...p, answers: { ...p.answers, [q.id]: optIdx } } : null))}
                            style={{
                              ...inputStyle,
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              cursor: 'pointer',
                              borderColor: selected ? '#8B5CF6' : palette.border,
                              background: selected ? 'rgba(139,92,246,0.22)' : palette.card,
                            }}
                          >
                            <strong style={{ width: 26, height: 26, borderRadius: 8, display: 'inline-grid', placeItems: 'center', background: selected ? '#8B5CF6' : palette.card2, color: selected ? '#fff' : palette.text, flexShrink: 0 }}>
                              {['A', 'B', 'C', 'D'][optIdx]}
                            </strong>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button style={inputStyle} disabled={previewExam.idx === 0} onClick={() => setPreviewExam((p) => (p ? { ...p, idx: Math.max(0, p.idx - 1) } : null))}>← Previous</button>
                      <button style={inputStyle} disabled={previewExam.idx >= previewExam.questions.length - 1} onClick={() => setPreviewExam((p) => (p ? { ...p, idx: Math.min(p.questions.length - 1, p.idx + 1) } : null))}>Next →</button>
                    </div>
                    <button style={gradBtn} onClick={() => setPreviewExam((p) => (p ? { ...p, submitted: true } : null))}>
                      Submit & Verify Answers →
                    </button>
                  </div>
                </>
              );
            })() : (() => {
              let correct = 0, wrong = 0, skipped = 0;
              for (const q of previewExam.questions) {
                const a = previewExam.answers[q.id];
                if (typeof a !== 'number') skipped++;
                else if (a === q.correctIndex) correct++;
                else wrong++;
              }
              const score = Number((correct * previewExam.test.positiveMarks - wrong * previewExam.test.negativeMarks).toFixed(2));
              const maxScore = Number((previewExam.questions.length * previewExam.test.positiveMarks).toFixed(2));
              return (
                <div style={{ display: 'grid', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                    <div style={{ ...card, background: palette.okBg, borderColor: palette.okBorder }}>
                      <div style={{ fontSize: 12, color: palette.muted }}>Preview Score</div>
                      <strong style={{ fontSize: 22, color: palette.okFg }}>{score} / {maxScore}</strong>
                    </div>
                    <div style={card}><div style={{ fontSize: 12, color: palette.muted }}>Correct</div><strong style={{ fontSize: 22, color: '#34D399' }}>{correct}</strong></div>
                    <div style={card}><div style={{ fontSize: 12, color: palette.muted }}>Wrong</div><strong style={{ fontSize: 22, color: '#F472B6' }}>{wrong}</strong></div>
                    <div style={card}><div style={{ fontSize: 12, color: palette.muted }}>Skipped</div><strong style={{ fontSize: 22 }}>{skipped}</strong></div>
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {previewExam.questions.map((q, i) => {
                      const chosen = previewExam.answers[q.id];
                      const ok = chosen === q.correctIndex;
                      return (
                        <div key={q.id} style={{ padding: 12, borderRadius: 12, background: palette.card2, border: `1px solid ${typeof chosen !== 'number' ? palette.border : ok ? palette.okBorder : palette.pausedBorder}`, fontSize: 13 }}>
                          <div style={{ fontWeight: 700 }}>Q{i + 1}. {q.prompt}</div>
                          <div style={{ marginTop: 4, color: typeof chosen !== 'number' ? palette.muted : ok ? '#34D399' : '#F472B6' }}>
                            Your Answer: {typeof chosen === 'number' ? `${['A', 'B', 'C', 'D'][chosen]}. ${q.options[chosen]}` : 'Skipped'}
                          </div>
                          <div style={{ marginTop: 2, color: '#34D399', fontWeight: 600 }}>
                            Saved Key: {['A', 'B', 'C', 'D'][q.correctIndex]}. {q.options[q.correctIndex]}
                          </div>
                          {q.explanation && <div style={{ marginTop: 4, color: palette.muted }}>Explanation: {q.explanation}</div>}
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button style={inputStyle} onClick={() => setPreviewExam((p) => (p ? { ...p, idx: 0, answers: {}, submitted: false, secondsLeft: Math.max(60, p.test.durationMinutes * 60) } : null))}>↻ Retake Preview</button>
                    <button style={gradBtn} onClick={() => setPreviewExam(null)}>Done</button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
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
                <img style={{maxWidth:'100%'}} src={proof} alt="Private payment receipt" referrerPolicy="no-referrer" />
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
              <div style={{ fontSize: 12, opacity: 0.9 }}>App &amp; Web Developer • SΣB Academy v{latestVersion || '2.0.1'}</div>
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
