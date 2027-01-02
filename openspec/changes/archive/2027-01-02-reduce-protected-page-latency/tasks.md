# Tasks

## 1. Reuse Planner reads within the freshness window

- [x] 1.1 Add one shared 60-second private-read freshness constant in `apps/web/src/shared/query-client.ts` and use it for the client default; verify `apps/web/tests/query-modules.test.tsx` still passes unchanged (`pnpm --filter @repo/web exec vitest run tests/query-modules.test.tsx`).
- [x] 1.2 Update `useWeek` in `apps/web/src/features/planner/planner-queries.ts` and `useYear` in `apps/web/src/features/planner/milestone-queries.ts` so dated and discovery queries use the shared 60-second stale time and default cache retention instead of `staleTime: 0` / `gcTime: 0`, keep `visit` incrementing only for explicit Today / This year, and apply `crossed()` to discovery `refetchOnMount`; verify `pnpm --filter @repo/web exec vitest run tests/planner-queries.test.tsx` passes.
- [x] 1.3 Add planner query tests with controlled time covering: remount within 30 seconds makes no discovery or dated request; remount at 60 seconds refetches discovery; explicit Today / This year requests the current period without invalidating other cached periods; an owner-date crossing forces discovery even inside the freshness window; verify `pnpm --filter @repo/web exec vitest run tests/planner-queries.test.tsx`.
- [x] 1.4 Add a router-level Planner navigation test (Planner → Habits → Tags → Planner within 60 seconds) asserting no repeated week/milestone discovery or fresh dated requests and still one session verification; verify with the relevant Vitest file under `apps/web/tests/`.
- [x] 1.5 Update `docs/web-contributor-guide.md` query freshness, Planner and Year sections to describe discovery reuse, explicit refresh and rollover precedence; verify the documented behavior matches the implemented tests.

## 2. Lock in the protected session boundary

- [x] 2.1 Confirm and, where needed, strengthen router-level tests in `apps/web/tests/access-gate.test.tsx` that sibling protected navigation uses one verification, a protected entry uses one verification, and returning from a public route re-verifies; verify with `pnpm --filter @repo/web exec vitest run tests/access-gate.test.tsx`.
- [x] 2.2 Document in `docs/web-contributor-guide.md` that verification remains zero-stale and mandatory on protected entry/return while sibling navigation reuses the protected layout; verify the existing access-gate tests and the new navigation tests pass.

## 3. Bound sign-out record reads in the Worker

- [x] 3.1 Implement the per-isolate sign-out cache in `apps/api/src/auth/owner-session-store.ts` with a named 5-second TTL, project/UID key, settled-success-only entries (including no sign-out), monotonic max merge, no failed-read caching and no expired fallback; confirm `authorizeOwner`/`requireOwner` still run token and allowlist checks before the default reader; verify `pnpm --filter @repo/api exec vitest run tests/owner-session-store.test.ts`.
- [x] 3.2 Update the sign-out path in `apps/api/src/auth/session-routes.ts` (and the store helper it calls) so a successful transaction immediately updates the same-isolate cache with the recorded maximum second and failed writes leave the cache untouched; verify the sign-out route still returns `204` with `Cache-Control: no-store` and `503` on write failure.
- [x] 3.3 Add API tests for cache hit/expiry at 5 seconds, failed read returning `503` then reading again on retry, same-isolate sign-out immediate refusal, monotonic merge, and invalid/non-owner tokens refusing before any cache or Firestore read; verify `pnpm --filter @repo/api exec vitest run tests/auth.test.ts tests/owner-session-store.test.ts`.
- [x] 3.4 Update `docs/api-reference.md` to state the bounded 5-second cross-device revocation window and immediate same-isolate sign-out behavior, and add a new dated verification section to `docs/auth-verification.md` recording the checks rather than rewriting its older entries; verify the documented states match the API tests.

## 4. Integration verification

- [x] 4.1 Run the web and API suites (`pnpm test`), strict type checks (`pnpm typecheck`), lint/format checks (`pnpm lint`, `pnpm format:check`), and the production build (`pnpm build`); verify all pass or report any unexecuted/failing check honestly.
- [x] 4.2 Exercise a warmed protected page entry/navigation in the existing benchmark or browser harness and record request counts and warm latency for session verification and Planner/feature reads, including cache-hit and cache-miss cases; verify the observed behavior matches both delta specs.
- [x] 4.3 Validate the change with `openspec validate reduce-protected-page-latency --strict` and resolve any spec or task discrepancies.

## Workflow follow-up

- Archive the change after review and verification are complete.

## Local verification (2027-01-02)

`pnpm test` passed all suites (web 217, API 115, domain 78, schemas 48). `pnpm typecheck`, `pnpm lint`, and `pnpm build` passed. `pnpm format:check` still exits nonzero on pre-existing working-tree CRLF files and the pre-existing uncommitted devtools change in `apps/web/src/main.tsx`; all files touched by this change pass `oxfmt --check`. `openspec validate reduce-protected-page-latency --strict` passed.

The existing local benchmark harness prepared one disposable fixture (10 documents) in the configured project, and a temporary Wrangler process on an unused port served the built SPA to Chrome with the benchmark Worker instrumentation. Because the configured environment's Firestore reads were slow and variable (roughly 1–4 seconds per upstream read), times below are individual observed warm values rather than a production percentile claim.

- **Sibling protected navigation** after one protected entry: open Year first time made one `/api/planner/milestones` request (1,397 ms elapsed; Firestore calls 2); open Habits made one `/api/habits` request (3,951 ms; Firestore 4); open Tags made zero requests (92 ms) because the catalog was already loaded; revisit Planner within 60 seconds made zero requests (50 ms); revisit Year within 60 seconds made zero requests (43 ms). Additional `/api/auth/session` verifications during sibling navigation: zero.
- **Warmed protected reload `/planner`:** with an expired sign-out cache, three API requests ran: `/api/auth/session` (2,462 ms; Firestore sign-out read 1), `/api/planner/week` (4,151 ms; Firestore 6), `/api/tags` (1,180 ms; Firestore 2), 7,596 ms elapsed, one session verification. With the same-isolate sign-out cache warmed immediately beforehand (miss-yielding prefetch), the three requests were session (9 ms; Firestore 0), week (2,818 ms; Firestore 6), tags (1,141 ms; Firestore 2), 3,465 ms elapsed, still one session verification. A second pair repeated the counts (miss: 7,089 ms with session 2,447 ms and Firestore 1; hit: 5,028 ms with session 16 ms and Firestore 0). Feature requests hit the sign-out cache on both entries because session verification completes and stores the read before they start.
- **Query-cache expiry:** after waiting past 60 seconds in the protected app, revisiting Planner made one `/api/planner/week` request (7,048 ms elapsed; Firestore 7 including the expired sign-out read) with no session request, and opening Year made one `/api/planner/milestones` request (1,138 ms; Firestore 2) with no session request. The one aborted `/api/tags` refresh during the Year open was an expired-cache refetch.
- **Direct warm API pair:** after sign-out cache expiry, sequential `/api/planner/week` requests took 4,808 ms with 7 Firestore calls and then 3,571 ms with 6 Firestore calls, confirming the one saved sign-out read on the immediate hit.

Cleanup verified all 21 fixture document paths were empty and removed both temporary Firebase identities. Temporary benchmark files, browser processes, and the temporary Worker were removed; the existing user dev process was left untouched.
