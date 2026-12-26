# Tasks

## 1. Shared assignment rules and catalog behavior

- [x] 1.1 Define the shared Zod selection schema and inferred type in `packages/schemas/src/tag.ts`. Cover empty, five, six, malformed and duplicate IDs including case variants in schema tests.
- [x] 1.2 Add owner-scoped catalog lookup helpers for transaction validation and batched response filtering. Use memory Firestore tests to verify empty and repeated references, missing versus failed reads, owner isolation and deletion during a write retry.
- [x] 1.3 Build a shared picker and name labels in the web tags feature using the verified catalog query. Test keyboard selection, limit feedback, removal, cancel, empty and failed reads, retry and review of unavailable selections.
- [x] 1.4 Update the Tags confirmation and cache handling. Extend Tags page and query module tests for cancel, failure, immediate removal, late reads, same-name recreation and unchanged habit cache freshness.
- [x] 1.5 Document shared catalog lookup, session lifetime and deletion semantics in the web contributor and API guides. Check the examples distinguish missing IDs from a failed catalog read.

## 2. Habits

- [x] 2.1 Extend habit creation, summaries, storage decoding and PATCH with assignment fields and tag revision checks. Test legacy and malformed records, both types, archive and target preservation, stale edits and unchanged entries in schema and repository suites.
- [x] 2.2 Wire owner validation and error responses into habit operations. Extend route and generated contract tests for unavailable IDs, conflicts, denied requests before storage and unchanged entry contracts. Update the habit examples in `docs/api-reference.md`.
- [x] 2.3 Connect New habit, Today and History settings to the shared controls and habit client. Verify archived editing, conflict review, draft retention and unchanged streaks and heatmaps in web tests.

## 3. Weekly tasks and recurrence

- [x] 3.1 Extend planner contracts and domain resolution for dated defaults, single-date replacement and reset, and completion snapshots. Test legacy exceptions, independent title and tag dates, matching weekdays, empty overrides, skip, restore, completion and reopening.
- [x] 3.2 Preserve detached titles and tag defaults at stop boundaries. Extend domain tests for a stop at the start, earlier subsequent stops, canceled changes, tag-only survivors, empty versus reset overrides and skipped dates. Record the updated survival rule in the recurrence documentation.
- [x] 3.3 Persist task and template assignments and filter week responses. Extend planner repository tests for transactional validation, both revisions, no future task materialization, snapshot reads, stale IDs and moving or deleting a survivor exactly once.
- [x] 3.4 Update planner operations, generated contract tests and the API guide. Verify date, revision and override inputs, invalid actions, authorization and conflict responses in route tests.
- [x] 3.5 Connect task rows, template management and editors to the picker and show scheduled changes and override state. Test single-date edits without renaming, required reopen or restore, draft warnings, quick toggles and cache refresh for moves and schedule edits.

## 4. Yearly milestones

- [x] 4.1 Extend milestone contracts and persistence for optional assignments. Test legacy records, omitted versus cleared tags, toggles, stale writes, move preservation, mixed-edit rejection and deletion markers in schema and repository tests.
- [x] 4.2 Update milestone operations, contract assertions and API guide examples. Verify assignment validation, authorization, missing items and revision errors in API tests.
- [x] 4.3 Add assignment controls and labels to the Year editor and list. Preserve omitted tags when updating the confirmed cache. Test a failed follow-up refresh, retries, competing edits, reopening and year moves with correct counts, dates and order.

## 5. Integrated verification

- [x] 5.1 Exercise one shared tag across Habits, Week and Year with warm caches. Verify rename, recolor, confirmed deletion, slot reuse, stale drafts and no automatic reattachment. Check keyboard access and five long names at 320 CSS pixels.
- [x] 5.2 Verify sign-out, account replacement, 401 and 403 during saves and catalog refreshes. Confirm late results cannot restore protected labels, selections or drafts and review owner checks before storage.
- [x] 5.3 Exercise legacy and new records in a dedicated Firebase test project. Record persistence after reload, repeated saves, concurrent deletion, read costs, recurrence after a stop and preservation by the rollback build. Update `docs/habit-tracking-roadmap.md` with actual verification status.
- [x] 5.4 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm --filter @repo/api validate:openapi`, `pnpm build` and `openspec validate add-tag-assignment --strict`. Record results and any outstanding checks.

### Verification on 2026-12-26

- All 411 Vitest tests passed with `VITEST_MAX_WORKERS=3` and `pnpm test --env-mode=loose`. Several web tests timed out under the default worker concurrency on this machine.
- Type checking, lint, generated OpenAPI validation, the production build and strict OpenSpec validation passed.
- The repository-wide formatter reports 18 pre-existing files in the root configuration, root docs, archived changes and published specs. All changed files pass the formatter.
- The [roadmap](../../../../docs/habit-tracking-roadmap.md#tag-assignment) records the live Firebase and rollback checks. Chrome verified keyboard navigation and five 40-character names at 320 CSS pixels in Habits, Week and Year.
