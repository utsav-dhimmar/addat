# api-documentation Specification

## Purpose

Provides an interactive API reference so developers can discover the deployed operations, request inputs, responses, and authentication requirements.

## Requirements

### Requirement: Browser-accessible API reference

The application SHALL serve an interactive API reference at `GET /docs`. Both routes SHALL require explicit enablement in a non-production environment and SHALL return HTTP 404 in production or when configuration is missing, invalid, or disabled. When enabled, both routes SHALL be readable without signing in.

#### Scenario: Open the API reference directly

- **WHEN** a visitor opens `/docs` on an enabled non-production application origin without credentials
- **THEN** the application returns HTTP 200 with an HTML API reference that loads the OpenAPI document from the same origin

#### Scenario: Documentation is unavailable in production

- **WHEN** a client requests either documentation route in production, including when the enable flag is set
- **THEN** the application returns HTTP 404

#### Scenario: Documentation requires explicit enablement

- **WHEN** either documentation route is requested with missing, disabled, or invalid configuration
- **THEN** the application returns HTTP 404

### Requirement: Published OpenAPI contract

The application SHALL serve its OpenAPI document at `GET /openapi.yaml`. The document SHALL describe the deployed health, week info, session, tag, and habit operations, including their inputs, responses, and authentication requirements.

#### Scenario: Retrieve the current API contract

- **WHEN** a client requests `/openapi.yaml` in an enabled environment
- **THEN** the application returns HTTP 200 with a valid OpenAPI document in YAML that declares `GET /api/health`, `GET /api/week-info`, `GET /api/auth/session`, `GET /api/tags`, `POST /api/tags`, `PATCH /api/tags/{tagId}`, and `DELETE /api/tags/{tagId}`
- **AND** the document also declares `GET /api/habits`, `POST /api/habits`, `PATCH /api/habits/{habitId}`, `GET /api/habits/{habitId}/entries`, `PUT /api/habits/{habitId}/entries/{date}`, and `DELETE /api/habits/{habitId}/entries/{date}`

#### Scenario: Session verification still requires authentication

- **WHEN** a visitor reads the session operation or invokes it without credentials
- **THEN** the reference describes the Firebase bearer token requirement and the API rejects the unauthenticated request with HTTP 401 when auth is configured

#### Scenario: Tag operations require authentication

- **WHEN** a visitor reads any tag operation in the published reference
- **THEN** the reference describes the Firebase bearer token requirement and the operation's authorization errors

#### Scenario: Habit operations require authorization and document date inputs

- **WHEN** a visitor reads any habit operation in the published reference
- **THEN** the reference describes the Firebase bearer token requirement and the operation's authorization errors
- **AND** entry operations document their date parameters and the applicable validation responses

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
