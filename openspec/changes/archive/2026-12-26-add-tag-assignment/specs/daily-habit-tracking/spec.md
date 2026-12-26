# Spec Delta

## ADDED Requirements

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
