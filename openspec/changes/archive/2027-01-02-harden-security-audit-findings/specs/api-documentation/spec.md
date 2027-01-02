# Spec Delta

## MODIFIED Requirements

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
