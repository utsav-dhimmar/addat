# Habit Tracking Roadmap

## Implementation status

Recorded on 2026-12-06, updated 2026-12-26. Custom Tags, the daily habit tracker, streaks and the yearly heatmap are complete, so every step of the build sequence below has shipped. Check `openspec list --json` and the source before starting work. Approved OpenSpec artifacts govern implementation. The archived [`refactor-web-architecture-and-navigation`](../openspec/changes/archive/2026-12-12-refactor-web-architecture-and-navigation/proposal.md) change reorganized the web app without adding product features.

- **Custom Tags.** The owner can list, create, rename, recolor, and delete tags at `/tags`. The catalog seeds five starter tags once per owner. See the [Custom Tags spec](../openspec/specs/custom-tags/spec.md) and the archived [implementation](../openspec/changes/archive/2026-12-04-add-custom-tags/proposal.md) and [refactor](../openspec/changes/archive/2026-12-04-refactor-custom-tags/proposal.md).
- **Reusable foundations.** Use the existing [owner guard](../apps/api/src/auth/require-owner.ts), [Firestore REST adapter](../apps/api/src/firestore.ts), [generated OpenAPI setup](../apps/api/src/index.ts), and [session-scoped TanStack Query pattern](../apps/web/src/features/tags/tag-queries.ts). Keep shared validation in `packages/schemas` and pure calendar and streak logic in `packages/domain`. See the [web contributor guide](web-contributor-guide.md) for transport and cache ownership, lifetime reads and the owner-date rollover. [Firestore rules](../firestore.rules) deny direct client access.
- **Daily habit tracking.** Creation, boolean and quantity entries, corrections, date-range history and archiving have shipped. See the [Daily habit tracking spec](../openspec/specs/daily-habit-tracking/spec.md).
- **Streaks and the yearly heatmap.** Delivered by the `add-habit-streaks-and-yearly-heatmaps` change, whose `habit-progress` spec joins `openspec/specs/` when the change is archived. History offers a collapsed **Streaks and heatmap** section for the selected habit. It reads that habit’s lifetime history on expansion and derives lifetime current or final and longest streaks, and a read-only yearly calendar, from one confirmed snapshot. An unfinished today keeps yesterday’s run current, and archiving closes its date at once. Every date reads as complete, recorded incomplete, missing or ineligible without relying on color alone, and a recorded zero or false stays distinct from a missing day. While the section is open, the owner date refreshes at owner midnight and on return after a missed boundary, always from the API’s date.
- **Weekly planning.** The [Planner page](../apps/web/src/features/planner/planner-page.tsx) supports weekly focus and notes, dated tasks and recurring weekday templates. See [the recurrence decision](adr/0001-resolve-weekday-templates-by-date.md) and the [live verification record](#planner-firebase-verification).

## Build sequence

| Order | Work                                                                 | Acceptance checkpoint                                                                                                                                                                                                                               |
| ----- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Define daily tracking in OpenSpec                                    | The spec covers the owner’s calendar date, boolean and quantity completion, editable dates, and how archiving and target changes affect history.                                                                                                    |
| 2     | Create habits and log today on a proposed owner-only `/habits` route | The owner creates “Read” and “Walk 5,000 steps,” logs both, and sees the values after reload. Retrying a save leaves one entry per habit and date. Unauthorized requests cannot reach storage.                                                      |
| 3     | Add corrections, date-range history, and archiving                   | The owner can correct or clear an entry, reload a selected date range, and archive a habit while keeping its history.                                                                                                                               |
| 4     | Add current and longest streaks, then the yearly heatmap             | Both views use the same completion rule. Corrections, clears, target changes and archiving update both. Tests cover missing days, leap day, streaks that cross January 1, the archive boundary, the owner-date rollover and access ending mid-read. |

### Yearly milestones

The [Year view](../apps/web/src/features/planner/year-panel.tsx) adds manually completed goals, notes, optional target dates and explicit moves to Planner. The owner calendar determines the current year and overdue labels. Week remains the initial view. See the [API and storage guide](api-reference.md#yearly-milestones).

### Planner Firebase verification

On 2026-12-26, the production SPA build and local API entry point used real Firebase ID tokens and live Cloud Firestore in the configured Firebase project. The run used a disposable owner namespace, an allowlist scoped to the local API, and temporary Firebase Authentication users. A separate Firebase project was unavailable. Cleanup removed 15 fixture documents and all temporary users, including the identity from an initial setup attempt. Follow-up checks confirmed the fixture collections were empty and the users were gone.

- **Week.** Reloads showed persisted edits. Repeated saves returned revision conflicts, and two Chrome tabs showed the winning edit while keeping the stale draft. A template stop kept completed and individually renamed dates as one-offs and removed skipped and untouched dates. The sample week read one week document, one template with dated history, and two task records. Query Explain confirmed the `tasks.date` index.
- **Year.** Reloads showed persisted edits, and two Chrome tabs showed the winning edit while keeping the stale draft. The API committed an update whose response was dropped. Retrying it returned 409 and left one record at the saved revision. Moving a milestone across years kept its ID, notes and completion and saved the replacement target date. Deletion removed it from the year and left only a revision marker. Query Explain used the `milestones.year` index and reported three reads for three milestones.
- **Access.** Across all ten Planner API operations, missing and invalid tokens returned 401 and a valid token for the other user returned 403. Direct Firestore reads and writes of Week and Year fixture documents returned `PERMISSION_DENIED` for anonymous, owner and non-owner clients.

See the archived [Week checks](../openspec/changes/archive/2026-12-20-add-weekly-planning/tasks.md#verification-record) and [Year checks](../openspec/changes/archive/2026-12-20-add-yearly-milestones/tasks.md#verification-record).

### Tag assignment

[`add-tag-assignment`](../openspec/changes/archive/2026-12-26-add-tag-assignment/proposal.md) connects the catalog to habits, dated tasks, recurring templates and milestones. Deleting a tag removes it from all effective assignments. Stored references can remain until the selection is replaced. The catalog gives a recreated tag a new identity.

On 2026-12-26, a verification run against the configured Firebase project used a disposable owner namespace and removed its documents afterward. Legacy milestones read as untagged, and the new records retained their assignments after reconnecting. Repeated habit saves kept a single entry, and repeated planner and milestone creates returned revision conflicts. Concurrent catalog deletion and reassignment left the deleted ID absent from the effective selection. Each Habits, Week and Year read made one additional catalog batch request for the same two distinct IDs. The unmodified date after a template stop disappeared and the overridden date kept its title and tags. A locally bundled rollback Worker with assignment edits disabled preserved the remaining tags during ordinary milestone and detached-task edits.

The live check exercised the Firestore REST adapter and used a fixture identity for the compatibility Worker. Browser verification used local fixtures.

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
