# Database foundation (development only)

These versioned PostgreSQL migrations are for a disposable Supabase development project first. No production database has been provisioned or modified. Do not apply to an existing shared database. Review and test locally via Supabase CLI and Docker. Initialize local CLI configuration if needed (`supabase init`), start local services (`supabase start`), reset the local test database (`supabase db reset`), and run `supabase test db`. Never reset a remote project.

Identity: all signups create pending student profiles independent of metadata. Privileged assignment is not exposed to browser clients. Review RPC requires a scoped active educator, MFA, verified email, and pending student; execution is intentionally disabled until the application and consent workflow are ready.

Catalog: courses, educator assignments, batches, enrollments. RLS enabled with least-privilege read policies; direct academic writes unavailable. Anonymous catalog remains closed. These are initial migrations, not all learning modules.

Before enabling signup: test actual role isolation with multiple synthetic users, anonymous access, pending/suspended denial, concurrency, MFA, consent/minors, email verification, audit and backup restoration. Current pgTAP tests cover schema and grants only, not full behavioral isolation. No credentials or real student data belong in Git.

Next: confirm owner-approved development project; configure secure auth, verified email, server-side request workflow, invitation-based staff onboarding, and consent policy. Configure only public URL and publishable/anon key in web environment. Never expose service-role secrets in browser code.
