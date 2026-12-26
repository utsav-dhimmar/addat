# Proposal

## Why

The owner can manage a tag such as “health” but cannot put it on a walking habit, a weekly run or a yearly race goal. Now that both Planner views exist, one catalog can label these items consistently while each keeps its own completion rules.

## What Changes

- Choose zero to five distinct existing tags when creating or editing a habit, dated task, recurring template or yearly milestone. Display each tag by name and color. Keep catalog management on `/tags`. Exclude filters and inline tag creation.
- Allow edits to archived habits. Keep tags on the habit as a whole and preserve them through target changes. Preserve task and milestone tags across moves.
- Schedule template tags by date. For one occurrence, allow a replacement set, an explicit empty set or a return to inheritance. Freeze assignments on completion until reopening. Restore skipped dates before editing.
- Keep individually tagged dates as independent tasks after a stop, including explicit empty overrides. Preserve their titles and assignments. Skipped dates still disappear.
- Warn before deleting a catalog tag. Remove it from every effective assignment without deleting any item. Renaming or recoloring a tag updates its presentation everywhere.

## Capabilities

### New Capabilities

- `tag-assignment` — Selection, validation, display, recovery and owner isolation shared by Habits and Planner.

### Modified Capabilities

- `custom-tags` — Explain the consequences of deletion and resolve references by stable catalog identity.
- `daily-habit-tracking` — Assign tags to active and archived habits independently of entries and scoring.
- `weekly-planning` — Preserve one-off assignments and define template defaults, individual overrides, completion and survival after a stop.
- `yearly-milestones` — Edit milestone tags and carry them across year moves without affecting progress.
- `api-documentation` — Publish the assignment fields, actions and failure responses on existing operations.

## Impact

Extend shared Zod contracts, planner domain logic, owner-scoped Worker transactions, generated OpenAPI and the existing React views and session queries. Existing records start untagged without a backfill. Deletion can leave inert IDs in storage until assignments are replaced. No new route, dependency or service is required.
