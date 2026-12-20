# weekly-planning Specification

## Purpose

Let the owner organize a week, complete dated work and manage recurring weekday tasks while preserving earlier plans and individual changes.

## Requirements

### Requirement: Week selection and owner calendar

The protected `/planner` SHALL open on the current Monday–Sunday ISO week using the API's owner date. Previous, Next, Today and jump-to-date controls SHALL allow editing past, current and future weeks. Each week SHALL show its ISO label and seven dated days.

#### Scenario: Cross the week-year boundary

- **WHEN** the owner selects January 1, 2027
- **THEN** the planner shows December 28 through January 3 as 2026-W53
- **AND** Next opens 2027-W01 and Previous returns to the same saved plan

#### Scenario: Owner midnight passes

- **WHEN** Sunday becomes Monday in the owner's time zone while the planner is open or suspended
- **THEN** the planner refreshes the Today marker on rollover or return without moving the selection or losing a draft
- **AND** Today or a fresh visit opens the new week even if the device uses another time zone

#### Scenario: Calendar is unavailable

- **WHEN** the configured owner time zone is missing or invalid
- **THEN** the API returns 503 without reading or changing plans and the page offers retry

### Requirement: Weekly focus and notes

A weekly plan SHALL have one optional short Focus of the Week and one optional multiline plain-text note. The owner SHALL be able to save and clear each independently.

#### Scenario: Save across December and January

- **WHEN** the owner saves both fields on December 28, 2026 and reopens the week via January 1, 2027
- **THEN** both fields retain their contents including note line breaks
- **AND** clearing focus leaves notes and tasks intact and neither field carries into the next week

### Requirement: Dated one-off tasks

The owner SHALL be able to create a titled one-off task by date or weekday in the displayed week, rename it, move it to any date with completion intact, or delete it after confirmation. Tasks SHALL retain distinct identities and stable display order on reload. Unfinished tasks SHALL stay on their dates.

#### Scenario: Equivalent date choices

- **WHEN** the owner adds one task to Wednesday in 2026-W53 and another with the same title directly on December 30, 2026
- **THEN** two independent open tasks appear on that date and neither repeats next Wednesday

#### Scenario: Move and delete

- **WHEN** the owner completes a Sunday task and moves it to the following Monday
- **THEN** the previous week loses it and the destination contains exactly one completed task after reload
- **AND** cancelling deletion leaves it intact and confirming deletion removes only that task

### Requirement: Automatic weekday templates

A weekday template SHALL generate one open occurrence per matching date from its first date inclusive until its stop date exclusive, unless overridden. Each template SHALL have one title and one fixed weekday. Its start MUST match the weekday and be today or later at creation. Viewing a week SHALL require no manual application.

#### Scenario: Independent schedules

- **WHEN** two templates with the same title start next Friday
- **THEN** neither adds work this Friday and each supplies a distinct occurrence every Friday from next week
- **AND** revisiting a week never duplicates occurrences

#### Scenario: Invalid start

- **WHEN** the owner submits a Monday template starting on a Tuesday or before today
- **THEN** the API rejects the request with 400 and creates no template

### Requirement: Scheduled template changes

The Planner SHALL list active and upcoming templates and show scheduled changes. A rename or confirmed stop MUST use a matching date covered by the template today or later. A rename SHALL apply until the next scheduled change. Stopping SHALL cancel changes on or after the stop date. Changing weekday requires a separate template.

#### Scenario: Insert a rename before a scheduled rename

- **WHEN** a Friday template already has a March 5, 2027 rename and the owner schedules another from February 5, 2027 before either date
- **THEN** unmodified January tasks retain the previous title, February tasks use the February title and March 5 uses the March title

#### Scenario: Stop before a scheduled change

- **WHEN** the owner confirms a stop from February 19 in that schedule
- **THEN** earlier dates stay unchanged and the March rename is cancelled
- **AND** no new occurrences appear from February 19 onward

#### Scenario: Reject retroactive schedule changes

- **WHEN** the owner tries to stop or rename the series from yesterday or change its weekday in place
- **THEN** the API rejects the change and preserves the schedule

### Requirement: Individual completion and exceptions

The owner SHALL be able to complete and reopen any task, including future tasks. An occurrence SHALL support an individual rename and, while open, skip and restore. Skipped occurrences SHALL appear separately. A completed occurrence SHALL retain its saved title through template renames. Restoring or reopening a covered occurrence SHALL use its individual title if present, otherwise the title applicable on that date.

#### Scenario: Complete early and reopen

- **WHEN** the owner completes next Friday's review and later changes the template title from that Friday
- **THEN** the completed review retains its title and other Fridays keep independent completion states
- **AND** skipping the completed review is rejected until it is reopened, at which point it uses the new title absent an individual rename

#### Scenario: Set aside one date

- **WHEN** the owner renames just one occurrence, skips it and reloads
- **THEN** it is listed only among skipped tasks for that date and restoring it returns it open with its individual title
- **AND** other dates are unaffected and rescheduling just once requires skipping and adding a one-off task

### Requirement: Surviving work after a stop

On and after a template's stop date, completed and individually renamed occurrences SHALL survive as independent one-off tasks with their dates, saved titles and completion states. Skipped occurrences, including individually renamed ones, and untouched occurrences MUST disappear from those dates.

#### Scenario: Stop with several future exceptions

- **WHEN** the owner stops a series from the first of five Fridays containing a completed task, an open renamed task, a skipped renamed task, a skipped task and an untouched task respectively
- **THEN** only the first two remain, each once, with their saved states
- **AND** the owner can move, rename, toggle or delete either as a one-off without affecting earlier Fridays

### Requirement: Safe edits and recovery

Text edits SHALL use Save and Cancel. Checkboxes SHALL save immediately. The planner SHALL warn before voluntary navigation discards a draft. Writes MUST reject stale edits to the same record and prevent duplicate effects on retry. Recoverable failures SHALL keep confirmed data and drafts distinguishable and offer recovery.

#### Scenario: Discard or keep edits

- **WHEN** the owner tries to switch weeks with unsaved notes
- **THEN** staying preserves the draft and confirming departure discards it without saving
- **AND** cancelling a text edit restores the confirmed value

#### Scenario: Concurrent edit

- **WHEN** another tab saves the same task before the current draft is submitted
- **THEN** the API returns 409 without overwriting the newer version and the page retains the draft for comparison with refreshed data

#### Scenario: Rejected title

- **WHEN** a task or template title contains only whitespace
- **THEN** validation rejects the change without altering saved data

#### Scenario: Interrupted save

- **WHEN** a valid creation succeeds but its response is lost and the same request is retried
- **THEN** only one record exists

#### Scenario: Read or checkbox save fails

- **WHEN** a week cannot be loaded or a completion cannot be confirmed
- **THEN** the planner identifies the failure, offers retry and never presents a failed read as an empty week or an unconfirmed change as saved

### Requirement: Accessible weekly spread

The Planner SHALL present focus and notes above seven days in Monday–Sunday order, stack days on narrow screens and offer template management on the same page. All actions and states SHALL be keyboard accessible and identifiable without color alone.

#### Scenario: Narrow screen and keyboard

- **WHEN** the owner navigates the plan at 320 CSS pixels with long titles
- **THEN** all seven days, template controls, task states and errors are readable and reachable with visible focus and no page-wide horizontal scrolling

### Requirement: Private planner data

The SPA SHALL wait for owner verification before reading plans. Every planner operation SHALL authorize the owner before storage access and prevent shared caching. Protected access ending MUST clear drafts and private results immediately even when a save or warning is pending.

#### Scenario: Denied request

- **WHEN** credentials are missing or invalid, or a valid token belongs to another user
- **THEN** the API returns 401 or 403 respectively without reaching storage or disclosing planner data

#### Scenario: Session ends during a request

- **WHEN** the owner signs out, leaves protected routes, changes accounts or receives a current 401 or 403 during an edit
- **THEN** private data and drafts disappear and no late response can restore them in a replacement session
