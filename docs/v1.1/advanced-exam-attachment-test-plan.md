# Handwritten examination release gate
Do not activate until scanner, actual file decoding, upload body limits, storage quota telemetry, and device registry compatibility are verified. Current scanner intentionally denies uploads.
- Run npm test and typecheck; test all three formats, malformed images and malicious PDFs, camera orientation, compression legibility.
- In isolated DB test unrelated student/question/educator, revoked device, expired session and deadline, concurrent submission/replacement, stale revision, duplicate upload, failed upload and old attachment preservation.
- Exercise cleanup only with test objects. Use trusted Storage API remove, then confirm purge RPC. Never delete ready submitted answers. Verify late upload race, quota accounting and retry. Usage endpoint measures reserved metadata, not authoritative bucket consumption; reconcile with actual Storage metrics.
- Educator viewer is download-only; no inline rendering of untrusted PDFs. Verify signed URLs expire and cannot be issued for unsubmitted attempts.
- No grants or production deployment in this commit. Worker scheduling and scanner implementation remain release blockers.
