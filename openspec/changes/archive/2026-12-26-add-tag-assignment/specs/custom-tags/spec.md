# Spec Delta

## MODIFIED Requirements

### Requirement: Accessible in-app deletion confirmation

The Tags view SHALL use an in-app confirmation dialog that identifies the selected tag and provides keyboard-operable cancel and confirm actions. The dialog SHALL warn that deletion removes the tag from all assignments while keeping the items. It SHALL close the dialog and clear the selection when protected access ends.

#### Scenario: Cancel by keyboard

- **WHEN** the owner opens deletion confirmation and presses Escape before submission
- **THEN** the tag remains and focus returns to the control that opened the dialog

#### Scenario: Confirm and recover from a failed delete

- **WHEN** the owner confirms deletion and the request fails while access remains valid
- **THEN** the dialog shows a recoverable error, retains the selected tag, and allows a retry or cancellation

#### Scenario: Delete succeeds

- **WHEN** the confirmed deletion succeeds
- **THEN** the dialog closes, the tag disappears, and focus moves to an available catalog control

#### Scenario: Access ends during confirmation

- **WHEN** the current delete request returns `401` or `403`
- **THEN** the dialog closes, the selected tag disappears from view and the applicable access state is reachable by keyboard

#### Scenario: Review the impact

- **WHEN** the owner opens the confirmation for health
- **THEN** it explains that deleting health removes the label across Habits and Planner, including archived and completed items, and keeps the items themselves
- **AND** cancelling preserves every assignment

## ADDED Requirements

### Requirement: Catalog identity across assignments

Every assignment SHALL follow the tag's stable identity and current catalog name and color. A deleted tag MUST disappear from effective assignments, including scheduled changes, individual overrides and completion snapshots. Missing references SHALL consume no slots, never reattach by name and be omitted on the next replacement of the set.

#### Scenario: Rename and recolor a shared tag

- **WHEN** the owner changes the name and color of a tag used in Habits, Week and Year
- **THEN** all three views reflect the updated catalog after refresh, including cached items, without any item edit

#### Scenario: Delete and recreate a tag

- **WHEN** the owner confirms deletion of one of five tags and later creates another tag with the same name
- **THEN** the confirmed deletion removes the old label immediately in that session and subsequent reads expose only the four remaining assignments
- **AND** the new tag is available for explicit selection in the freed slot and appears on no item automatically
- **AND** all affected items retain their identity and progress and permit unrelated edits
