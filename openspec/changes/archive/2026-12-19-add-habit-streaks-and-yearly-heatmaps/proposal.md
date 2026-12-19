# Proposal

## Why

The owner can correct daily records but must scan date ranges to see how long a run lasted or where it broke. Step 4 makes those patterns visible using the same saved history.

## What Changes

- Add a collapsible Streaks and heatmap section to History on the protected `/habits` page for the selected habit.
- Show lifetime current and longest streaks across calendar years. Keep yesterday's run while today is open and incomplete. Show a final streak for archived habits.
- Refresh the owner date at day boundaries and on return after a boundary.
- Offer a read-only yearly calendar with accessible details for complete, recorded incomplete, missing and ineligible dates. Keep the existing range editor for corrections.
- Refresh both views after confirmed changes. Exclude per-card summaries, new routes and changes to daily scoring.

## Capabilities

### New Capabilities

- `habit-progress` covers lifetime streaks and yearly heatmaps for a single habit.

### Modified Capabilities

None.

## Impact

Add pure calendar calculations to `packages/domain` and History controls and query scheduling to `apps/web`. Opening the section reads one habit's full history through the existing owner API. Read volume grows with saved entries. No new endpoint, dependency, stored aggregate or migration is planned.
