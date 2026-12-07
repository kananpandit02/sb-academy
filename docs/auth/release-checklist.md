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
