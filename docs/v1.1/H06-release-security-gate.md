# H.06 release gate — NOT APPROVED
Candidate branch only. No production grants, merge or deployment.
## Evidence already obtained
- Web CI #123: negative-marking regression, typecheck/build pipeline passed.
- Isolated database CI #8: manual grading lifecycle, improvement rank, prior result ownership, MFA and correction/publication contention passed.
- Scanner CI #3: real local ClamAV custom signature, image/PDF decoding and hardening tests passed.
## Consolidated release candidate checks
- Student lifecycle job: actual start/read/autosave/submit/session SQL over disposable PostgreSQL; simplified membership and question fixtures, no production Supabase auth proof.
- Browser smoke: real local production-mode build, English/Bengali/Hindi public routes and unauthenticated redirects; not authenticated educator/student UAT. Pilot features are disabled in production mode.
- Scanner staging probe: synthetic PNG/JPEG/PDF through an explicitly configured HTTPS staging endpoint. Run manually after sandbox provisioning; no endpoint or secrets assumed. See services/exam-scanner/verify-staging.py.
## Blocking gates before activation
- All latest CI runs green; review full ordered migrations in isolated Supabase with actual JWTs, storage policies, cookie binding, device revocation, MFA, legacy read restrictions and recovery.
- Authenticated browser UAT on staging, including upload/replacement, grading, result publication, rank scope and mobile accessibility. Exercise real storage quotas and cleanup/late-upload contention.
- Verify scanner host sandbox, current signatures, PDF active content policy, encrypted files, resource exhaustion, rate limits, HTTPS probe and private storage. No scanner host provisioned.
- Verify multi-session concurrency and expired attempt processing with real schema, localization and eligibility administration. Review grant allowlist and rollback; no production grant until approval.
- Free-first: disposable CI only; existing institution hardware may host scanner if approved. No paid services provisioned.
Final decision: HOLD until evidence for all blocking gates is recorded.
