# Tag Assignment Spec Delta

## ADDED Requirements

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
