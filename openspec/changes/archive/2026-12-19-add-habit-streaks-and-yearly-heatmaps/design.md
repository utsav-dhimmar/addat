# Design

## Context

The Habits board supplies the API's today and IANA time zone. History already isolates editor state by habit. The entries endpoint accepts an inclusive range and returns ordered saved dates with completion, values and applicable quantity targets. Missing dates have no row. See [proposal](proposal.md) for scope.

## Goals / Non-Goals

**Goals**

- Derive both views from one confirmed history snapshot with consistent calendar boundaries.
- Keep daily logging usable while progress loads or fails.

**Non-Goals**

- Persisting summaries, editing through calendar cells, adding a scoring rule or fetching every habit's history.

## Decisions

### Read on expansion

Mount the progress query inside the expanded History section. Use the existing `useHabitHistory` range from startDate through archivedDate or API today. Keep selection independent of the correction range. The verified session, habit ID and dates already identify the query. Reuse the 60-second freshness window and successful-write invalidation. Keep the year local to the view. A year-only read would truncate runs crossing January 1. A stored counter would require repairing aggregates after historical corrections.

### Calculate streaks first

In `packages/domain`, accept structural inputs containing dates and confirmed completion flags. Scan ordered entries once, extending the run only for a complete date adjacent to the previous complete date. Use `nextCalendarDate` for adjacency. Reset on incomplete records or gaps and retain the maximum. Return zero for empty history. For active habits use the trailing run if it ends today or yesterday. An incomplete today preserves yesterday's count without extending it. For archives require the run to end exactly on the archive date. Never apply the latest target to older entries.

### Project one calendar year

Generate dates from January 1 through December 31 by calendar arithmetic. Match entries by ISO date and test eligibility before presence and completion. Use Monday-first week columns with month labels, a text legend, distinct shapes or patterns and a focusable grid with arrow navigation. Provide visible details on focus, pointer or touch and accessible labels. Allow horizontal scrolling within the grid on narrow screens. A color-only scale would obscure missing and zero values.

Default to the year of the last eligible day. Reset on habit change. Follow January rollover when viewing the latest year and retain a deliberately selected earlier year. Use the existing range editor independently.

### Refresh at the owner day boundary

Use TanStack Query scheduling on the habit list while progress is open. Find the next date transition using the returned zone and calendar comparisons, avoiding a fixed 24-hour interval across daylight saving transitions. Use a date mismatch on mount or return to trigger a list refresh even inside the freshness window. Use the browser clock only for scheduling. Accept a new date exclusively from the API. Bound retries on clock drift and surface a retry action on failure. A changed active end date selects a new history key. Keep drafts tied to their original date and never submit them as the next day's value.

## Risks / Trade-offs

- Lifetime reads grow with recorded days → request only on expansion, reuse results across years and measure a multi-year fixture before release.
- A failed or late refresh could imply a false gap → show pending or error status, isolate results by query key and clear private data when access ends.
- Background tabs can miss timers → recheck on return and test crossing midnight within the cache window.

## Migration Plan

Ship domain and SPA changes together. Existing saved entries require no conversion. Roll back by restoring the previous SPA build.
