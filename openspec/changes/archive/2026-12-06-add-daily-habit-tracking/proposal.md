# Proposal

## Why

Addat has owner sign-in and a tag catalog. The next roadmap milestone establishes how the owner records daily progress and corrects it later, so streaks and yearly heatmaps can use a consistent history.

## What Changes

- Define today using the owner's configured timezone. Give each habit one saved value per calendar date and define completion for boolean and quantity habits.
- Add an owner-only `/habits` page to create habits, log today, and see saved values after reload. Use creating and logging “Read” and “Walk 5,000 steps” as the first end-to-end checkpoint.
- Add date-range history, entry correction and clearing, quantity target changes, and archiving. Apply target changes starting the next owner calendar day. Keep archived habits available in history and allow edits through the archive date.
- Deliver roadmap steps 1–3 in this change. Streaks and yearly heatmaps follow in the next habit change. Weekly planning, yearly milestones, and habit tag assignment follow the core tracker.

## Capabilities

### New Capabilities

- `daily-habit-tracking` covers habit definitions, date-based entries, completion, history, target changes, and archiving for the allowlisted owner.

### Modified Capabilities

- `api-documentation` adds the protected habit operations to the generated API contract.

## Impact

- `apps/web` gains the Habits route, forms, and session-scoped queries and mutations.
- `apps/api` gains owner-protected Hono operations, a Worker timezone binding, and owner-scoped Firestore storage for habits and entries.
- `packages/schemas` gains shared request and response contracts. `packages/domain` gains calendar and completion rules that later tracking views can reuse.
