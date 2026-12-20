# Proposal

## Why

Planner can schedule work for a week, but the owner has nowhere to record a goal like “Run my first half marathon” before choosing a date. A yearly list makes those goals and their progress visible together.

## What Changes

- Add Week and Year controls to the protected `/planner` page. Start on the current week and remember each view's selection during the visit. Open Year on the owner's current calendar year.
- Let the owner create, edit, complete, reopen and delete milestones in past, current and future years. Require a title and allow plain-text notes and a target date within the selected year.
- Show one date-ordered list, undated milestones last, with a completed count and overdue labels based on the owner's date. Checking a milestone keeps its position.
- Move a milestone only on request. Keep its identity and completion, require replacing or explicitly clearing an existing date, and announce the destination while keeping the source year open.
- Protect unsaved work across view changes and handle concurrent edits, retries and loss of access.
- Keep milestones independent of weekly tasks, habits and tags. Exclude automatic carryover, numeric targets and automatic completion.

## Capabilities

### New Capabilities

- `yearly-milestones` — Calendar-year selection, annual progress, milestone editing and moves, including safe recovery and private access.

### Modified Capabilities

- `api-documentation` — Document the protected milestone operations, their inputs, responses and conflict handling in the generated reference.

## Impact

The change extends the existing Planner UI, shared validation, Worker and owner-scoped Firestore storage. It adds a year read and milestone save and delete operations. It updates Home, About and the project guides. Existing weekly records, routes, habit data and tags need no migration. No new service or dependency is planned.
