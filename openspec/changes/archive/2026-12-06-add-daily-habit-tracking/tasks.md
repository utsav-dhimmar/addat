# Tasks

## 1. Calendar and shared contracts

- [x] 1.1 Add owner-date, calendar-day arithmetic, target lookup, and completion functions in `packages/domain`. Cover dates across UTC midnight, daylight-saving transitions, leap day, and year boundaries. Verify that `false`, `0`, and a missing entry remain distinct and that a value equal to its target counts as complete.
- [x] 1.2 Add concrete `packages/schemas` exports for habit creation, target updates, archiving, daily values, date inputs, and API responses. Verify strict parsing rejects mismatched fields, blank names, invalid dates, negative quantities, and nonfinite values while accepting recorded `false` and `0`.
- [x] 1.3 Add `OWNER_TIME_ZONE` to the Worker bindings, `.env.example`, and local and deployed setup instructions. Verify missing and invalid settings fail closed with `503` before opening habit storage, and that existing public and auth operations can still run without this habit setting.

## 2. Create habits and log today

- [x] 2.1 Create the owner-scoped Firestore repository for definitions and entries using the existing REST transport. Extend shared transaction or document handling only as needed. Verify separate owner paths, stable definition IDs, and a single date document after repeated or concurrent saves. Run tag regression tests for any shared changes.
- [x] 2.2 Register `GET /api/habits`, `POST /api/habits`, and `PUT /api/habits/{habitId}/entries/{date}` behind the owner guard. Test successful reads and writes, start and future limits, invalid input, `no-store`, storage failures, and authorization before storage. Add these operations to the generated OpenAPI assertions and run `pnpm --filter @repo/api validate:openapi`.
- [x] 2.3 Add the Habits navigation link and `/habits` route with owner gating, creation forms, and today's entry controls. Use session-scoped TanStack Query and the API's today value. Test that unauthorized views request no habit data, errors preserve drafts, and sign-out or account replacement discards cached data and late responses.
- [x] 2.4 In the first end-to-end demo, create “Read” and “Walk 5,000 steps,” record `true` and `5000`, reload `/habits`, and verify both values are complete. Repeat a save and confirm the same date has one record. Use a dedicated Firebase test project to verify real persistence when its access is available.

## 3. History, target changes, and archiving

- [x] 3.1 Add date-range reads and clears in the repository and API. Use the day-addressed save operation for corrections and backfills. Verify inclusive ordered reads, reversed-range rejection, repeated clears, and the distinction between explicit incomplete values and missing dates. Verify nonexistent habits return `404` and authorization precedes storage access on the new routes.
- [x] 3.2 Add target-update and archive transactions and the corresponding `PATCH` operation. Test next-day effectiveness, same-day target replacement, historical scoring for corrections and backfills, archive retry, editing through the archive date, and rejection of later writes or target edits on archived habits. Verify authorization and the full operation inventory and schemas with `pnpm --filter @repo/api validate:openapi`.
- [x] 3.3 Add habit and range selection, history editing and clearing, target editing, and archive controls to the SPA. Verify saved changes after reload, archived habits in history, visible target effective dates, recoverable failures, and isolation of pending requests and drafts when the selected habit, range, or session changes.

## 4. Integrated verification

- [x] 4.1 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm --filter @repo/api validate:openapi`, and `pnpm build`. Review the built SPA and protected routes against the spec.
- [x] 4.2 In a dedicated Firebase test project, verify owner and unauthorized requests, repeat saves, range reads, historical corrections and clears, and archive persistence. Check the additive collections and any required index configuration and verify that existing tag data still loads. If access is unavailable, record which persistence and deployment checks remain unverified.

## Verification notes

- The local Cloud Firestore emulator verified the REST adapter against an isolated demo project. Owner authorization, repeated saves, date ranges, corrections, clears, archive persistence, and the existing tag catalog passed. The emulator enforced the repository rules against direct unauthenticated reads. The history query orders by document ID and the change adds collections without a data migration.
- No dedicated hosted Firebase test project was available. Hosted token exchange, service-account permissions, and persistence after deployment remain unverified.
- The changed files passed the formatter. The repository-wide check flagged 104 existing files with Windows checkout line endings.
