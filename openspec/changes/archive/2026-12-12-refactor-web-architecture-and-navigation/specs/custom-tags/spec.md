# Spec Delta

## MODIFIED Requirements

### Requirement: Recoverable tag editing

The Tags editor SHALL associate validation feedback with the affected field and preserve entered values after a failed save while access remains valid. The editor SHALL reset to the intended defaults after a successful create or when the owner explicitly switches to a different tag. Loss of protected access SHALL discard drafts.

#### Scenario: Multiple fields need correction

- **WHEN** the owner submits a blank name and an invalid hex color
- **THEN** each error is shown alongside its field and exposed to assistive technology

#### Scenario: Duplicate name or service failure

- **WHEN** the server rejects a save due to a duplicate name or a recoverable service failure
- **THEN** the editor preserves both values so the owner can correct the name or retry
- **AND** duplicate-name feedback is associated with the name field

#### Scenario: Explicitly switch editor context

- **WHEN** the owner starts editing a different tag or returns to the new tag editor
- **THEN** the fields show the selected tag's values or the new tag defaults, respectively

#### Scenario: Access ends during editing

- **WHEN** the current tag save returns `401` or `403`
- **THEN** the editor and catalog disappear and the next verified session cannot recover the prior draft

### Requirement: Accessible in-app deletion confirmation

The Tags view SHALL use an in-app confirmation dialog that identifies the selected tag and provides keyboard-operable cancel and confirm actions. It SHALL close the dialog and clear the selection when protected access ends.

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
