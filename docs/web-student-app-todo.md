# Web Student App — Future Unlock & Rebuild Roadmap

## Current Status (Locked)
- **Web Student App** (`/student`, `/login`, `/account` student view) is intentionally **locked** via:
  - `apps/web/lib/feature-flags.ts` → `WEB_STUDENT_APP_ENABLED = false`
- All existing student web code (`apps/web/app/[locale]/student/*`, `apps/web/app/[locale]/login/*`, `apps/web/app/[locale]/account/*`) is **preserved untouched** in the repository.
- While locked:
  - Homepage (`apps/web/components/cms-homepage.tsx`), Header (`public-header.tsx`), Footer (`developer-footer.tsx`), `/student`, `/login`, and student `/account` direct students to download the official **SΣB Academy Android APK** (`v2.0.1+`).
  - **Admin Control Center** (`/admin-v1`, `/admin-v1/login`, `/admin-v1/mfa`) remains 100% live and accessible from the footer **Admin** link.

---

## When Ready to Re-Enable Web Student App
1. **Parity with Android App (`apps/android`):**
   - Mirror the exact Android v2.0.1+ student experience in desktop-friendly layout (keeping the same features, only adapting layout/fonts for desktop):
     - Google Sign-In with persistent cookie session
     - 4-tab navigation: `Home`, `My Tests`, `Payments`, `Profile`
     - Study shortcuts: `My tests`, `Leaderboard`, `Notices`, `YouTube` (in-app embedded player when videos are published) / `Help & Support`
     - Series details, Free Demo tests, Full Mock Exam runner with timer, Question Palette, Mark for Review, Results & Solutions
     - UPI QR payment submission + Payment History + Support Tickets
   - Remove legacy `/account` redirects (`#student-catalog`, `#student-classes`, `#student-materials`, `#student-assignments`) from `student.tsx` so everything stays inside `/student`.
2. **Unlock:**
   - Set `WEB_STUDENT_APP_ENABLED = true` in `apps/web/lib/feature-flags.ts`.
   - Test end-to-end on desktop & mobile browsers, then merge to `main`.
