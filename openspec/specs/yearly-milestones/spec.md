# yearly-milestones Specification

## Purpose

Give the owner one place in Planner to record annual goals, see what is overdue and decide which goals to move to another year.

## Requirements

### Requirement: Independent Week and Year selections

The protected `/planner` page SHALL open on the current week and offer Week and Year views. The first Year visit SHALL use the API's current owner calendar year. Each view SHALL retain its own selection while the owner stays in Planner. Previous year, This year and Next year SHALL allow navigation independently of the selected week.

#### Scenario: Calendar year differs from the ISO week label

- **WHEN** the owner's date is January 1, 2027 in ISO week 2026-W53 and the owner opens Year for the first time
- **THEN** Year shows 2027 even if the device still reports December 31 or the owner browsed another week

#### Scenario: Switch views and reload

- **WHEN** the owner selects a different week, opens Year, advances to 2028, returns to Week and then opens Year again
- **THEN** Week retains the chosen week and Year retains 2028
- **AND** reloading `/planner` starts a new visit on the current week

#### Scenario: Return to the current year

- **WHEN** the owner browses previous and next years and activates This year
- **THEN** the view shows the current calendar year from a fresh owner date
- **AND** a late response for an earlier selection cannot replace it

### Requirement: Milestone details and identity

The owner SHALL be able to create, edit and clear optional fields on independent milestones in any supported year. Each milestone MUST have a trimmed nonblank single-line title up to 200 characters. Plain-text multiline notes up to 10,000 characters and a real target date in the milestone's year SHALL be optional. Save SHALL persist changes and Cancel SHALL leave confirmed values intact.

#### Scenario: Two goals with the same title

- **WHEN** the owner creates two identically titled milestones, one with notes and a target date and one without
- **THEN** both appear as distinct open milestones after returning to that year
- **AND** renaming one and clearing its notes and date leaves the other untouched

#### Scenario: Invalid values

- **WHEN** a title is blank or multiline, a field exceeds its limit, or the target for 2027 is February 29, 2027 or January 1, 2028
- **THEN** the save is rejected with validation feedback and the draft remains available for correction

#### Scenario: Discard a change

- **WHEN** the owner edits a saved milestone and cancels
- **THEN** its title, notes, date and completion remain unchanged

### Requirement: Manual completion and annual progress

The owner SHALL be able to check and reopen milestones immediately in past, current and future years. Year SHALL show the number completed out of the total for the selected year and a single list ordered by ascending target date with undated items last. Ties SHALL have stable order across reloads. Completion SHALL be independent of tasks, habits and tags.

#### Scenario: Early completion and reopening

- **WHEN** the owner checks a future milestone in a year with two of eight complete
- **THEN** the saved count becomes three of eight and the milestone keeps its position
- **AND** reopening it restores two of eight without changing its details

#### Scenario: Same-day and undated milestones

- **WHEN** two milestones share a target date and another has no date
- **THEN** the dated pair precedes the undated item in the same order after reload
- **AND** completing a weekly task or recording a habit changes none of them

#### Scenario: Empty year

- **WHEN** a selected year successfully loads with no milestones
- **THEN** the view shows zero of zero done and offers creation

### Requirement: Owner-date overdue status

Year SHALL label a milestone overdue exactly when it is open and its target date precedes the API's owner date. It SHALL refresh that date at owner midnight or on return after a missed boundary. A date change MUST preserve the selected year and leave unfinished milestones in their original year.

#### Scenario: New Year passes while reviewing December

- **WHEN** the owner leaves 2027 open across the change to January 1, 2028
- **THEN** an open milestone due December 31 gains the overdue label after refresh and the selection stays on 2027
- **AND** the milestone appears only in 2027

#### Scenario: Deadline exceptions

- **WHEN** the owner reviews an undated goal, a goal due today, a future goal and a completed past-due goal
- **THEN** none is marked overdue
- **AND** reopening the past-due goal restores its overdue label

### Requirement: Explicit moves between years

The owner SHALL be able to move a milestone to another year as one change preserving its identity, title, notes, assigned tags and completion. A dated milestone MUST have a valid replacement date in the destination year or an explicit choice to clear the date. A successful move SHALL keep the source year open, announce the destination and update both years' lists and counts.

#### Scenario: Move a leap-day milestone

- **WHEN** the owner moves a completed milestone dated February 29, 2028 to 2029
- **THEN** saving requires a valid new date or explicit clearing, with no automatic date adjustment
- **AND** after choosing February 28, 2029 and saving, the owner sees 2028 without that milestone and hears or sees “Moved to 2029”
- **AND** 2029 contains the same completed milestone exactly once with the chosen date

#### Scenario: Move without a date

- **WHEN** the owner moves an undated milestone or explicitly clears a dated milestone's target during a move
- **THEN** the destination contains the undated milestone and only the destination counts it

#### Scenario: Carry tags across years

- **WHEN** the owner moves a tagged milestone from 2027 to 2028 and later reopens the destination year
- **THEN** it appears once with the same assignment and is absent from 2027
- **AND** a request combining a year move with a different tag selection is rejected without changing either year

### Requirement: Confirmed deletion

Deleting a milestone SHALL require confirmation identifying the target. Confirmed deletion SHALL remove only that milestone and update the selected year's count.

#### Scenario: Delete one of two matching titles

- **WHEN** the owner cancels deletion and then confirms deletion of the completed one of two identically titled milestones
- **THEN** cancellation changes nothing and confirmation leaves only the open milestone after reload

### Requirement: Protected drafts and recoverable edits

The Planner SHALL warn before voluntary navigation discards a draft in either view and block local selection changes during saves. It SHALL distinguish confirmed data from pending or failed changes, preserve drafts on recoverable failures and offer recovery. Writes MUST reject stale revisions and prevent duplicate effects on retry.

#### Scenario: Keep a draft

- **WHEN** the owner declines to discard an edit while switching views, changing the selection or leaving Planner
- **THEN** the same editor and draft remain visible

#### Scenario: A concurrent edit wins

- **WHEN** another tab edits, moves or deletes a milestone before the owner submits an older revision
- **THEN** the stale write leaves the newer state intact and the owner sees the draft alongside refreshed values or an indication the milestone is no longer in this year
- **AND** no automatic resubmission occurs

#### Scenario: Uncertain save result

- **WHEN** a response is lost after a save and the same request is retried
- **THEN** the owner can recover the confirmed state without duplicating the milestone, reversing completion or resurrecting a deleted goal

#### Scenario: Loading fails

- **WHEN** the selected year cannot be refreshed
- **THEN** the view offers Retry and retains any confirmed data for that year without presenting a failed read as an empty year

### Requirement: Private milestone access

The SPA SHALL wait for a verified session before requesting or displaying milestones. Every operation SHALL authorize the owner before storage access and prevent shared caching. Ending protected access SHALL immediately clear private results and drafts, overriding any pending save or navigation prompt.

#### Scenario: Deny unauthorized requests

- **WHEN** a request has no valid bearer token or a valid token for another account
- **THEN** the API responds with 401 or 403 respectively, with no storage access or private content

#### Scenario: Late work after access ends

- **WHEN** sign-out starts, the account changes, the owner leaves the protected area or a current request returns 401 or 403
- **THEN** the draft and cached milestones disappear and late results cannot restore them or affect the next session

### Requirement: Accessible yearly planning

Year SHALL expose the selected view and year, progress, completion, overdue status, validation and save feedback without relying on color. All actions SHALL be keyboard operable with visible focus and accessible names.

#### Scenario: Review and edit on a narrow screen

- **WHEN** the owner uses a keyboard at 320 CSS pixels with long titles, notes and a validation error
- **THEN** all content and actions remain reachable without clipping or page-wide horizontal scrolling
- **AND** status changes are available to assistive technology

### Requirement: Milestone assignments

The owner SHALL be able to assign, replace and clear tags on open and completed milestones in any supported year. Year SHALL show each milestone's current tags. Assignment edits MUST preserve completion, counts, ordering, dates, notes and overdue status. Checking and reopening MUST preserve tags.

#### Scenario: Edit one of two goals

- **WHEN** the owner creates two goals with the same title, assigns work to one, completes it and replaces work with learning
- **THEN** Year still shows one of two complete and only the completed goal shows learning after reload
- **AND** reopening keeps learning and clearing it leaves both goals open in the same order

### Requirement: Load the Year view on selection

The SPA SHALL defer the Year view's JavaScript and milestone requests until the verified owner selects Year. When the selection needs a milestone read, that read SHALL be able to start while the view code loads. The view switch SHALL remain accessible during loading and code load failures.

#### Scenario: Open Planner and stay on Week

- **WHEN** the verified owner opens `/planner` with a cold browser cache and stays on Week
- **THEN** Week loads and the browser requests neither the Year view's JavaScript nor milestone data

#### Scenario: Select Year on a slow connection

- **WHEN** the owner activates Year, the Year view code is delayed, and a milestone read is needed
- **THEN** the milestone request starts while the code is pending and the page announces that Year is loading
- **AND** the owner can return to Week with the previous week's selection intact

#### Scenario: Year code is unavailable

- **WHEN** the Year view code fails to load after the owner selects Year
- **THEN** Planner identifies the loading failure and offers a way back to Week
