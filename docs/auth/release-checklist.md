# Authentication release checklist

Do not enable public signup until the release gates pass. Existing SMTP settings can remain unchanged.

## Email templates (Supabase dashboard)
Confirm signup subject: SΣB Academy | Verify your email
Reset password subject: SΣB Academy | Reset your password
Use {{ .Token }} in each corresponding template, not the magic-link template.
Configure six digits and five-minute validity; confirm actual delivery in local Mailpit and a restricted development project.

## Mandatory gates
- Apply migrations 003–005 to disposable local Supabase first; run all pgTAP tests and concurrent quota tests.
- Test provider-side bypass across signup, resend, recovery, OTP, verification and email changes. Native rate limits alone do not prove custom per-email quotas.
- Evaluate a provider Send Email Hook or equivalent enforcement; preserve SMTP unless a replacement is approved. Ensure all email paths count toward quota.
- Enforce CAPTCHA at provider; verify trusted hosting IP boundary.
- Implement private pending-registration storage bound to challenge, without plaintext password or OTP; immutable consent version and timestamp; verify activation retry behavior.
- Do not expose internal deliveryAccepted field or provider errors.
- Handle existing accounts and incomplete signup without account enumeration.
- Test provider verification purpose, concurrent attempts, expiry, resend and session revocation (already issued access tokens may remain valid until expiration).
- Guardian consent verification is required before minor signup; adult pilot only.
- Rotate exposed credentials; provision server-only service role and independent random HMAC secret.
- Connect real registration and recovery UI only after gates are verified. Keep production disabled.
- Review privacy and terms; confirm owner approval before public launch.

## Deployment configuration checkpoint
Owner reports configuring provider CAPTCHA, the public Turnstile site key, server-only Supabase secret key and HMAC secret, and AUTH_CAPTCHA_REQUIRED=true. Redeploy trusted branch only; verify runtime configuration without exposing secrets. Do not enable AUTH_INTEGRATION_TEST_ONLY on Netlify. Public signup and recovery remain closed. Confirm preview deployment and test valid and rejected CAPTCHA requests before further release work.

## Staff MFA acceptance criteria
- Require active, explicitly authorized staff role and AAL2 in every privileged server route/action; shared privilegedAccount guard prepared.
- Independently enforce AAL2 in privileged RLS and RPC policies, not just page visibility.
- Build TOTP enrollment, challenge and controlled recovery; test missing factor, AAL1 session, suspended staff, cross-role access and factor removal.
- Staff portals stay closed until tests pass.

## Hosted OTP acceptance criteria
- Provider CAPTCHA must reject missing, invalid, expired and replayed tokens on applicable endpoints.
- Test direct provider requests with publishable key, including signup, resend and recovery, rather than assuming app quotas apply.
- Verify actual email delivery, OTP purpose, activation, wrong codes, retry and expiry, and password reset with current-password requirement enabled.
- Verify shared quota across all delivery paths and trusted IP ingress before public signup. Current local test actions are not public release routes.

## Student pilot verification procedure
Use a disposable Supabase development environment with local Mailpit and valid test CAPTCHA configuration; never activate the local-only flag on Netlify. Test an adult synthetic student, successful activation, wrong and expired OTP, duplicate signup, recovery with a fresh CAPTCHA, old password failure, new password success, and replay rejection. Test existing staff MFA independently. Supabase documents that the current-password check is skipped for recovery flows, but verify this against the deployed provider. Recovery UI keeps the expiry running during password entry and verifies OTP and new password together on submission.

Provider bypass remains a release blocker: the Send Email Hook replaces native SMTP delivery, so do not enable it without a tested replacement preserving templates and quota accounting. Reference: https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook and https://supabase.com/docs/guides/auth/rate-limits .
