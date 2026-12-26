# Design

## Context

See [the proposal](proposal.md) for scope. The catalog stores UUID-keyed documents under the verified owner's `tagCatalogs` path. Habit definitions, planner tasks, templates and milestones store JSON in Firestore. Tasks and milestones use revision-checked writes. Habits currently have separate target and archive actions. [ADR 0001](../../../../docs/adr/0001-resolve-weekday-templates-by-date.md) derives occurrences from schedules and sparse exceptions. Stopping a template today discards later title changes, so a tag-only exception currently lacks a title it can keep.

## Goals / Non-Goals

- Keep each edit atomic with its parent, preserve existing identities, and keep the catalog as the single source of display names and colors.
- Keep the cost of deletion and stopping a series independent of the number of assigned items and future dates.
- Exclude reverse indexes, background cleanup jobs, tags on entries or weekly text, and any change to scoring, completion or sorting.

## Decisions

### Store references with each item

Define one Zod v4 array contract alongside `tagIdSchema` in `packages/schemas/src/tag.ts`. Normalize UUID case before checking distinctness, cap at five, and describe uniqueness in generated OpenAPI. Treat selection as a set and display it in catalog order. Storing names or colors with each item would require rewriting old records on every catalog edit.

Use optional `tagIds` on creation and ordinary task and milestone saves. Omission creates an untagged item or preserves an existing assignment. An explicit array replaces the set, including `[]` to clear. Keep this distinction through request parsing. Decode absent stored fields as legacy defaults and reject malformed present data. Expose resolved IDs on habit summaries, task rows, template schedules and milestones. Keep entry history unchanged.

- Add a `setTags` habit PATCH action with a tag-specific expected revision. Start `tagRevision` at zero, increment only on assignment edits, and merge into the latest definition in the existing transaction. This prevents stale tag drafts from overwriting one another without changing target or archive requests.
- Reuse planner record revisions and both revisions for occurrences. Preserve tags for quick toggles and moves by omitting unchanged selections. Reject a milestone move combined with a different assignment, consistent with existing move checks. Merge omitted fields from the confirmed item when updating the year cache because the PUT response returns only a revision.
- Keep existing endpoint paths. After the owner guard, validate every explicitly supplied tag against the same owner's catalog documents inside the parent write transaction, repeating on retry. Reuse the encoded owner path and transaction reader. A separate validation request could race deletion. Use 400 for malformed or unavailable selections with a distinguishable tag field error, 409 for stale revisions, 404 for missing parent records and 503 for storage failure. Never reveal another owner's catalog.

### Resolve live tags without cascading writes

For responses, gather distinct referenced IDs across the returned records and batch their owner-scoped document reads with `readFirestoreDocuments`, using the week read transaction where applicable. Skip empty sets. Filter missing IDs from all assignment arrays, including scheduled and frozen sets, without changing override presence. Keep storage-only schedule data private. A failed lookup is a recoverable service error, never evidence of deletion. Omitted assignments on unrelated writes need no new selection validation. Replacing a set writes only its live selection.

The existing catalog deletion transaction removes the tag and name reservation. Leave inert references in untouched JSON. A synchronous cascade would need to scan unrelated weeks, years and archived habits. Use fresh UUIDs on recreation. In the SPA intersect even cached item IDs with the current session's catalog. A confirmed delete already removes the catalog row immediately. Cancel stale catalog reads before updating the cache and refresh the catalog after a change. This preserves the approved cache isolation and lets labels change without refreshing habit history. Other sessions see changes on catalog refresh under existing freshness rules.

### Resolve defaults, exceptions and stops by date

Extend `packages/domain/src/planner.ts` with a separate ordered tag schedule. Template creation seeds the start date. A template `setTags` action replaces only the matching effective date, subject to the same weekday, coverage and owner-date checks as rename. Keeping title and tag changes independent prevents a rename from resetting the tags. A missing legacy schedule begins empty.

For a covered date, use these rules in order.

1. A completed occurrence uses its saved tag IDs. A legacy completion with no saved IDs is untagged. Capture the effective set on completion and release that snapshot on reopening.
2. An individual array overrides inheritance, even when empty. Accept `setTags` or `resetTags` only on open, unskipped occurrences. Reset removes the override. Preserve it across skip, restore, rename and completion. Return an explicit override indicator so equal sets remain distinguishable.
3. Otherwise use the most recent effective template set for the date.

A stop must preserve the values a surviving task showed immediately before the stop. Keep a private, dated record of the canceled portion of each schedule in the template document. At the stop boundary record the title and tags effective there, then retain later change points up to the previous stop. Keep any previously detached intervals intact if a stop moves earlier. Truncate public schedules at the stop, including a stop at the first date. These private values only supply missing fields of survivors. They never create tasks or appear as upcoming changes.

Resolve an exception beyond coverage only when it is unskipped and completed, individually renamed or explicitly overridden. Use its saved title and tag fields where present, otherwise the detached defaults for that date. Preserve the existing composite ID and revision checks. The first independent save carries forward the resolved values into the ordinary one-off record. Earlier template edits cannot affect detached work. This approach avoids enumerating exceptions at stop time or freezing an inherited title prematurely when an override is first saved.

### Share presentation and retain drafts

Use the existing session-scoped `tagListQueryOptions` from the tags feature in Habits and the active Planner panel. Share a labeled keyboard-operable picker and wrapping name labels with decorative swatches. Keep selection in the host editor's draft. Use New habit and History settings (including archived habits), task and milestone editors, and explicit template and single-date actions. Show a separate reset control for overrides. Never infer a personal title change from a tag-only edit.

Distinguish loading, empty catalog and recoverable failure. Offer retry and keep unrelated actions usable when the catalog query fails. For an unavailable draft selection, refresh the catalog, retain valid choices and other fields, explain the loss and require review before resubmission. Compare conflicting assignments with refreshed data. Use existing session teardown, cancellation and navigation protections. Keep feature invalidations local, with all weeks invalidated for schedule edits and both periods refreshed for moves.

## Risks / Trade-offs

- Additional Firestore reads → Deduplicate and batch lookups, skip untagged records and measure requests with the memory adapter and a dedicated Firebase project.
- Long-lived templates accumulate changes → Keep only change points and detached boundaries. Test successive stops and no future task writes.
- Strict schemas in older clients can reject new fields or drop them on writes → Release compatible readers and writers together and verify preservation before opening assignment controls.

## Migration Plan

Test old JSON fixtures alongside tagged documents, including completed and stopped exceptions and deletion markers. No backfill, collection, index or rules change is planned. Deploy the SPA and Worker together. Verify catalog deletion, stale writes and recurrence against dedicated test data. If rollback is needed after tagged writes, disable assignment editing in a compatibility build that still reads and preserves the added fields and detached task rules. Avoid an older writer that can lose data.
