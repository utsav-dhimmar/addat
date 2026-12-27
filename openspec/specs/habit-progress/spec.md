# habit-progress Specification

## Purpose

Help the owner understand consistency over a habit's lifetime and inspect individual days in a calendar year.

## Requirements

### Requirement: Progress for one selected habit

History on `/habits` SHALL offer the verified owner a collapsed Streaks and heatmap section. Expanding it SHALL load only the selected habit's lifetime history, reusing fresh results. Progress SHALL remain independent of the correction range and isolated by verified session and habit.

#### Scenario: Open with a narrow correction range

- **WHEN** the owner loads a week for editing and expands progress
- **THEN** progress covers the selected habit's full lifetime and the editor retains its week
- **AND** collapsing and reopening within 60 seconds without invalidation reuses the result

#### Scenario: Switch selection or lose access

- **WHEN** a response arrives after a habit switch or session replacement
- **THEN** the previous result does not appear for the new selection or session
- **AND** ending access clears private progress and prevents late responses from restoring it

#### Scenario: History unavailable

- **WHEN** the lifetime read is pending or fails
- **THEN** the section indicates loading or offers retry without treating unavailable data as empty history or blocking daily logging

### Requirement: Lifetime streaks

The longest streak SHALL count the greatest number of consecutive complete owner dates across the habit's lifetime. The current streak for an active habit SHALL count the run ending today if complete, otherwise the run ending yesterday. Missing and recorded incomplete dates break runs once closed. Both counts SHALL use daily tracking's date-specific completion and return zero when no qualifying run exists.

#### Scenario: An unfinished day remains open

- **WHEN** the previous seven days are complete and today is missing, false or below target
- **THEN** the current streak remains seven
- **AND** completing today raises it to eight

#### Scenario: Cross January 1

- **WHEN** the only completed dates are December 30, December 31 and January 1 and today is January 1
- **THEN** current and longest streaks are both three regardless of the displayed year

#### Scenario: Leap day interrupts a run

- **WHEN** February 28 and March 1 are complete in a leap year and February 29 is missing or incomplete
- **THEN** those days form separate runs
- **AND** completing February 29 joins the three days into one run

### Requirement: Owner day rollover

While progress is visible the system SHALL refresh the owner date at owner midnight and check for missed boundaries when reopened or resumed. The API's date SHALL govern the active streak and heatmap even when the device uses a different timezone.

#### Scenario: Return during the freshness window

- **WHEN** the owner leaves at 23:59:50 with yesterday's seven-day run and an incomplete today and returns 20 seconds later
- **THEN** the refreshed date closes the incomplete day, the current streak becomes zero and the new date is eligible

#### Scenario: Keep progress open

- **WHEN** the owner's date advances to January 1 while the owner views the latest year
- **THEN** the active habit advances to the new year without a manual reload and yesterday's complete run remains current

### Requirement: Archived final streak

Archived habits SHALL show the longest streak and a final streak ending exactly on the inclusive archive date. Archiving SHALL close the day immediately for streak purposes while preserving corrections.

#### Scenario: Archive before completing today

- **WHEN** the owner archives an incomplete habit today after seven consecutive completed dates
- **THEN** the final streak is zero and the longest is at least seven
- **AND** correcting the archive date to complete raises the final streak to eight if the preceding run was exactly seven

### Requirement: Read-only yearly heatmap

The owner SHALL be able to select any calendar year intersecting the habit's eligible interval, defaulting to the latest such year. Each date SHALL be distinguishable as complete, recorded incomplete, missing or ineligible without relying on color alone. Keyboard, pointer, touch and assistive technology users SHALL be able to inspect the date, status, saved value and applicable saved quantity target. Corrections SHALL remain in the range editor.

#### Scenario: Inspect dates and change year

- **WHEN** the owner selects a leap year
- **THEN** all 366 dates appear once, with dates before creation, after archive or in the future marked ineligible
- **AND** changing years reuses loaded history without changing lifetime counts or the editor range

#### Scenario: Inspect zero and false

- **WHEN** the owner inspects a saved zero or false
- **THEN** the cell identifies the exact value as recorded incomplete and distinguishes it from an eligible date with no entry

### Requirement: Consistent confirmed history

Both views SHALL reflect confirmed saves, corrections, clears, target changes and archives without manual reload. A failed write SHALL leave confirmed results intact.

#### Scenario: Preserve historical targets

- **WHEN** two consecutive days each record 4500 against effective targets of 5000 and 4000 respectively
- **THEN** the first is incomplete and the second complete in both views, with each day's own target available for inspection

#### Scenario: Repair and clear a gap

- **WHEN** the only completed dates are yesterday and three days ago and the owner completes the intervening date
- **THEN** with today missing, current and longest rise from one to three and the cell becomes complete
- **AND** clearing that date restores both counts to one and marks the cell missing

### Requirement: Load the heatmap on expansion

The SPA SHALL defer the heatmap's JavaScript until the owner expands Streaks and heatmap. The heatmap code and any required lifetime history read SHALL load independently after expansion. The section SHALL provide accessible loading and recovery feedback while Today and the correction controls remain usable.

#### Scenario: Browse with progress collapsed

- **WHEN** the verified owner opens Habits with a cold browser cache and keeps Streaks and heatmap collapsed
- **THEN** the browser requests neither the heatmap's JavaScript nor lifetime history
- **AND** Today and History remain usable

#### Scenario: Expand before the heatmap code is available

- **WHEN** the owner expands Streaks and heatmap on a slow connection and no fresh lifetime result is available
- **THEN** the browser starts the selected habit's lifetime read while the heatmap code is pending
- **AND** the section identifies the loading state

#### Scenario: Heatmap code is unavailable

- **WHEN** the heatmap code fails to load
- **THEN** the section identifies the failure and can be collapsed without losing the selected habit or correction draft
