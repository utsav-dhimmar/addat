# Design

## Context

See [the proposal](proposal.md) for scope and [the behavior contract](specs/weekly-planning/spec.md) for examples. The protected route already mounts a static Planner. The public week-info endpoint calculates ISO labels from a supplied date. Only the Worker knows the configured owner calendar. Firestore access already supports authenticated REST requests, batch reads and retryable transactions.

## Goals / Non-Goals

**Goals**

- Resolve a week consistently across year boundaries, schedule revisions and concurrent edits.
- Keep write costs independent of how many weeks a template spans.
- Reuse owner authorization and session teardown without coupling planner reads to habit data.

**Non-Goals**

- No background job, device-local persistence, realtime synchronization, new router destination or separate recurrence service.
- No changes to the public calendar contract or existing habit eligibility rules.

## Decisions

### Resolve the week on the Worker

Use the existing owner calendar with `OWNER_TIME_ZONE` after `requireOwner`. Add pure helpers alongside `packages/domain/src/iso-week.ts` for the Monday containing a validated date, seven consecutive date strings and template resolution. Do date arithmetic on calendar values, avoiding elapsed local hours across daylight saving transitions. Use Monday's date as the plan key, since a calendar year paired with an ISO week number can misidentify January 1. Return the ISO label, dates, owner today and time zone.

A fresh visit queries the current week without a date. Pin the returned Monday for the life of the view. Subsequent reads use the selected date. Today explicitly requests the current week again. The browser only schedules rollover checks. A background refresh of the original undated query must never switch a pinned view.

### Store independent records and derive occurrences

Follow [ADR 0001](../../../../docs/adr/0001-resolve-weekday-templates-by-date.md). Use owner-scoped collections below `planners/{firestoreOwnerKey(uid)}`. Use the existing string-field envelope with validated JSON payloads and a separate indexed ISO date field for dated records. Separate records avoid rewriting an entire plan when a checkbox changes.

| Collection | Key                                                      | Contents                                                                                                                  |
| ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| weeks      | Monday date                                              | Focus, notes and revision                                                                                                 |
| templates  | Client UUID                                              | Fixed weekday, first date, ordered effective titles, optional exclusive stop and revision                                 |
| tasks      | Client UUID or reserved template UUID plus original date | Date, one-off title and done state, or exception with individual title, completion snapshot and skip state, plus revision |

Read the week document, templates and tasks in the inclusive seven-date range in one Firestore read-only transaction. Use transaction-bound batchGet and structured queries under the verified owner, validate every row and release the transaction on every path. The current paginated collection helper lacks snapshot binding. Avoid separate independent reads that could combine an old schedule with new exceptions. Include active and upcoming schedules for management even in an empty week. Absent weekly text means empty fields. Reading never materializes defaults.

For each template and matching date, select the last title effective by that date. Inserting a title replaces only a revision on that same date. A stop removes later revisions and may move earlier but cannot extend coverage. Stopping at the first date leaves an inactive template. Retain stopped definitions to reconstruct history.

| State on date                                | Covered by schedule        | Excluded by stop              |
| -------------------------------------------- | -------------------------- | ----------------------------- |
| Untouched or reopened without personal title | Open with applicable title | Absent                        |
| Individually renamed, open                   | Open with personal title   | One-off with personal title   |
| Completed                                    | Done with saved title      | Done one-off with saved title |
| Skipped, even if renamed                     | Restore list only          | Absent                        |

A completion captures the visible title. An individual rename while done updates that saved title. Reopening clears the completion snapshot. Skip requires open state and retains the individual title for restore. Merge by template ID and original date, never by title. Return surviving exceptions as one-offs under their existing stable IDs. On first one-off edit, verify the stop inside the transaction and replace the exception in place with an independent task. Moving changes its indexed date. A stop therefore needs no scan or bulk conversion. Sort each day's tasks by stable ID to keep completion from shifting rows.

### Give each write an explicit target

Define strict Zod v4 contracts in `packages/schemas` with inferred types and concrete imports. Proposed limits are 200 characters each for trimmed nonblank titles and optional single-line focus, and 10,000 for multiline notes. Preserve internal line breaks. Accept empty weekly fields for clearing. Reject impossible dates, invalid identifiers, non-Monday week keys and unknown fields. Restrict reserved IDs to existing surviving tasks. Never accept an owner ID from input.

| Operation under `/api/planner`                   | Contract                                                                                             |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| GET `/week?date=YYYY-MM-DD`                      | Optional date, defaults to owner today. Return one resolved week with revisions and management data. |
| PATCH `/weeks/{monday}`                          | Update supplied text fields only. An absent week starts at revision zero.                            |
| PUT `/tasks/{taskId}`                            | Create or replace a one-off with date, title and explicit done state. Use the same ID for moves.     |
| DELETE `/tasks/{taskId}`                         | Delete a one-off with expected revision in the query.                                                |
| PUT `/templates/{templateId}`                    | Create a template with title, weekday and matching start.                                            |
| PATCH `/templates/{templateId}`                  | Rename or stop at an eligible effective date.                                                        |
| PUT `/templates/{templateId}/occurrences/{date}` | Apply an individual rename, set completion or set skipped state on a covered date.                   |

Use 200 for successful reads and saved records, 201 for creates and 204 for deletion. Require expected revisions for writes, zero for creation or a first exception. Occurrence writes also compare the template revision. Surviving tasks carry the source schedule revision until independent. Validate changes against the transaction's records and current owner date. Use `runFirestoreTransaction` with stable IDs generated before retries. Compare revisions on every attempt. Retain a deletion marker for a removed task so delayed creation retries cannot revive it. Identical retries may return the existing result when the same mutation ID and payload match the last write. Otherwise return a conflict and refresh. Explicit states prevent double toggles.

Mount OpenAPIHono operations from `apps/api/src/index.ts`. Set no-store before the owner guard. Document 400 for invalid inputs, 401/403 for access failures, 404 for missing targets, 409 for stale revisions or incompatible state, and safe 5xx errors including 503 for an unavailable calendar. Keep public week info independent. Generate the contract from the same definitions as the routes.

### Keep drafts tied to the displayed record

Lazy-load Planner through the existing protected route. Keep client, queries, controls and editors in `features/planner`. Use the shared request transport, cancellation and verified session key. Give the initial current-week lookup zero freshness and consume it only on entry or Today. Seed the dated query from its response. Use 60 seconds for dated reads. Keep all network work in TanStack Query. Reuse the owner-midnight timing logic through query options and focus checks for the pinned week, independent of the habit board.

On success invalidate the affected Monday keys, both for moves, and all session planner weeks for template changes because each includes management data. Guard late responses, including a previous selection's reads. On conflict fetch current values alongside the draft and require review before resubmission. Disable duplicate submits in flight. Keep an unconfirmed checkbox distinct from confirmed data. Warn on voluntary week or route changes and use the browser's unload warning when available. Access teardown overrides all prompts.

Use labeled day sections, native controls, visible focus and text for recurrence and skip states. Distinguish actions on this date from changes to the schedule. Show affected dates and survival rules before confirming a stop. Replace obsolete preview copy on Home and About while keeping yearly planning marked as future work.

## Risks / Trade-offs

- Template history grows with schedule changes → read the owner's template collection once per week snapshot, measure reads with realistic histories and keep dated queries bounded to seven days.
- A template edit can race with an early completion → compare both revisions and test both commit orders. Never silently reapply a stale edit.
- Missed midnight or unreliable network → recheck on focus, retain the selected week and expose retry without replacing a confirmed view with empty data.

## Migration Plan

Deploy the Worker and SPA together after testing in a dedicated Firebase project. The new collections are additive and use the default single-field date index. Verify direct client access remains denied and existing collections stay untouched. Roll back the Worker and assets together if necessary. Leave planner records intact for a later redeploy.
