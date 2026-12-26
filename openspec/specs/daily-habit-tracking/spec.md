# daily-habit-tracking Specification

## Purpose

Let the allowlisted owner record daily progress and review or correct a habit's history using the owner's calendar.

## Requirements

### Requirement: Owner-only Habits view and API

The SPA SHALL link to `/habits` and verify the owner session before loading habit data or showing editing controls. Each habit API operation SHALL authorize the owner before accessing storage and return private responses with `Cache-Control: no-store`. The SPA SHALL discard cached habit data and late responses when the verified session ends or is replaced.

#### Scenario: Visitor opens the Habits route

- **WHEN** a signed-out or disallowed visitor opens `/habits` directly or from navigation
- **THEN** the view shows the applicable sign-in or access-denied state without requesting habit data

#### Scenario: Authorization fails before storage access

- **WHEN** a habit request has a missing or invalid token, a valid token for another UID, or missing server authorization configuration
- **THEN** the API returns JSON `401`, `403`, or `503` respectively without opening habit storage

#### Scenario: A previous session's request finishes late

- **WHEN** a habit request finishes after sign-out or account replacement
- **THEN** its data does not reappear in the view or repopulate the previous session's cache

### Requirement: Owner calendar date

The system SHALL use one deployment-configured IANA timezone to derive today from the server clock. Habit dates SHALL be valid calendar dates in `YYYY-MM-DD` format. The Habits view SHALL use the date the API supplies for today's entry controls. The API SHALL reject future entry writes and fail closed if the timezone is missing or invalid.

#### Scenario: Device date differs from the owner's date

- **WHEN** the browser is in a timezone with a different local date from the owner's timezone
- **THEN** the Habits view uses the owner's date returned by the API and a save explicitly names the date shown on the form

#### Scenario: Invalid, future, or misconfigured date

- **WHEN** an authorized client requests a write for an impossible calendar date or for a date after the owner's today
- **THEN** the API returns `400` without changing an entry
- **AND** when the timezone is missing or invalid, habit operations return `503` without accessing habit storage

### Requirement: Habit creation

The owner SHALL be able to create a habit with a stable identifier, a nonblank trimmed name, and either a boolean or quantity type. A quantity habit SHALL have a finite positive target. The start date SHALL be the owner's today at creation and the habit's type SHALL remain fixed.

#### Scenario: Create and log the two habit types

- **WHEN** the owner creates a boolean habit named “Read” and a quantity habit named “Walk 5,000 steps” with a target of `5000`, then saves `true` and `5000` for today
- **THEN** both habits and saved values appear after reload and are marked complete

#### Scenario: Reject an invalid definition

- **WHEN** the owner submits a blank name, a quantity target that is zero or negative, or a target on a boolean habit
- **THEN** the definition is rejected without creating a habit

### Requirement: Stable daily records

The system SHALL store at most one value per habit per calendar date. Saving SHALL replace that date's value. Boolean entries SHALL accept `true` or `false`. Quantity entries SHALL accept finite numbers greater than or equal to zero. Clearing an eligible date SHALL remove its entry and SHALL succeed if the entry is already absent.

#### Scenario: Repeated and corrected saves

- **WHEN** a save is repeated for one habit and date and the owner later saves a different valid value for that date
- **THEN** the date has one entry whose value is the most recently saved value

#### Scenario: An explicit incomplete value is cleared

- **WHEN** the owner saves `false` for a boolean habit or `0` for a quantity habit, then clears that date
- **THEN** history first shows the recorded incomplete value and afterward shows the date as missing, including after reload

### Requirement: Date-based completion

A recorded boolean day SHALL be complete when its value is `true`. A recorded quantity day SHALL be complete when its value is at least the target effective for that date. The system SHALL distinguish a missing day from a recorded incomplete day in today's view and history.

#### Scenario: Quantity below, at, and above the target

- **WHEN** a habit with a target of `5000` records `4999`, `5000`, and `6000` on three eligible dates
- **THEN** the first date is recorded as incomplete and the other two are complete

### Requirement: History and correction dates

The owner SHALL be able to select a habit and an inclusive date range and reload its saved values and completion results in date order. The owner SHALL be able to save or clear a value from the habit's start date through today, inclusive, subject to the archive date when present. The API SHALL reject writes before the start date, after today, or after the archive date.

#### Scenario: Backfill and correct an earlier eligible date

- **WHEN** the owner chooses a range containing the habit's start date and saves a value for that previously missing day, then corrects it
- **THEN** the corrected value and completion are shown when that date range is reopened

#### Scenario: Reject an edit outside the eligible interval

- **WHEN** the owner tries to save or clear an entry before the start date or after the archive date
- **THEN** the operation is rejected without changing history

### Requirement: Target changes preserve earlier scoring

The owner SHALL be able to change an active quantity habit's target to a finite positive number. The new target SHALL take effect on the next owner calendar date. If the owner makes multiple changes on the same day, the latest saved target SHALL apply from that effective date. Earlier dates SHALL use their original date-effective target, including when entries are corrected or added later.

#### Scenario: Lower a target and revisit earlier dates

- **WHEN** the owner lowers a target from `5000` to `4000` on a day with `4500` recorded and later backfills `4500` on an earlier eligible date and on the effective date
- **THEN** the edit-day and earlier values are incomplete under `5000` and the effective-date value is complete under `4000`

### Requirement: Archive preserves history

The owner SHALL be able to archive a habit. An archived habit SHALL leave the active logging list immediately and remain selectable in history. Its archive date SHALL be the owner's date when first archived and SHALL be the last eligible date for historical writes. Archiving SHALL preserve existing entries and their scoring rules.

#### Scenario: Archive and revisit the final tracked date

- **WHEN** the owner archives a habit after saving a value for today and then opens its history
- **THEN** the habit is absent from the active list and today's saved value remains selectable, correctable, and clearable through history

#### Scenario: Retry an archive after the date changes

- **WHEN** the owner repeats a successful archive request on a later day
- **THEN** the original archive date is retained

### Requirement: Recoverable habit forms

The Habits view SHALL associate input errors with the affected fields, preserve drafts after failed saves while access remains valid, and make failed loads and mutations recoverable. It SHALL show a successful change only after confirmation from the API. Loss of protected access SHALL discard drafts.

#### Scenario: Save fails and the owner retries

- **WHEN** a quantity save fails with a recoverable service error and the owner retries with the same value
- **THEN** the draft remains available during recovery and the saved value is shown after the API confirms the retry

#### Scenario: Access ends during a correction

- **WHEN** saving a history correction returns `401` or `403` for the current session
- **THEN** the private history and draft disappear and the app shows the corresponding sign-in or denied state
- **AND** a subsequent session does not restore the discarded draft

### Requirement: Whole-habit assignments

The owner SHALL be able to assign tags to either habit type at creation and edit or clear them in History settings, including after archiving. Today and the selected habit in History SHALL show the habit's current tags. Tags MUST remain independent of daily values, targets, eligibility, streaks and heatmap results.

#### Scenario: Update tags across dates

- **WHEN** the owner creates a tagged boolean habit and a tagged quantity habit, logs both, schedules a new target and changes the quantity habit's tags
- **THEN** Today and History show the revised selection only on that habit after reload, including when viewing an earlier range
- **AND** the existing entries, pending target, completion results, streaks and heatmap are unchanged

#### Scenario: Retag after archive

- **WHEN** the owner archives a habit and replaces its preserved tags in History
- **THEN** the saved tags remain editable after reload, the original archive date and correction limits remain in effect and the habit stays absent from Today

#### Scenario: Concurrent target and tag edits

- **WHEN** one tab changes the target while another saves a current tag selection
- **THEN** both changes persist without overwriting one another
- **AND** a later assignment using a stale tag revision is rejected without changing either value
