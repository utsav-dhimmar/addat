# Custom Tags Spec Delta

## Purpose

Let the allowlisted owner manage a reusable catalog of named, colored tags for the planner.

## ADDED Requirements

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
