/**
 * Single source of truth connecting:
 * - Supabase SQL migration: supabase/migrations/202612300001_v1_test_series_upi_leaderboard.sql
 * - Android Student App:    apps/android/app/src/main/java/com/sbacademy/app/data/remote/SupabaseClient.kt
 * - Web Admin Control Panel: apps/web/app/[locale]/admin-v1/admin-v1-panel.tsx
 */
export const SB_V1_TABLES = {
  categories: 'sb_v1_categories',
  testSeries: 'sb_v1_test_series',
  tests: 'sb_v1_tests',
  questions: 'sb_v1_questions',
  paymentSettings: 'sb_v1_payment_settings',
  paymentSubmissions: 'sb_v1_payment_submissions',
  entitlements: 'sb_v1_student_entitlements',
  attempts: 'sb_v1_attempts',
  attemptAnswers: 'sb_v1_attempt_answers',
  bookmarks: 'sb_v1_question_bookmarks',
  supportTickets: 'sb_v1_support_tickets',
  announcements: 'sb_v1_announcements',
  appConfig: 'sb_v1_app_config',
  auditLog: 'sb_v1_audit_log',
  clickEvents: 'sb_v1_click_events',
  sectionControls: 'sb_v1_section_controls',
} as const;

export const SB_V1_RPCS = {
  reviewPayment: 'sb_v1_review_payment',
  startAttempt: 'sb_v1_start_attempt',
  submitAttempt: 'sb_v1_submit_attempt',
  testLeaderboard: 'sb_v1_get_test_leaderboard',
  trackClick: 'sb_v1_track_click',
  clickSummary: 'sb_v1_click_summary',
} as const;

export const SB_V1_STORAGE = {
  paymentProofsBucket: 'payment-proofs', // MUST be a private bucket
} as const;
