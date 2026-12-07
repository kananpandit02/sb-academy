# SΣB Academy — Assessments and Test Series V1

## Educator workflow
1. Create a batch-specific test series, or an independent test.
2. Create a draft assessment with title, instructions, schedule, duration, marks, attempt limits and result-release policy.
3. Add questions manually, reuse authorized question-bank entries, or import a structured CSV template.
4. Review each imported question, options, marks and answer key before publishing. Later DOCX/PDF/XLSX import adapters must stage extracted content for review, never auto-publish; scanned PDFs and mathematical equations require manual verification. A PDF question-paper mode can support manually graded written answers without automated extraction.
5. Preview student view and explicitly publish. Freeze published question revisions for existing attempts.
6. Review descriptive answers and release results.

## Initial implementation order
- A. Complete study-material authorization and upload cleanup testing.
- B. Batch announcements.
- C. Assessment schema: series, assessments, questions, options and private answer keys; educator ownership and AAL2; immutable published revisions.
- D. Manual objective question builder and structured CSV import with strict row/size/column validation, preview and transactional draft save.
- E. Student attempts: enrolled active students only; server-owned deadlines, attempt limits, atomic answer saves/submission, idempotent scoring, no early answer-key disclosure.
- F. Results and feedback after configured release; educator review for descriptive/numerical responses; optional private PDF submission using scoped storage.
- G. DOCX, XLSX and text-PDF import adapters and question bank reuse; scanned PDF review workflow. No paid AI/OCR service without explicit approval.
- H. End-to-end role isolation, deadline, concurrency, scoring, import and storage tests before release.

## Security and integrity
- No service-role credentials in browser; no broad direct table writes.
- Store answer keys in a private schema, never deliver them to student clients before authorized result release.
- Enforce deadlines and scoring at the database/server, not through a browser countdown.
- Validate imported content and render as text or sanitized math; do not execute macros, formulas or uploaded HTML.
- Use private batch-scoped file storage, upload size limits, attachment downloads and content safety review.
- Keep audit records for authoring, publishing, submission and result changes; avoid storing answers in application logs.
- Leaderboards are optional and off by default.
- Use English, Bengali and Hindi UI; allow multilingual educator-authored text.
- Existing V1 beta remains free, adult-only and invite-restricted until onboarding and security gates pass.

## Acceptance criteria
Educator can draft, preview and publish authorized tests; a student in another batch cannot access questions, papers or results; no student can retrieve private keys or submit after the authoritative deadline; duplicate submissions do not change final scores; import failures do not create partially published exams.
