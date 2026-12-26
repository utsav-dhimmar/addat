# Spec Delta

## ADDED Requirements

### Requirement: Assignment contracts on owner operations

The generated OpenAPI reference SHALL describe the supported assignment inputs and outputs on existing habit and planner operations. It MUST specify zero to five distinct owner catalog UUIDs, omission and clearing semantics, revision checks, bearer authentication and applicable validation, authorization, missing record, conflict and service errors.

#### Scenario: Inspect habit operations

- **WHEN** a reader opens the habit list, create and change operations
- **THEN** the reference shows tag IDs and the tag revision on summaries, optional creation tags for both habit types and the revision-checked `setTags` action
- **AND** daily entry contracts remain unchanged

#### Scenario: Inspect week and year operations

- **WHEN** a reader inspects the week and milestone reads and task, template and milestone writes
- **THEN** the reference describes assignments on returned items, dated defaults, individual override state and optional tags at creation
- **AND** it distinguishes omitted assignments on ordinary updates from empty replacement arrays and explains preservation on moves

#### Scenario: Inspect recurring actions and errors

- **WHEN** a reader inspects template changes and occurrence writes
- **THEN** the reference describes effective dates, `setTags`, occurrence-only `resetTags` and the required revisions
- **AND** it distinguishes invalid or unavailable tag selections (400) from revision conflicts (409)
