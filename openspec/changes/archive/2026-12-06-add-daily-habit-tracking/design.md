# Design

## Context

The [roadmap](../../../docs/habit-tracking-roadmap.md) sets the build order. `apps/api/src/index.ts` registers Hono operations that generate OpenAPI. Custom Tags already uses `requireOwner`, a Firestore REST transport, and a transaction helper. The SPA's `usePlannerAuth` provides a verified session, cache key prefix, and abort signal. The Planner view is a placeholder. Habit storage and an owner-timezone setting are new.

## Goals / Non-Goals

**Goals**

- Use one calendar and completion model across today, history, and later tracking views.
- Deliver a thin end-to-end logging slice first, then build history and lifecycle controls on the same data model.
- Keep private data behind the existing single-owner boundary and use the same Zod contracts for API validation, SPA responses, and OpenAPI generation.

**Non-Goals**

- Streak calculations, heatmap presentation, tag relationships, planning integration, and hard deletion or restoration of habits follow separate product decisions.

## Decisions

### Derive dates on the Worker

Add a Worker-only `OWNER_TIME_ZONE` binding. Validate it before opening the repository and use `Intl.DateTimeFormat` with explicit calendar fields and an injectable clock. The API supplies today and the timezone. A save or clear addresses the date displayed on the form, so a stale tab can never silently write to a different day. Refresh today's query on screen entry, focus, and successful mutations. Test UTC-boundary, daylight-saving, and leap-day cases. A single configured timezone gives consistent date labels when the owner travels or uses different devices.

### Store dates as document keys and keep date-effective targets

Use `habitTrackers/{encodedUid}/habits/{habitId}` for habit definitions and `entries/{date}` beneath each habit for recorded values. Derive the owner key from the verified UID using the same path-safe encoding as the tag catalog. Generate habit IDs on the server. Date-keyed entries allow direct replacement and deletion, plus an ordered range query over one habit's saved dates. A repeated save addresses the same document, including after a network timeout.

Store start date, optional archive date, and for quantity habits an ordered timeline of targets on the definition. Seed the first target at the start date. Upsert a revision for the next owner calendar date when the target is edited. Use the latest revision effective on or before the entry date to compute completion from its raw value. Keeping the timeline with the definition lets today and history resolve completion from the same domain function and supports backfilling dates that had no entry when the target changed. Boolean `false` and quantity `0` remain stored values. Deleting the date document represents a cleared entry.

Use a Firestore transaction to read the definition before changing it or validating an entry write, with the existing bounded conflict retry pattern. Resolve server dates again when a transaction retries. Preserve the first archive date on repeated requests. An archived habit is excluded from today's logging controls. Corrections and clears remain available in history through its archive date. Handle Firestore pagination for the definition list and query history only for the requested habit and range. Reuse `connectFirestore`, failure mapping, and the transaction pattern from `apps/api/src/tags/firestore.ts`. Move transport pieces to a shared API module only where both features use them, with focused storage codecs for each feature.

### Define the protected HTTP contract

Use concrete modules in `packages/schemas` for definitions, discriminated inputs, entry values, date parameters, and responses. Define shared calendar and completion functions in `packages/domain`. Register all operations with `firebaseBearer` and apply `requireOwner` and `Cache-Control: no-store` to the collection and item routes. Pass the verified UID to storage and use the repository opener pattern for API tests.

| Method and path                                                   | Contract                                                                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/habits`                                                 | `200` with `today`, `timeZone`, habit summaries for selection, and today's saved entries for active habits. Missing entries are absent.                                  |
| `POST /api/habits`                                                | Create from a trimmed name and either a boolean type or a quantity type with a positive target. Return the created definition with `201`.                                |
| `PATCH /api/habits/{habitId}`                                     | Accept one action, set a quantity target or archive the habit. Return the updated summary with `200`, including a pending target and its effective date when applicable. |
| `GET /api/habits/{habitId}/entries?from=YYYY-MM-DD&to=YYYY-MM-DD` | `200` with saved entries for the ordered, inclusive range. Each includes its date, value, completion, and effective target for a quantity entry.                         |
| `PUT /api/habits/{habitId}/entries/{date}`                        | Replace the date's value and return the saved entry with `200`. The value must match the habit type and the date must be eligible.                                       |
| `DELETE /api/habits/{habitId}/entries/{date}`                     | Clear an eligible date and return `204`, including when it was already clear.                                                                                            |

Use `400` for invalid inputs, reversed ranges, and ineligible dates, `404` for an unknown habit, and `409` for a target update on an archived habit. Keep the existing JSON `401` and `403` authorization errors and return a sanitized `503` for missing configuration or unavailable storage. Document these responses in the generated contract.

### Build the SPA around the verified session

Add a lazy TanStack Router route for `/habits`. Use the auth states and query-key pattern from the Tags feature. Scope today and history queries to the verified session, and key history by habit and range. Pass abort signals to requests and skip cache updates from expired sessions. After confirmed writes, invalidate the affected today and history queries. Keep drafts tied to their habit and date so a range change or refetch cannot apply a draft to a different record. Display the effective date when scheduling a new target and surface the archived date in history.

## Risks / Trade-offs

- Changing the timezone after launch can shift the current logging boundary. Keep the configured timezone stable. Stored date keys retain their original calendar labels.
- A target timeline grows with changes. Store at most one revision per effective date, omit redundant changes, and keep entries in separate documents so daily logging does not enlarge the definition.
- Owner-only storage uses service credentials. Run authorization before creating the Firestore connection, derive paths from the verified UID and validated IDs, and keep direct client access denied by Firestore rules.
- Concurrent writes and retries can overlap. Use one document per date and check the current definition transactionally so archive and target changes cannot be bypassed by a stale SPA state.

## Migration Plan

The habit collections are additive. Verify an empty habit catalog and the existing tag catalog against a dedicated Firebase test project, and validate any Firestore index configuration introduced by the history query. Add the timezone to `.env.example` and document local and deployed Worker configuration before release. Rollback can restore the previous Worker and SPA together while preserving habit records for redeployment.
