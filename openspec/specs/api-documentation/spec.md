# api-documentation Specification

## Purpose

Provides an interactive API reference so developers can discover the deployed operations, request inputs, responses, and authentication requirements.

## Requirements

### Requirement: Browser-accessible API reference

The application SHALL serve an interactive API reference at `GET /docs`. Both routes SHALL require explicit enablement in a non-production environment and SHALL return HTTP 404 in production or when configuration is missing, invalid, or disabled. When enabled, both routes SHALL be readable without signing in. The reference page SHALL load its script from a URL that names exactly one released version of the package and MUST NOT load an unversioned or `latest` script.

#### Scenario: Open the API reference directly

- **WHEN** a visitor opens `/docs` on an enabled non-production application origin without credentials
- **THEN** the application returns HTTP 200 with an HTML API reference that loads the OpenAPI document from the same origin

#### Scenario: Documentation is unavailable in production

- **WHEN** a client requests either documentation route in production, including when the enable flag is set
- **THEN** the application returns HTTP 404

#### Scenario: Documentation requires explicit enablement

- **WHEN** either documentation route is requested with missing, disabled, or invalid configuration
- **THEN** the application returns HTTP 404

#### Scenario: Reference script names one exact release

- **WHEN** a visitor opens the enabled reference page and reads its HTML
- **THEN** every third-party script URL names an exact released version of the package
- **AND** no script URL is unversioned or names `latest`

#### Scenario: A later release is published

- **WHEN** a new release of the reference package is published after the page was deployed
- **THEN** the page keeps loading the release it was deployed with until the application is updated

### Requirement: Published OpenAPI contract

The application SHALL serve its OpenAPI document at `GET /openapi.yaml`. The document SHALL describe the deployed health, week info, session, tag, habit, and weekly planner operations, including their inputs, responses, and authentication requirements.

#### Scenario: Retrieve the current API contract

- **WHEN** a client requests `/openapi.yaml` in an enabled environment
- **THEN** the application returns HTTP 200 with a valid OpenAPI document in YAML that declares `GET /api/health`, `GET /api/week-info`, `GET /api/auth/session`, `POST /api/auth/sign-out`, `GET /api/tags`, `POST /api/tags`, `PATCH /api/tags/{tagId}`, and `DELETE /api/tags/{tagId}`
- **AND** the document also declares `GET /api/habits`, `POST /api/habits`, `PATCH /api/habits/{habitId}`, `GET /api/habits/{habitId}/entries`, `PUT /api/habits/{habitId}/entries/{date}`, and `DELETE /api/habits/{habitId}/entries/{date}`

#### Scenario: Session verification still requires authentication

- **WHEN** a visitor reads the session operation or invokes it without credentials
- **THEN** the reference describes the Firebase bearer token requirement and the API rejects the unauthenticated request with HTTP 401 when auth is configured

#### Scenario: Sign-out requires authentication

- **WHEN** a visitor reads the sign-out operation in the published reference
- **THEN** it declares Firebase bearer authentication and describes its empty `204` response with `401`, `403` and `503` errors

#### Scenario: Tag operations require authentication

- **WHEN** a visitor reads any tag operation in the published reference
- **THEN** the reference describes the Firebase bearer token requirement and the operation's authorization errors

#### Scenario: Habit operations require authorization and document date inputs

- **WHEN** a visitor reads any habit operation in the published reference
- **THEN** the reference describes the Firebase bearer token requirement and the operation's authorization errors
- **AND** entry operations document their date parameters and the applicable validation responses

#### Scenario: Planner operations describe authorization, dates and conflicts

- **WHEN** a visitor reads the enabled API reference
- **THEN** it declares `GET /api/planner/week`, `PATCH /api/planner/weeks/{monday}`, `PUT /api/planner/tasks/{taskId}`, `DELETE /api/planner/tasks/{taskId}`, `PUT /api/planner/templates/{templateId}`, `PATCH /api/planner/templates/{templateId}` and `PUT /api/planner/templates/{templateId}/occurrences/{date}`
- **AND** it describes Firebase bearer authorization, date and revision inputs, successful responses and applicable validation, authorization, missing resource, conflict and service errors

### Requirement: OpenAPI contract generated from the active API

The published OpenAPI document SHALL derive operation paths, methods, query parameters, response schemas and status codes, and authentication requirements from the operation definitions and validation contracts used by the application.

#### Scenario: Retrieve the generated contract

- **WHEN** a client requests `GET /openapi.yaml` in an enabled non-production environment
- **THEN** the response is valid OpenAPI YAML served as `application/yaml` and describes the public health and week-info operations and the bearer-protected session operation

#### Scenario: Update a registered operation or shared schema

- **WHEN** a documented operation or one of its validation contracts changes and the application is rebuilt
- **THEN** the served document reflects the change without a separate edit to an OpenAPI document

#### Scenario: Access generated documentation when disabled

- **WHEN** a client requests either documentation URL in production or without valid explicit enablement
- **THEN** the Worker returns HTTP 404

#### Scenario: Publish a create, update, or delete operation

- **WHEN** a create, update, or delete operation is registered with the API
- **THEN** the published request contract describes the same inputs and constraints used by the SPA and API, including identifiers, required fields, and a request body when the operation defines one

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
