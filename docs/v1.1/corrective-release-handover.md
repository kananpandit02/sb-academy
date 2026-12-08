# V1.1 corrective release handover — 2026-12-08

## Checkpoint and scope

Continue branch `fix/v1.1-production-experience` in `kananpandit02/sb-academy`. The last checked parent is `b6f3b99d0c49027d429193cb0ee6959dd2c5b9e1`; take the current branch head before starting. No production deployment or hosted database mutation was performed by this corrective chat work.

## Evidence at the parent checkpoint

- Web application: passed, run 48078431570.
- H06 browser smoke: passed, run 48078431429.
- Database security: passed, run 48078431654.
- Authenticated workspace integration: failed, run 48078431731. Prior run 48070899794 timed out after loading the examination studio while waiting for the Teaching batch selector or an error. Inspect the latest full logs before selecting a root cause. No claim that a UI refresh is the confirmed cause.
- Earlier authenticated integration verified five workspace roles, admitted device, question creation and free test-series draft creation. Historical load test was 1,910 requests using a single multi-role fixture; not 1,000 distinct users and not hosted capacity certification.

## Chat-side implementation

- Public homepage default redesign, responsive workspace shell, question bank and test-series activation candidates.
- Advanced exam, grading and results activation candidates; not yet end-to-end certified.
- Read-only operations workspace: own membership directory, published course catalog (first 25), developer configuration flags. Configuration is not operational readiness.
- CMS editor: save/publish mutual exclusion, expected published version conflict handling, reload published content, schedule preview. Production CMS remains gated off.
- Current commit adds operations navigation, schedule preview, release gate regression tests and this handover. Its CI must be checked independently.

## Remaining mandatory work

1. Diagnose authenticated integration failure; verify real exam draft, publication, eligible student start, save, submission, expiry and isolation. Preserve full assertions.
2. Review selected-workspace role enforcement in advanced student catalog, access helper and attempt guards. Ensure independent DB checks of admission and authorization; application flags are not database kill switches. Review candidate grants before any hosted migration.
3. Verify text grading, correction audit, result release, scorecards, series analytics and all eight ranking scopes including subject mapping. Confirm cross-student and cross-educator isolation.
4. Complete administrative approval and management workflows with explicit least-privilege authorization, audit and capacity checks. Existing documented free course rule is automatic enrollment; distinguish account registration approval from course enrollment approval and confirm intended product rule before changing it. Preserve existing approved enrollments.
5. Secure CMS production activation, verify selected administrator role and provider/session enforcement, draft privacy, conflict handling and multilingual publication. Do not expose backend credentials.
6. Inventory remaining pilot-only academic functionality (materials, assignments, live classes, attendance, certificates, student directory). Establish intended stable scope, activation dependencies and real evidence.
7. Verify hosted auth and five workspaces, security, academic workflows and load. No invented pass results; separate disposable tests from hosted evidence.
8. Prepare consolidated PR; request owner approval before production merge/deploy. Use one deployment where possible. Verify production, rollback readiness and only then tag stable.

## Constraints

Zero incremental infrastructure cost; preserve existing password, MFA, account identity and all five memberships. No production data changes during test preparation. Never bypass authorization or tool safety checks. Scanner-dependent attachments, payments and customer support deferred to V1.2; keep disabled. No separate staging charges. No secrets in logs or docs. A previously attempted examination test edit was blocked by tool safety checks; do not retry that blocked action through alternate routes. Use authorized development workflow and fresh diagnosis.
