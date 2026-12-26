# custom-tags Specification

## Purpose

Let the allowlisted owner manage a reusable catalog of named, colored tags for the planner.

## Requirements

### Requirement: Owner-only tag management

The SPA SHALL link to a Tags view at `/tags`. The view SHALL resolve the existing owner session before showing tag data or controls. Every tag API operation SHALL enforce the existing owner authorization policy.

#### Scenario: Signed-out or disallowed visitor opens Tags

- **WHEN** a signed-out or disallowed visitor opens `/tags`
- **THEN** the SPA shows the applicable sign-in or access-denied state without loading tag data

#### Scenario: Tag API authorization fails

- **WHEN** a tag operation receives a missing or invalid token, a valid token for a non-owner, or missing server authorization configuration
- **THEN** the operation returns the respective authorization error without reading or mutating the catalog

### Requirement: One-time starter tags

The first successful catalog access SHALL initialize work, learning, health, travel, and personal with preset colors. Initialization SHALL be atomic and SHALL occur at most once per owner. Starter tags SHALL have the same editing and deletion behavior as custom tags.

#### Scenario: Concurrent first access

- **WHEN** the owner accesses an uninitialized catalog concurrently from two sessions
- **THEN** both successful requests observe one initialized catalog with exactly one of each starter tag if no edits have occurred

#### Scenario: A starter tag is removed or renamed

- **WHEN** the owner deletes or renames a starter tag and later reopens the view
- **THEN** the change persists and the original starter tag does not return, even if the owner previously emptied the catalog

### Requirement: Persistent tag management

The owner SHALL be able to list, create, rename, recolor, and delete tags. Each tag SHALL have a stable identifier across edits. Deletion from the view SHALL require confirmation.

#### Scenario: Create and update a tag

- **WHEN** the owner creates a tag, then renames or recolors it
- **THEN** the updated tag retains its identifier and the new values appear on reopening Tags

#### Scenario: Cancel or confirm deletion

- **WHEN** the owner requests deletion
- **THEN** cancelling preserves the tag and confirming removes it from the persistent catalog

#### Scenario: Recover from a loading or save failure

- **WHEN** the catalog cannot be loaded or a mutation fails
- **THEN** the view shows a recoverable error and does not present the failed operation as successful

### Requirement: Valid tag names and colors

The system SHALL trim surrounding whitespace and require a name of 1–40 characters. It SHALL preserve display casing and enforce owner-wide uniqueness by comparing NFC-normalized, lowercased names. Each tag SHALL have a custom six-digit hexadecimal color in `#RRGGBB` form.

#### Scenario: Duplicate name

- **WHEN** the owner creates or renames a tag to a name that matches another tag after normalization
- **THEN** the API reports a conflict and the view explains that the name is already in use

#### Scenario: Invalid name or color

- **WHEN** the owner submits a blank or overlong name or a color outside the required format
- **THEN** the API rejects the input and the form explains the invalid field

#### Scenario: Color preview

- **WHEN** the owner views or edits a tag regardless of the chosen color
- **THEN** its name and controls remain readable and the color is presented with a visible swatch and a hex value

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
