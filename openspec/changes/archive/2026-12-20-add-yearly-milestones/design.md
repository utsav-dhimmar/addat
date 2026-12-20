# Design

## Context

See the [proposal](proposal.md), [yearly behavior](specs/yearly-milestones/spec.md) and [API reference delta](specs/api-documentation/spec.md). The lazy protected Planner already owns a week selector, draft warnings and revision-checked writes. Its ISO week may straddle two calendar years. The active `add-weekly-planning` change still has dedicated Firebase verification pending and edits the published API requirement. The milestone delta adds a distinct requirement so either change can be archived first.

## Goals / Non-Goals

**Goals**

- Preserve the weekly entry behavior and protect drafts when switching views.
- Fetch just the selected year's records, including undated goals. Keep storage work for a move independent of the number of goals.
- Keep completion, ordering and overdue labels consistent after retries and calendar changes.

**Non-Goals**

- No new route, URL state, durable browser drafts, background carryover job, stored counters or completion history.
- No changes to weekly recurrence, habit scoring, catalog deletion or the public week-info endpoint.

## Decisions

### Keep selections at the Planner page boundary

Use the existing protected `/planner` page as the parent of Week and Year. Hold the selected view, Monday and calendar year for that visit. Lift the weekly selection out of `useWeek` so unmounting the weekly panel preserves its date. Mount only the active panel's queries. Keeping both panels mounted would refresh invisible data, and URL state would restore a view after reload.

Use labeled buttons with a programmatically exposed current selection. Keep the switch available during empty, loading and error states. Route local switches through the active editor's discard check, including weekly drafts. Keep the existing router and unload protection. Disable local switches during writes. A session ending always takes priority over a prompt.

### Use the API calendar for the entire year

On first Year entry and This year, request the list without a year. The Worker derives the calendar year from `ownerCalendar(OWNER_TIME_ZONE)` and the current instant. Seed the explicit year cache and pin that year. Refresh the pinned query at owner midnight and after a missed boundary on focus or remount, using the existing `ownerDay` timing pattern. A browser timer can request a refresh. Only a confirmed API date changes overdue labels.

Propose four-digit year strings `0100` through `9999`, consistent with the planner's year range. Disable unavailable adjacent years. Validate target dates with a real ISO calendar date check and matching year prefix. The weekly date schema clips partial weeks at the outer bounds and would exclude valid January and December dates. Never derive the year from ISO week labels or device time.

Sort by target date ascending, null last, then by stable ID for ties. Derive the completed count and overdue state from the same confirmed list. An open item is overdue when its non-null target date is earlier than owner today. Stored status flags would need maintenance at midnight. Allow a move only after a dated goal gets a new date or the owner explicitly clears it. Keep the previous date visible until that choice. Announce success in a live region on the source year.

### Define three protected operations

Add a concrete `@repo/schemas/milestone` export with strict Zod v4 schemas and inferred types. Match weekly limits for titles and notes. Represent absent notes as an empty string and absent dates as null. Reject unknown fields including owner IDs. Register operations inside `createPlannerRoutes` after its no-store, owner and calendar middleware. Reuse the current generated reference and error handling.

| Method and path under `/api/planner` | Input                                                                                 | Success                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| GET `/milestones`                    | Optional `year=YYYY`                                                                  | 200 with `year`, `today`, `timeZone` and `milestones`       |
| PUT `/milestones/{milestoneId}`      | UUID and full body with `year`, `title`, `notes`, `targetDate`, `done` and `revision` | 201 on create or 200 on replacement with the saved revision |
| DELETE `/milestones/{milestoneId}`   | UUID and required positive integer `revision` query parameter                         | 204 without a body                                          |

Each returned milestone includes its ID and saved fields. Generate a UUID once per create draft. Send explicit completion with the full record so retries cannot reverse a checkbox. The move editor carries forward title, notes and completion. Reject changes to those fields during a cross-year replacement. A dedicated move endpoint would repeat the same identity and revision checks.

Return 400 for invalid input, 401 or 403 for unauthorized access and safe 503 responses for calendar or storage failures. Use 404 for an unknown update or deletion target. Return 409 for stale revisions, duplicate creates and writes to a deleted ID. Keep the reference generated from route definitions and describe cross-field rules in the schema documentation where validation refinements cannot be inferred.

### Make a move a single document update

Store each milestone under `planners/{firestoreOwnerKey(uid)}/milestones/{uuid}`. Use the existing Firestore REST string envelope with a validated JSON `data` field and indexed `year` string. Query by year equality under the verified owner in one structured query. Verify the document path, ID, year and payload agree. Reject malformed results without exposing a partial list. An empty read writes nothing.

Use `runFirestoreTransaction` to compare the expected revision and increment it on success. Revision zero creates only an absent ID. A move updates the indexed year and payload together. Per-year documents would make unrelated edits contend and require two writes for moves. On deletion replace the document with just a deletion marker and advanced revision, dropping the year and all user content. This keeps a delayed create from recreating a deleted goal.

### Isolate reads and recover failed edits

Use shared `requestWithAccess` transport and TanStack Query under `[...session.key, "milestones", year]`. Weekly schedule changes invalidate the entire `"planner"` prefix. A sibling key avoids unrelated refreshes. Use zero freshness for current-year discovery and 60 seconds for explicit years. Check both abort signals before seeding data. Keep late results tied to the original selection and session.

Save text explicitly and submit checkbox changes immediately. Prevent duplicate submissions. After success refresh affected active data and invalidate inactive data, including both years for moves. Keep a confirmed deletion or move out of the source list during refresh. Distinguish a failed refresh after a successful save from a failed write.

On 404 or 409 refresh the source and any proposed destination. Preserve the draft for comparison. If the record has left the source, report its absence and prevent a stale retry from creating it. Require explicit review before using a newer revision. Keep the same ID and expected revision for uncertain transport retries. Access loss clears all drafts and session data.

## Risks / Trade-offs

- Reading a whole year costs one result per matching document → keep the query limited to one year and measure representative reads in a dedicated Firebase project.
- Deleted IDs accumulate → retain only the minimal marker to protect against delayed retries.
- Changing week selection ownership could reset drafts or request the wrong week → cover both switch directions, save races, reload and New Year in existing planner tests.

## Migration Plan

Verify the default single-field index on `milestones.year` and the existing deny-all direct client rules in a dedicated test project. No backfill, rules change or conversion of existing records is needed. Release the Worker and SPA together. Roll back both builds together and leave milestone documents intact for redeployment.
