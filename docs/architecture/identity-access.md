# Identity and access baseline

All new accounts default to pending student. Account activation and batch enrollment approval are separate operations. Educators must be invited and assigned by a privileged administrative workflow, not selected through self-signup metadata. Educator review requires explicit assignment and MFA. Pending/rejected/suspended users do not receive academic access.

Developer role has no general access to academic or private learner records. Admin and super-admin powers are deliberately not granted by the initial migration. Privileged role assignment and recovery require owner-approved bootstrap and audited procedures. Do not grant database access simply to match a UI route.

The API must enforce role and account status at every protected request; RLS is independent enforcement. Initial schema is read-only to application clients except self-editable name and locale. Enrollment capacity and changes must be handled in transactions in later RPCs. No public signup or real data before privacy and security release gates.

Database migrations and test suite are staged on feat/database-foundation, based on the public web branch. Review changes independently before merging and applying them to a development Supabase project.
