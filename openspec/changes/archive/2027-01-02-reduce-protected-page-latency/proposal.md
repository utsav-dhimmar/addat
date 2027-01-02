# Proposal

## Why

Protected page loads feel slow and keep re-requesting data even though TanStack Query has a 60-second `staleTime`. Two causes stack together:

- Planner Week and Year discovery reads explicitly use `staleTime: 0` and `gcTime: 0`, and their selection state resets when the page remounts. Every return to Planner therefore repeats `GET /api/planner/week` / `GET /api/planner/milestones` before showing cached data.
- Every protected API request performs a Firestore read of the owner's sign-out record after token verification. Session verification is serial before feature data can load, so a page entry pays this Firestore read for `/api/auth/session` and again for each feature request.

The SPA already reuses one verified session while moving among Planner, Habits and Tags, but mandatory verification still runs on reload, account change and return from a public page. Those checks must stay; their repeated Firestore cost and the Planner refetch loop are what should be removed.

## What Changes

- Reuse Planner Week and Year reads for the same 60-second freshness window as other private reads, including the initial current-week/current-year discovery read. Explicit "Today" and "This year" refreshes still bypass freshness, and owner-date rollover still forces a fresh discovery when the date has moved.
- Keep the protected access boundary unchanged: fresh session verification on protected entry, account change, sign-out/`401`/`403`, and return from public routes. Sibling protected navigation continues to reuse one verified session, and a protected entry performs at most one verification request.
- Add a short, per-Worker-isolate cache (5 seconds) for the owner's latest sign-out time after successful token and UID verification. Sign-out in the same isolate updates the cache immediately; failures are never cached. Missing, invalid and non-owner credentials are still refused before cache or Firestore access.
- Add navigation-level regression tests for query reuse and session verification counts, and update the contributor documentation.
- **BREAKING** (security behavior): a token minted before a sign-out on another device may be accepted for up to 5 seconds instead of being refused on the very next protected request. After the window expires the request is refused as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-query-cache`: extend the 60-second reuse rule to Planner Week and Year discovery and pinned reads, with explicit refresh and owner-date rollover taking precedence.
- `user-auth`: allow a bounded 5-second per-isolate sign-out cache while preserving fail-closed token checks, immediate same-isolate sign-out invalidation, and the existing protected-entry verification rules.

## Impact

- Web: `apps/web/src/features/planner/planner-queries.ts`, `apps/web/src/features/planner/milestone-queries.ts`, shared query freshness options, planner/query and access-gate tests, `docs/web-contributor-guide.md`.
- API: `apps/api/src/auth/require-owner.ts`, `owner-session-store.ts`, `owner-service.ts`, auth route wiring and tests, `docs/api-reference.md`, and a dated verification entry in `docs/auth-verification.md`.
- No schema, storage format, OpenAPI operation, or dependency changes. `GET /api/auth/session` and all protected routes keep their contracts; session responses remain `Cache-Control: no-store`.
- Out of scope: removing the public-route re-verification rule, persisting a client-side session grant across reloads, changing token verification or Firestore credential caching, and unrelated local debug/devtools wiring.
