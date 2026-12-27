# Proposal

## Why

The production bundle loads Year and tag editing code when the owner opens Planner on Week, and it loads the heatmap with Habits while progress is collapsed. Moving these modules behind their existing controls can reduce the JavaScript needed to start planning a week or logging a habit.

## What Changes

- Load the Year view when the owner selects Year. Start its session-scoped data read while the view code downloads.
- Load the heatmap when the owner expands Streaks and heatmap. Start the existing lifetime history query on expansion, independently of the visualization download.
- Keep Week's tag labels and catalog cache available on entry. Load the searchable tag picker when the owner opens an editor that accepts assignments, while the editor and catalog read can proceed.
- Give each deferred area a local loading and recovery state. Verify the initial route downloads and interaction timing against a production build.

## Capabilities

### New Capabilities

### Modified Capabilities

- `yearly-milestones` gains a load-on-selection requirement and recovery for an unavailable Year view.
- `habit-progress` gains a load-on-expansion requirement for heatmap code and recovery within History.
- `tag-assignment` gains a load-on-edit requirement for the Week tag picker and recovery that preserves the open editor.

## Impact

The change covers the React views under `apps/web/src/features/planner`, `apps/web/src/features/habits` and `apps/web/src/features/tags`, along with their web tests and production chunk verification. Existing URLs, assignment and progress behavior, API contracts, storage, and dependencies are out of scope.
