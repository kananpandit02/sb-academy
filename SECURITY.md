# Security policy

Development only; no production student data permitted yet.

Report vulnerabilities privately using GitHub's private vulnerability reporting if enabled, or contact the repository owner privately. Never post credentials or personal data in public issues.

## Mandatory controls

- Deny by default; verify authorization at the API and database layers.
- Scope educator access to assigned courses and batches; students access only their own authorized records.
- Enforce privileged MFA, server-side validation, rate limits and audit trails.
- Keep storage private; issue short-lived authorized URLs.
- Never commit real secrets, signing keys, student records or production database exports.
- Use server-authoritative exam timing and grading; do not expose answer keys before release.
- Review dependencies, test backups and restoration, and address critical vulnerabilities before release.
- Review applicable child privacy and consent requirements before onboarding minors.

Developer diagnostics must be sanitized and read-only by default. Never expose arbitrary SQL, shell execution or credentials through the app.
