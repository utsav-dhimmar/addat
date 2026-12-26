# Tasks

## 1. Calendar, contracts and recurrence

- [x] 1.1 Add pure week selection helpers alongside ISO week logic. Extend domain tests for 2026-W53, December dates in W01, leap day, DST, invalid dates and previous/next round trips.
- [x] 1.2 Define strict shared Zod request and response schemas with inferred types. Test field limits, blank titles, clearing, multiline notes, revisions, IDs, unknown fields, impossible dates and non-Monday keys.
- [x] 1.3 Implement dated title and stop resolution. Test matching weekdays, future starts, same-date replacement, inserted renames, stops at first occurrence and later scheduled changes.
- [x] 1.4 Implement the exception table in design.md. Test early completion, reopening, personal titles, skip/restore, same-title independence and all five stop cases from the weekly-planning spec. Document precedence in exported helper JSDoc.

## 2. Owner storage

- [x] 2.1 Add validated planner storage envelopes and transaction-bound week reads. Repository tests must verify owner paths, one consistent snapshot, bounded date queries, missing weeks, malformed rows, transaction cleanup and zero writes on read.
- [x] 2.2 Add revision-checked text and one-off writes. Test independent clearing, cross-week moves, stale edits, transaction retries, duplicate creation and deletion followed by a delayed create retry.
- [x] 2.3 Add template and occurrence writes. Test current owner date validation, reserved IDs, conflicting revisions and both commit orders for an early completion racing a stop.
- [x] 2.4 Resolve survivors as one-offs and support their first independent write. Test move, rename, reopen and delete after a stop with no duplicate or regenerated row. Verify stopping requires no scan of future tasks.
- [x] 2.5 Document owner paths, date indexing and additive rollout in the repository docs. Verify existing Firestore rules still deny direct client access and that existing records require no conversion.

## 3. Worker and generated contract

- [x] 3.1 Register the seven operations in the API documentation delta behind no-store, owner and calendar checks. Test every route for missing and disallowed credentials before storage, unavailable calendar, verified access and unchanged public week info.
- [x] 3.2 Connect repository operations and map safe responses. Test default and explicit dates, invalid input, missing resources, conflicts, storage failures and 204 deletion through the Worker.
- [x] 3.3 Extend documentation tests for all paths, parameters, response schemas and bearer requirements. Update docs/api-reference.md and verify with `pnpm --filter @repo/api validate:openapi`.

## 4. Protected client and week selection

- [x] 4.1 Add the planner client and session-scoped query module using shared transport. Test parsing, cancellation, 60-second dated reads, invalidation of both weeks on move and all planner weeks on schedule edits, and isolation from habits and tags.
- [x] 4.2 Implement current-week entry, pinned week navigation and owner rollover through TanStack Query. Test mismatched device dates, missed midnight, focus return, stale navigation responses, explicit Today and failed reads with retry.
- [x] 4.3 Implement draft protection and conflict review. Test Save, Cancel, navigation warnings, failed writes, comparison against refreshed data and sign-out overriding pending prompts.
- [x] 4.4 Update docs/web-contributor-guide.md with planner keys and rollover behavior. Check the examples against query-module tests and verify no feature fetch runs in an effect.

## 5. Planner interface

- [x] 5.1 Replace the preview with the lazy protected page, seven day sections, focus and notes. Update Home, About and placeholder assertions. Test direct entry, previous/next, date jump, clear and reload across New Year.
- [x] 5.2 Add one-off controls. Test both creation paths, duplicate titles, stable order, immediate checkbox saves and recovery, moves across weeks and confirmed deletion.
- [x] 5.3 Add active and upcoming template management. Test first-date constraints, visible scheduled changes, rename insertion, stop confirmation and changing weekdays by starting a separate template.
- [x] 5.4 Add occurrence controls and the skipped list. Test individual rename, reopen before skip, restore, preserved titles and all one-off controls for survivors after a stop.
- [x] 5.5 Extend access-gate and router tests to cover unverified entry, 401/403, account replacement, public navigation and late reads and writes. Verify no draft or cached plan returns.
- [x] 5.6 Update README and the roadmap to describe shipped weekly behavior once implemented. Check that yearly planning, tag assignment and habit integration remain outside the delivered feature.

## 6. Integration verification

- [x] 6.1 **Closed at the owner's request.** In a dedicated Firebase test project verify persisted edits after reload, repeated saves, a two-tab conflict, stop survivors, denied requests and direct client denial. Record results and read counts for a week with template history.
- [x] 6.2 Exercise keyboard-only use at desktop and 320 CSS pixels with long titles, empty days and validation errors. Verify visible focus, accessible status, ordered mobile days and no horizontal page scrolling.
- [x] 6.3 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm --filter @repo/api validate:openapi`, `pnpm build` and `openspec validate add-weekly-planning --strict`. Record results and any remaining limitations.

## Verification record

- December 19, 2026. `pnpm test` passed 296 tests across the web app, Worker, domain and schemas. Type checking, lint, generated OpenAPI validation, production build (including Worker dry run) and strict OpenSpec validation passed.
- Local Chrome with simulated authentication and API responses passed keyboard checks at 1440 and 320 CSS pixels. The checks covered long titles, empty days, visible focus, named checkbox, blank-title alert, cancel, template creation controls, ordered mobile stacking and page width.
- All 40 changed files passed oxfmt. The Windows checkout's `pnpm format:check` flagged 194 unrelated files. The same command passed on all 367 files in a temporary copy with CRLF normalized to LF.
- December 20, 2026. The owner requested closure of task 6.1 and reported seeing data in Cloud Firestore. Repository tests used in-memory Firestore. The dedicated weekly checks and read counts were not independently verified.
- December 26, 2026. Re-ran task 6.1 against live Firestore in a disposable owner namespace in the configured Firebase project. Two Chrome tabs verified reload persistence, a stale weekly notes save and draft preservation. Repeated saves returned 409. A stop kept completed and individually renamed dates and removed skipped and untouched dates. Missing and invalid API tokens returned 401, a valid non-owner token returned 403, and live Firestore rules denied direct client reads and writes. The sample week read four documents across the week record, template history and two dated task records. Query Explain confirmed the `tasks.date` index. See the [roadmap verification record](../../../../docs/habit-tracking-roadmap.md#planner-firebase-verification).
