# H.06 release gate — not passed
This commit adds candidate results, private examination rank, scanner adapter and bounded cleanup worker. No database grants or production activation. Scanner must be academy-controlled, decode files safely and scan actual bytes; a clean response must bind SHA-256. Configure HTTPS endpoint and token only after privacy and security review. No scanner is deployed. Cleanup worker is not scheduled; test late-upload race before enabling. Storage usage is metadata only.
## Required isolated tests
- Cross-account and cross-batch authorization for every RPC, revoked devices, JWT replay, RLS bypass, direct storage.
- Concurrent exam start, save, submit, recovery and upload; expired attempt worker; no deadline extension.
- Release before close denied; missing attempts/grades blocked; scores and feedback hidden before release; wrong student denied; repeated release idempotent.
- Shared competition rank ties; exclude staff/test accounts and freeze eligibility before rank activation. Only private exam rank exists; series/batch/academy/weekly/monthly/subject/improvement leaderboards remain due.
- Malicious or malformed files, scanner timeout, false hash, redirect, upload replacement failure, cleanup race, real bucket consumption and quotas.
- Run full npm test/typecheck/build, browser UAT, isolated DB migration/rollback and concurrency load tests. No claim of passing tests.
## Known gaps
English-only new results/upload UI, result correction workflow, independent expiry processing, student rank eligibility snapshot, actual storage telemetry, full leaderboard scopes, scanner deployment and scheduled maintenance. The candidates must be reconciled into ordered migrations after test evidence.
