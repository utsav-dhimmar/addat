# Spec Delta

## MODIFIED Requirements

### Requirement: Published OpenAPI contract

The application SHALL serve its OpenAPI document at `GET /openapi.yaml`. The document SHALL describe the deployed health, week info, session, tag, habit, and weekly planner operations, including their inputs, responses, and authentication requirements.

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

#### Scenario: Planner operations describe authorization, dates and conflicts

- **WHEN** a visitor reads the enabled API reference
- **THEN** it declares `GET /api/planner/week`, `PATCH /api/planner/weeks/{monday}`, `PUT /api/planner/tasks/{taskId}`, `DELETE /api/planner/tasks/{taskId}`, `PUT /api/planner/templates/{templateId}`, `PATCH /api/planner/templates/{templateId}` and `PUT /api/planner/templates/{templateId}/occurrences/{date}`
- **AND** it describes Firebase bearer authorization, date and revision inputs, successful responses and applicable validation, authorization, missing resource, conflict and service errors
