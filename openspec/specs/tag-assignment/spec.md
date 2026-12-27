# tag-assignment Specification

## Purpose

Let the owner label habits and planner items consistently using the existing catalog while preserving each item's independent history and progress.

## Requirements

### Requirement: Optional assignment from the owner's catalog

The owner SHALL be able to select zero to five distinct existing tags when creating or editing habits, one-off tasks, weekday templates and milestones. Saving a selection SHALL replace the set atomically with the item edit. Clearing SHALL remove all selected tags. Cancel SHALL leave the saved item unchanged.

#### Scenario: Select and replace

- **WHEN** the owner creates an item with work and learning, reopens it, removes work and saves
- **THEN** only learning appears after reload and both tags remain in the catalog
- **AND** cancelling a later attempt to clear learning preserves it

#### Scenario: Existing items and omitted fields

- **WHEN** a record predates assignment or a new item omits tags
- **THEN** it starts untagged
- **AND** an ordinary update that omits tags preserves any current assignment while an explicit empty set clears it

#### Scenario: Enforce the limit

- **WHEN** the owner selects five tags
- **THEN** the editor explains the limit and permits removing a selection before adding another
- **AND** a request containing six IDs, a duplicate identity or a malformed ID returns 400 without saving any part of the request

### Requirement: Accessible assignment and display

The SPA SHALL show each assigned tag's current name and color with readable text independent of the chosen color. Selection, removal, save, cancel and feedback MUST be keyboard accessible. Editors SHALL distinguish an empty catalog from a failed read and keep catalog management on `/tags`.

#### Scenario: Five long names

- **WHEN** the owner views and edits five 40-character tag names at 320 CSS pixels using only a keyboard
- **THEN** all names and controls remain readable and reachable with visible focus and no page-wide horizontal scrolling
- **AND** selection state and validation feedback are available to assistive technology

#### Scenario: Empty catalog or failed catalog request

- **WHEN** the catalog loads successfully with no tags
- **THEN** the editor identifies the empty catalog, points to Tags and allows saving an untagged item
- **AND** a failed catalog request instead offers retry without clearing assignments or blocking unrelated edits to loaded items

### Requirement: Assignment integrity and recovery

The API SHALL accept only tags present in the verified owner's catalog at assignment time. Invalid selection or stale revision MUST leave the entire item unchanged. While access remains valid the SPA SHALL distinguish drafts from confirmed data, retain user input after recoverable failures and allow review before retry.

#### Scenario: A selection becomes unavailable

- **WHEN** a submitted tag was deleted in another tab or belongs to a different owner
- **THEN** the API returns 400 for an unavailable tag without disclosing its origin
- **AND** the editor refreshes the catalog, explains the unavailable choice and keeps remaining selections and other fields for review without automatically resubmitting

#### Scenario: Competing edits

- **WHEN** a newer assignment has been saved and an older revision is submitted
- **THEN** the API returns 409 and the owner can compare the draft with refreshed values before retrying or cancelling

### Requirement: Private assignment data

The SPA SHALL wait for a verified session before loading or displaying assignments. All assignment operations MUST enforce owner authorization before storage access and prevent shared caching. Ending access MUST discard selections, drafts and private results.

#### Scenario: Unauthorized assignment

- **WHEN** a request has missing or invalid credentials or valid credentials for a disallowed account
- **THEN** the API returns 401 or 403 respectively without accessing item or catalog storage

#### Scenario: Session ends during a save

- **WHEN** sign-out, account replacement, leaving protected routes or a current 401 or 403 ends access during editing
- **THEN** private labels and drafts disappear and no late result can restore them in a subsequent session

### Requirement: Load the Week tag picker on edit

The Week view SHALL show saved tag labels independently of the tag picker's JavaScript. It SHALL request the picker code when the owner opens an editor that accepts assignments. The editor SHALL identify picker loading and failure without losing the draft or blocking unrelated fields.

#### Scenario: Review tagged items on Week

- **WHEN** the owner opens Week with a cold browser cache and views tagged tasks and templates
- **THEN** their current tag labels appear when the catalog is available and the browser makes no request for the picker code

#### Scenario: Open a tag-capable editor on a slow connection

- **WHEN** the owner opens a Week editor that accepts assignments and a catalog read is needed
- **THEN** the catalog request starts while the picker code is pending and the editor announces that the picker is loading
- **AND** the picker allows keyboard search and selection when ready

#### Scenario: The picker code is unavailable

- **WHEN** the picker code fails to load
- **THEN** the editor identifies the failure, preserves the draft and allows the owner to cancel or save other valid changes with existing assignments preserved
