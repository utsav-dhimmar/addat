# Tasks

## 1. Milestone contracts and calendar behavior

- [x] 1.1 Export strict request and response schemas from `@repo/schemas/milestone`. Test UUIDs, revisions, trimmed titles, field limits, multiline notes, nullable dates, missing fields, unexpected owner IDs and invalid responses.
- [x] 1.2 Validate four-digit years and matching target dates. Test January 1 and December 31 at the supported limits, February 29 in leap and ordinary years, and rejection of cross-year dates.
- [x] 1.3 Implement pure ordering, progress and overdue calculations. Test stable ties, undated items last, zero totals, reopening, owner today versus yesterday and no change in order on completion.

## 2. Owner storage

- [x] 2.1 Extend `apps/api/tests/memory-firestore.ts` for year equality queries. Implement owner-scoped milestone reads and test one bounded query, empty years without writes, undated records, other owners, malformed payloads and mismatched IDs or indexed years.
- [x] 2.2 Implement revision-checked creation, replacement and deletion in the planner repository layer. Test distinct matching titles, transaction retries, stale revisions, absent IDs, duplicate submissions and a delayed create after deletion. Inspect the deletion marker for absence of user content and year.
- [x] 2.3 Move a milestone in one transaction. Test preservation of ID, title, notes and completion, explicit clearing, rejection of combined edits, failed commits and concurrent moves. Verify each successful move leaves exactly one record in the destination.
- [x] 2.4 Document the owner path, single-field index, deletion marker and rollback in `docs/api-reference.md`. Compare the documented fields with repository fixtures and confirm existing records require no conversion.

## 3. Worker and generated reference

- [x] 3.1 Register the three operations from the API documentation delta in `createPlannerRoutes`. Test no-store responses, 401 and 403 before storage, missing configuration, invalid calendar and safe service errors for each operation.
- [x] 3.2 Exercise Worker reads and writes with the in-memory repository. Verify the owner year at an ISO year boundary, explicit selection, 200 and 201 saves, empty 204 deletion, validation, 404 and 409 recovery and unchanged weekly endpoints.
- [x] 3.3 Extend `apps/api/tests/documentation.test.ts` and the API guide with the three paths, bearer requirements, inputs, same-year rule and responses. Run `pnpm --filter @repo/api validate:openapi` and verify existing operations and documentation access rules remain covered.

## 4. Session data and Planner navigation

- [x] 4.1 Add a milestone client and TanStack Query options using shared transport. Test response validation, cancellation, current-year discovery, 60-second explicit reads, late responses and isolation from weekly, habit and tag caches.
- [x] 4.2 Implement owner-midnight refresh and focus or remount recovery on the pinned year. Test mismatched browser dates, missed midnight, New Year without carryover, retry after failure and This year requesting a fresh date.
- [x] 4.3 Add mutation handling for confirmed saves, conflicts and uncertain retries. Test retaining the create ID, refreshing both years after moves, immediate removal after confirmed deletion, and distinguishing failed refreshes from failed saves.
- [x] 4.4 Lift view and date selection to the protected Planner page. Test Week as default, Previous year, This year, Next year, boundary controls, both switch directions, inactive panels making no requests and reload resetting the visit. Run existing weekly navigation tests.
- [x] 4.5 Document the separate query keys and refresh rules in `docs/web-contributor-guide.md`. Check examples against the query tests and verify all feature requests originate through TanStack Query.

## 5. Year view and safe editing

- [x] 5.1 Render the yearly list, count and overdue labels with loading, empty, retry and failed refresh states. Test keyboard navigation, visible status text, stable ordering and the difference between an empty and unavailable year.
- [x] 5.2 Build creation and editing with Save and Cancel, immediate completion and reopening, and confirmed deletion. Test duplicate titles, clearing fields, validation, early completion, past-year edits, count changes, canceled deletion and rejected saves.
- [x] 5.3 Add the move editor and destination announcement. Test a leap-day move with replacement or explicit clearing, an undated move, retention of the source selection and correct counts when revisiting both years.
- [x] 5.4 Guard drafts across view, year, week, route and unload changes. Test declining discard in both views, blocking local navigation during writes, failed checkbox recovery and review after another tab edits, moves or deletes the record.
- [x] 5.5 Extend protected route tests for unverified entry, sign-out, account replacement, leaving the protected area, 401 and 403 during reads or saves. Confirm private data disappears immediately and late results cannot restore it.
- [x] 5.6 Update Home, About, README and the roadmap to reflect delivered behavior. Verify route copy in tests and check that remaining future work still distinguishes task, habit and tag integration.

## 6. Integration verification

- [x] 6.1 **Closed at the owner's request.** In a dedicated Firebase test project verify persistence after reload, two-tab conflicts, retry after a lost response, cross-year moves, deletion, owner-only access and direct client denial. Record index availability and read counts for a representative year.
- [x] 6.2 Exercise the full Week and Year flow by keyboard at desktop and 320 CSS pixels. Check visible focus, accessible names and announcements, long notes, errors, no page-wide overflow and draft protection during switches.
- [x] 6.3 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm --filter @repo/api validate:openapi`, `pnpm build` and `openspec validate add-yearly-milestones --strict`. Record results and any incomplete verification.

## Verification record

- December 20, 2026. `pnpm test` passed 335 tests across the web app, Worker, domain and schemas. An earlier run timed out on a Tags test. The full rerun passed. Type checking, lint, generated OpenAPI validation, production build including the Worker dry run, and strict OpenSpec validation passed.
- Chrome keyboard checks at 1440 and 320 CSS pixels used simulated authentication and API responses. Both widths passed view switching, visible focus, long text, validation feedback, draft protection, completion, a leap-day move with explicit date clearing, destination announcement and deletion. No page-wide overflow was observed.
- Formatting passed for the changed files. `pnpm format:check` flagged 22 untouched files. Comparing their contents with oxfmt after normalizing CRLF to LF in memory confirmed that only line endings differed.
- December 20, 2026. The owner requested closure of task 6.1 and reported seeing data in Cloud Firestore. Repository tests used in-memory Firestore. The dedicated milestone checks, index availability and read counts were not independently verified.
- December 26, 2026. Re-ran task 6.1 against live Firestore in a disposable owner namespace in the configured Firebase project. Two Chrome tabs verified reload persistence, a stale milestone save and draft preservation. When a committed update's response was dropped, retry returned 409 and the saved milestone advanced by one revision. A cross-year move preserved identity, notes and completion and stored the replacement target date. Deletion left only a revision marker and blocked recreation under the same ID. Missing and invalid API tokens returned 401, a valid non-owner token returned 403, and live Firestore rules denied direct client reads and writes. Query Explain confirmed the `milestones.year` index and three reads for three milestones. See the [roadmap verification record](../../../../docs/habit-tracking-roadmap.md#planner-firebase-verification).
