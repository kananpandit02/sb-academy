# Product baseline — V1.0

SΣB Academy | Beyond the Blackboard. Beyond Boundaries.

All academic levels; teacher-led mathematics; English, Bengali and Hindi teaching and UI; English default; free and manually verified paid courses; verified student self-registration without educator approval; automatic free enrollment; paid enrollment only after actual receipt verification; multiple scoped educators. No AI. Google Meet link-based classes, manual attendance. Payment gateway and native Android excluded from initial web release; manual payment proof and transaction review planned. Public registration remains disabled until security release gates pass.

Portals: public, applicant/student, Teacher Studio, Academy Control Center, Developer Console and Super Admin. Learning modules: courses, batches, lessons, private materials, whiteboard, practice, question bank, exams, assignments, results, doubts, calendar and notifications. Engagement improvements: resume learning, bookmarks, revision center, optional non-punitive goals and accessible progress indicators. Developer console exposes sanitized diagnostics only.

Aurora branding retains the original portfolio logo; no modification to the existing portfolio. Premium mobile-first experience, light/dark themes, accessibility target WCAG 2.2 AA. Production logo source and detailed screen validation remain pending.

Release gates: verified access isolation, privacy/consent review, assessment integrity, responsive trilingual QA, security and recovery tests, measured performance, educator acceptance and owner approval.

## Approved authentication revision — Aurora Elite V2.0

Five steps: personal/contact information, academic profile, learning preferences, password/consent, email verification. Mobile required but not SMS-verified. Email/password routine login; OTP only for signup and recovery. Automatic activation after verified email and required consent; minors require a validated guardian consent path before public launch. No privileged roles from signup metadata.

Proposed OTP limits: six digits, five-minute expiry, 60-second cooldown, three sends per 15 minutes and five per rolling 24 hours per normalized email and purpose, five verification attempts per challenge. Additional shared IP and provider quota controls; direct Auth API bypass prevention is a release gate. No plaintext OTP/password persistence. Recovery must be purpose-bound. All limits require configuration and adversarial tests; not active merely because documented.

Feedback: accessible inline errors, pending controls, status messages, confirmation dialogs and success animation with reduced-motion support. Do not show successful registration until backend confirms activation. No new paid service without owner approval.

## Approved password policy V2.0
Minimum eight characters, uppercase and lowercase ASCII letters, digit and ASCII punctuation required; no mandatory first character. Maximum 72 UTF-8 bytes to avoid provider bcrypt truncation; encourage longer unique passwords. Live local checklist and confirmation in registration and recovery; matching server checks. Provider configuration and compromised-password checks remain release gates. Existing login unchanged.
