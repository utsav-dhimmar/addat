# Spec Delta

## ADDED Requirements

### Requirement: Yearly milestone operations in the published contract

The generated OpenAPI document SHALL describe the owner-only yearly milestone operations, including Firebase bearer security, year selection, input constraints, successful responses and applicable error responses. Existing documented operations SHALL remain available under the same documentation access rules.

#### Scenario: Read the milestone list for one year

- **WHEN** a visitor reads the enabled API reference
- **THEN** it declares `GET /api/planner/milestones` with an optional four-digit year defaulting to the owner's current calendar year
- **AND** it describes a 200 response containing the selected year, owner date, time zone and milestones with identifiers and revisions

#### Scenario: Save or remove a milestone

- **WHEN** a visitor inspects `PUT /api/planner/milestones/{milestoneId}` and `DELETE /api/planner/milestones/{milestoneId}`
- **THEN** the reference describes the UUID path parameter and the required PUT body with year, title, notes, nullable same-year target date, completion and expected revision
- **AND** it distinguishes creation at revision zero (201) from replacement at the current revision (200), describes the saved revision, and documents the required positive DELETE revision query parameter and empty 204 response

#### Scenario: Authorization and recovery

- **WHEN** a visitor checks the milestone operations
- **THEN** each declares bearer authentication and describes invalid input (400), missing or invalid credentials (401), disallowed access (403) and service unavailability (503)
- **AND** writes document missing records (404) and conflicting revisions or attempts to reuse deleted identifiers (409)
