# SΣB Academy v1.0 — Native Android App (Kotlin + Jetpack Compose)

Matches the approved local design preview:
`docs/design/sb_academy_app_preview.html`

## Included Features
- **Official SΣB Aurora Vector Logo** (`res/drawable/ic_sb_aurora.xml`)
- **4 Switchable Color Themes** (persisted via DataStore):
  - Aurora Dark • Pearl Light • AMOLED Black • Emerald Focus
- **Navigation Chrome**:
  - Slide-out **Side Navigation Drawer** with Aurora header & student Google avatar
  - Translucent **Top Bar** with menu/back, unread bell dot, and student avatar shortcut
  - **Floating Glassmorphic Pill Bottom Nav Bar** (`Home`, `Tests`, `Payments` with live Pending dot, `Profile`)
- **All 12 Screens**:
  1. 1-Tap Google Sign-In (`Credential Manager` — auto-pulls Name, Email & Profile Picture)
  2. Home (Daily Streak & Goal, Resume Test, Search, dynamic Class/Exam/Category chips, Free/Paid toggle)
  3. Series Detail (Free Demo / Locked / Done states + sticky Unlock CTA)
  4. UPI QR Payment (Dynamic QR, 1-tap UPI ID copy, 12-digit UTR input, Android Photo Picker screenshot upload)
  5. Payments & Status (`Pending` / `Approved` / `Rejected` + Re-submit Proof)
  6. My Tests (Stats & Active/Unlocked series)
  7. Live CBT Exam (`FLAG_SECURE` screenshot block, `KEEP_SCREEN_ON`, countdown timer, `● Synced / ● Offline`, `A-/A/A+` font size toggle, `★ Save` bookmark, Question Palette, Room DB local-first autosave)
  8. Result & Analytics (Rank & Top %, breakdown, topic bars, Solutions review + Bookmarking, Share Score Card dialog)
  9. Test-Specific Leaderboard (`This Test` / `Overall Series`, test chips, Top 3 Podium, pinned Your Rank bar)
  10. Announcements
  11. Profile (Google photo + initials fallback, 4-Theme picker, EN/বাংলা/हिन्दी, Saved Notebook count)
  12. Help & Support / FAQ (WhatsApp/Email cards, collapsible FAQs, Issue Report form)

## Connect Live Supabase & Google Sign-In
1. Run `supabase/migrations/202612300001_v1_test_series_upi_leaderboard.sql` in your Supabase project.
2. Create a **private** Supabase Storage bucket named `payment-proofs`.
3. Copy `local.properties.example` → `local.properties` (or add GitHub repository secrets for CI):
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `GOOGLE_WEB_CLIENT_ID`

## Build APK (No Local Android Studio Required)
Push to `main` (or trigger manually in GitHub **Actions → Android APK Build (v1.0)**) to download `SB-Academy-v1.0-debug-apk`.
