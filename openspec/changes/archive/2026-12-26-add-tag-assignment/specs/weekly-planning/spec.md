# Spec Delta

## ADDED Requirements

### Requirement: Tags on dated tasks

The owner SHALL be able to assign, replace and clear tags on one-off tasks. Each dated row SHALL show its effective tags. Renaming, completing, reopening and moving a task SHALL preserve its assignment unless explicitly edited.

#### Scenario: Move a completed task

- **WHEN** the owner completes a tagged Sunday task and moves it to Monday of the following week
- **THEN** it appears once in the destination with its tags and completion intact and is absent from Sunday after reload
- **AND** a second task with the same title retains its own tags

### Requirement: Dated template assignments

The owner SHALL see current and scheduled tags in template management and be able to set defaults at creation and from a covered matching date today or later. Each change SHALL apply until the next tag change or stop independently of title changes. An open occurrence without an override SHALL inherit the tags for its date.

#### Scenario: Insert a change between two defaults

- **WHEN** a Friday template starts with work, changes to personal on March 5, 2027 and the owner inserts learning from February 5 before either change takes effect
- **THEN** unmodified January occurrences show work, February occurrences show learning and March 5 shows personal
- **AND** a rename on February 12 leaves this schedule intact

#### Scenario: Reject an invalid effective date

- **WHEN** the owner requests a tag change before today, outside coverage or on a different weekday
- **THEN** the API returns 400 without altering any title, tag or occurrence

### Requirement: Tag overrides for a single date

An open, unskipped occurrence SHALL allow replacing its full set for that date only or explicitly returning to template tags. An empty override MUST stay empty until reset. The view SHALL distinguish inherited and individual assignments even when the effective sets match. Changes MUST check both occurrence and template revisions.

#### Scenario: Keep a date untagged

- **WHEN** the owner clears tags for just one Friday and later changes the series default from that Friday
- **THEN** that Friday remains untagged and other inheriting dates follow their scheduled defaults
- **AND** choosing Use template tags restores inheritance without changing an individual title

#### Scenario: Last overridden tag is deleted

- **WHEN** the catalog loses the only tag in an individual override
- **THEN** the occurrence has an explicit empty override and does not fall back to the template

#### Scenario: Skip and restore

- **WHEN** an individually tagged date is skipped
- **THEN** the skipped list shows its tags and assignment edits are rejected until restoration
- **AND** restoring the occurrence recovers the override without affecting other dates

#### Scenario: Stale template while editing one date

- **WHEN** the template revision changes while a single-date assignment draft is open
- **THEN** saving the older draft returns 409 and preserves both the confirmed state and the draft for review

### Requirement: Completion freezes recurring assignments

Completing a recurring date SHALL preserve its effective tag identities until reopening, subject to catalog changes. The owner MUST reopen a covered completed occurrence before editing its tags. Reopening SHALL restore the individual override if present or the template defaults for that date otherwise.

#### Scenario: Finish two dates early

- **WHEN** the owner completes one inherited and one individually tagged Friday early and changes the template tags from the first Friday
- **THEN** both completed dates retain their respective assignments and reject direct retagging
- **AND** reopening both gives the first the new defaults and the second its override

## MODIFIED Requirements

### Requirement: Surviving work after a stop

On and after a template's stop date, unskipped occurrences that are completed, individually renamed or have an individual tag override SHALL survive as independent one-off tasks with their dates, titles, effective tags and completion states as of the stop decision. An explicit empty override counts. Skipped occurrences and all remaining untouched occurrences MUST disappear from those dates.

#### Scenario: Stop with several future exceptions

- **WHEN** the owner stops a series from the first of five Fridays containing a completed task, an open renamed task, a skipped renamed task, a skipped task and an untouched task respectively
- **THEN** only the first two remain, each once, with their saved states
- **AND** the owner can move, rename, toggle or delete either as a one-off without affecting earlier Fridays

#### Scenario: Preserve a tag-only exception

- **WHEN** the owner stops a series before a scheduled rename and a subsequent date with only an individual tag change
- **THEN** that date survives once with the title it showed immediately before the stop and its individual tags
- **AND** the canceled rename is absent from upcoming changes and earlier template edits cannot alter the survivor
- **AND** moving the survivor preserves its identity and tags

#### Scenario: Distinguish cleared, reset and skipped dates

- **WHEN** a stop covers three open dates with only an explicit empty override, a reset override and a skipped tagged override respectively
- **THEN** only the first survives as an untagged one-off

#### Scenario: Preserve inherited tags on individually renamed work

- **WHEN** an individually renamed occurrence inherits a future tag change and the owner stops the series before that change
- **THEN** the survivor keeps its individual title and the tags it displayed before the stop even if the stop is later moved earlier
