# Habit Tracking Roadmap

## Implementation status

Recorded on 2026-12-06, updated 2026-12-13. Custom Tags, the daily habit tracker, streaks and the yearly heatmap are complete, so every step of the build sequence below has shipped. Check `openspec list --json` and the source before starting work. Approved OpenSpec artifacts govern implementation. The archived [`refactor-web-architecture-and-navigation`](../openspec/changes/archive/2026-12-12-refactor-web-architecture-and-navigation/proposal.md) change reorganized the web app without adding product features.

- **Custom Tags.** The owner can list, create, rename, recolor, and delete tags at `/tags`. The catalog seeds five starter tags once per owner. See the [Custom Tags spec](../openspec/specs/custom-tags/spec.md) and the archived [implementation](../openspec/changes/archive/2026-12-04-add-custom-tags/proposal.md) and [refactor](../openspec/changes/archive/2026-12-04-refactor-custom-tags/proposal.md).
- **Reusable foundations.** Use the existing [owner guard](../apps/api/src/auth/require-owner.ts), [Firestore REST adapter](../apps/api/src/firestore.ts), [generated OpenAPI setup](../apps/api/src/index.ts), and [session-scoped TanStack Query pattern](../apps/web/src/features/tags/tag-queries.ts). Keep shared validation in `packages/schemas` and pure calendar and streak logic in `packages/domain`. See the [web contributor guide](web-contributor-guide.md) for transport and cache ownership, lifetime reads and the owner-date rollover. [Firestore rules](../firestore.rules) deny direct client access.
- **Daily habit tracking.** Creation, boolean and quantity entries, corrections, date-range history and archiving have shipped. See the [Daily habit tracking spec](../openspec/specs/daily-habit-tracking/spec.md).
- **Streaks and the yearly heatmap.** Delivered by the `add-habit-streaks-and-yearly-heatmaps` change, whose `habit-progress` spec joins `openspec/specs/` when the change is archived. History offers a collapsed **Streaks and heatmap** section for the selected habit. It reads that habit’s lifetime history on expansion and derives lifetime current or final and longest streaks, and a read-only yearly calendar, from one confirmed snapshot. An unfinished today keeps yesterday’s run current, and archiving closes its date at once. Every date reads as complete, recorded incomplete, missing or ineligible without relying on color alone, and a recorded zero or false stays distinct from a missing day. While the section is open, the owner date refreshes at owner midnight and on return after a missed boundary, always from the API’s date.
- **Work ahead.** The [Planner page](../apps/web/src/features/planner/planner-page.tsx) is a signed-in placeholder. Weekly planning, yearly milestones and habit tag assignment have not started.

## Build sequence

| Order | Work                                                                 | Acceptance checkpoint                                                                                                                                                                                                                               |
| ----- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Define daily tracking in OpenSpec                                    | The spec covers the owner’s calendar date, boolean and quantity completion, editable dates, and how archiving and target changes affect history.                                                                                                    |
| 2     | Create habits and log today on a proposed owner-only `/habits` route | The owner creates “Read” and “Walk 5,000 steps,” logs both, and sees the values after reload. Retrying a save leaves one entry per habit and date. Unauthorized requests cannot reach storage.                                                      |
| 3     | Add corrections, date-range history, and archiving                   | The owner can correct or clear an entry, reload a selected date range, and archive a habit while keeping its history.                                                                                                                               |
| 4     | Add current and longest streaks, then the yearly heatmap             | Both views use the same completion rule. Corrections, clears, target changes and archiving update both. Tests cover missing days, leap day, streaks that cross January 1, the archive boundary, the owner-date rollover and access ending mid-read. |

### Next OpenSpec change

Steps 1–4 are implemented. When asked to start the next habit work, check for an existing change that covers the same scope; if none exists, propose one for weekly planning, the first item after the core tracker. Review the proposal, design, specs, and tasks before implementation.

Weekly planning, yearly milestones, and habit tag assignment follow the core tracker. Specify what happens to a habit’s tag reference when a catalog tag is deleted before implementing tag assignment.

### Proposed defaults for spec review

- Use one configured owner timezone and one saved value per habit per calendar date.
- Count a boolean habit when checked and a quantity habit when its value reaches its target.
- Allow corrections from the habit’s start date through today. Reject future entries.
- Keep historical entries when a habit is archived. Preserve how earlier dates were scored when a target changes.
- Settled by step 4. An unfinished today leaves an active habit’s yesterday’s run as the current streak, and archiving closes its date at once. The heatmap shows complete, recorded incomplete, missing and ineligible dates, each told apart without color alone, and a recorded zero or false is never shown as a missing day.

## Verification for implementation

- Run applicable Vitest tests, strict type checks, lint, formatting, and the production build.
- Validate the generated OpenAPI contract for new API operations. Exercise owner and unauthorized requests, repeated saves, and persistence in a dedicated Firebase test project.
- Check that protected data is cleared on sign-out and that a late response from the previous session cannot restore it. Validate any Firestore migration the implementation requires.
