# API Documentation Spec Delta

## MODIFIED Requirements

### Requirement: Published OpenAPI contract

The application SHALL serve its OpenAPI document at `GET /openapi.yaml`. The document SHALL describe the deployed health, week info, session, and tag operations, including their inputs, responses, and authentication requirements.

#### Scenario: Retrieve the current API contract

- **WHEN** a client requests `/openapi.yaml` in an enabled environment
- **THEN** the application returns HTTP 200 with a valid OpenAPI document in YAML that declares `GET /api/health`, `GET /api/week-info`, `GET /api/auth/session`, `GET /api/tags`, `POST /api/tags`, `PATCH /api/tags/{tagId}`, and `DELETE /api/tags/{tagId}`

#### Scenario: Session verification still requires authentication

- **WHEN** a visitor reads the session operation or invokes it without credentials
- **THEN** the reference describes the Firebase bearer token requirement and the API rejects the unauthenticated request with HTTP 401 when auth is configured

#### Scenario: Tag operations require authentication

- **WHEN** a visitor reads any tag operation in the published reference
- **THEN** the reference describes the Firebase bearer token requirement and the operation's authorization errors
