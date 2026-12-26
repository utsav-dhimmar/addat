# Spec Delta

## ADDED Requirements

### Requirement: Milestone assignments

The owner SHALL be able to assign, replace and clear tags on open and completed milestones in any supported year. Year SHALL show each milestone's current tags. Assignment edits MUST preserve completion, counts, ordering, dates, notes and overdue status. Checking and reopening MUST preserve tags.

#### Scenario: Edit one of two goals

- **WHEN** the owner creates two goals with the same title, assigns work to one, completes it and replaces work with learning
- **THEN** Year still shows one of two complete and only the completed goal shows learning after reload
- **AND** reopening keeps learning and clearing it leaves both goals open in the same order

## MODIFIED Requirements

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
