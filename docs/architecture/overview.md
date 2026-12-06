# Architecture baseline

Status: proposed engineering design, not deployed.

## Structure

- apps/web: Next.js and TypeScript responsive web application.
- apps/mobile: future React Native/Expo client, separately built and tested.
- packages/core: portable domain rules; no browser or server dependencies.
- packages/types, validation, api-client: shared versioned contracts.
- packages/design-tokens and brand: centralized Aurora identity and assets.
- supabase: PostgreSQL migrations, RLS tests and synthetic seed data.

Start as a modular monolith with stateless API handlers and PostgreSQL. Use versioned REST endpoints, cursor pagination for growing collections, appropriate indexes, bounded queries, transactional enrollment and assessment operations, and idempotent submissions. Keep privileged credentials server-only. Authenticate and authorize every private operation independently of UI navigation.

## Performance

Target p75 LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1; measure before launch and after releases. Prefer server-rendered public pages, lazy-loaded heavy tools, compressed responsive assets, optimized multilingual fonts, bounded payloads and cache only public or correctly scoped data. Avoid caching private responses in shared caches. Load test against pilot capacity; monitor latency, errors, database and storage quotas. Free-tier capacity is finite; any paid upgrade requires owner approval.

## Android

Reuse backend, types, validation and design tokens, not DOM components. Native APK for device testing; signed AAB for future Play publication, subject to then-current policy. Keep signing credentials outside Git. No Android launch until web stability and security gates pass.
