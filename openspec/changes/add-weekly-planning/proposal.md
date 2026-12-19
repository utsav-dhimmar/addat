# Proposal

## Why

The owner can review daily habits but still sees a preview at `/planner`. A weekly plan lets the owner set a priority, capture notes and check off dated work without recreating the same tasks every week.

## What Changes

- Open the current ISO week in the owner's time zone. Allow navigation and edits across past and future weeks, including year boundaries.
- Put an optional Focus of the Week and multiline weekly notes above seven dated days. Stack days on narrow screens.
- Add one-off tasks by date or weekday in the selected week. Support completion, reopening, renaming, moving across weeks and confirmed deletion.
- Add automatic weekday templates, scheduled renames and stops, and single-date exceptions. Preserve completed and individually renamed work when a template stops.
- Protect drafts and surface conflicting writes. Keep planner data private to the verified owner.
- Defer yearly milestones, tags, habit integration, undated lists, manual sorting and automatic carryover.

## Capabilities

### New Capabilities

- `weekly-planning` — Weekly text, dated tasks, recurring weekday templates, exceptions and safe editing in the protected planner.

### Modified Capabilities

- `api-documentation` — Include the protected planner operations and their validation, authorization and conflict responses in the generated reference.

## Impact

The change replaces the existing Planner preview and updates Home and About copy. It adds shared Zod contracts, pure calendar and recurrence logic, owner-only Worker operations and new Firestore data under the verified owner. It reuses the current route, session, transport and query infrastructure. Existing public week info, habit and tag behavior stays intact. No existing records require migration.
