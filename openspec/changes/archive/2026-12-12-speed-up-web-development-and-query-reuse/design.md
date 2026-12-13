# Design

## Context

The API's Turbo dev task depends on `@repo/web#build`. Root Wrangler configuration reads `apps/web/dist`. Vite already handles route generation, hot updates and proxying. The web entry creates a client inline. Current habit and tag hooks already await invalidation under the verified observation key.

## Goals / Non-Goals

**Goals**

Keep local and deployed routing equivalent at the browser origin. Centralize freshness while retaining feature ownership of keys and writes.

**Non-Goals**

No changes to authentication lifetime, HTTP caching, persistence, polling, optimistic writes or production hosting.

## Decisions

1. **Separate local Worker configuration.** Point the API dev script at a root development Wrangler configuration with the same Worker entry, compatibility date and safe binding defaults, omitting assets. Retain root working directory and `--envFile .env`. Remove the explicit web build edge only from API dev, preserving needed workspace prerequisites. An empty placeholder asset directory could mask an accidental dependency on built files. Keep production Wrangler and API build ordering unchanged.
2. **Centralize defaults in a shared web client factory.** Instantiate once outside React rendering and pass to the existing provider. Use fresh instances in tests. Set default query `staleTime` to 60,000 ms to cover quick route changes while limiting reuse across external edits. Give session and health options explicit zero stale time and retain their retry and refetch policies. Per-hook defaults would duplicate policy.
3. **Invalidate by verified session and feature.** Retain awaited success callbacks and abort guards. Habit writes affect today and potentially multiple history ranges, so invalidate the session's habits prefix. Tag writes invalidate its catalog after applying confirmed deletion locally. Active reads refresh and inactive reads become stale. Global clearing would evict unrelated data. Keep explicit range refresh narrow and reserve private cache removal for session teardown.

## Risks / Trade-offs

- Duplicate Worker settings can drift → compare entry, compatibility and binding defaults during verification and exercise proxied documentation with the root environment.
- External edits or an owner-date rollover may leave a recent result fresh for up to a minute → keep the window short and preserve manual refresh. Expiry permits refetch on the next eligible trigger. It schedules no background poll.
- A late write could affect a replacement session → retain cancellation and test teardown during a pending mutation.

## Migration Plan

Verify development startup independently of the cache changes, then run production build and web regression checks. No data migration is needed. Revert the dev script and Turbo edge together for startup rollback. Revert client wiring and options independently for cache rollback.
