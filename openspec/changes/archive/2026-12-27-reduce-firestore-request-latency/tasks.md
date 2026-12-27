# Tasks

## 1. Capture the baseline

- [x] 1.1 Set up disposable Firebase fixtures for Week, Habits and Year, verify real owner credentials and expected payloads in both environments, and record the fixture counts, region, baseline revision and Free-tier quota budget.
- [x] 1.2 Add a repeatable TypeScript benchmark with identical temporary timing instrumentation for each variant. Verify the recorded data includes the expected time boundaries, status and failure counts, per-request upstream call counts, and no secrets or private fixture content.
- [x] 1.3 Capture the baseline through local Vite and a temporary Workers Free deployment. Preserve the sanitized API and browser samples and confirm the baseline makes one OAuth exchange per Firestore-backed API request.

## 2. Reuse the Firestore service credential

- [x] 2.1 Add bounded isolate-local credential reuse to the existing Firestore adapter. Run focused Vitest coverage for a warm hit, expiry margin, binding changes, missing or malformed lifetime metadata, cold concurrent requests, failed exchange and 401 invalidation without retrying a write. Verify that a late failure cannot evict a newer credential.
- [x] 2.2 Verify on local Wrangler and the deployed candidate that sequential authorized requests in the same isolate avoid repeated exchanges and concurrent misses complete in their own request contexts. Verify missing, invalid and non-owner requests cannot reach the token exchange or Firestore, including after the owner warms the credential.

## 3. Overlap independent Firestore reads

- [x] 3.1 Update Planner Week to overlap the week document, template and dated-task reads within one read-only transaction. Test that all three start before any completes, the tag batch uses the same transaction, and rollback starts only after the reads settle when any fails. Verify live populated Week data and concurrent snapshot edits preserve the expected results.
- [x] 3.2 Overlap Habits Today entry and tag operations after loading definitions. Test populated, empty and provider-error cases, including deleted tag references and archived habits. Verify missing entries, recorded incomplete values and stable ordering match the baseline.
- [x] 3.3 Run a verified save and refresh in the fixture and exercise the existing revision, duplicate-save and session-expiry checks. Confirm no change to storage layout, write semantics or generated request and response schemas.

## 4. Compare, verify and report

- [x] 4.1 Capture candidate timings in both environments using the baseline workload. Verify comparable sample counts and break out warm requests, observed credential misses, query-cache hits, failures and timeouts. Compare browser timings, Firestore subrequests and quota use, and deployed invocation CPU and wall time.
- [x] 4.2 If Firestore dominates the optimized trace, compare default placement with a verified, supported GCP region hint on a separate deployed variant. Record the measured decision using repeated Week p95 and regression checks. Record the trace finding if this experiment is unnecessary or the region is unavailable.
- [x] 4.3 Publish the comparison table, chart and sanitized samples. Verify chart labels match the underlying p50 and p95 values, Week meets the spec in both environments, and the report identifies remaining regressions or missing evidence.
- [x] 4.4 Run Vitest, strict type checking, lint, formatting, OpenAPI validation and the production build. Review authorization and credential handling, confirm temporary timing output is absent from the production configuration, and verify cleanup of fixture documents, users and temporary Workers.
