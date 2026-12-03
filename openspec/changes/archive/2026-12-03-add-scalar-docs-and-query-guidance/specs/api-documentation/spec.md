# Spec Delta

## Purpose

Provides an interactive API reference so developers can discover the deployed operations, request inputs, responses, and authentication requirements.

## ADDED Requirements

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

The application SHALL serve its OpenAPI document at `GET /openapi.yaml`. The document SHALL describe the deployed health, week info, and session operations, including their inputs, responses, and authentication requirements.

#### Scenario: Retrieve the current API contract

- **WHEN** a client requests `/openapi.yaml` in an enabled environment
- **THEN** the application returns HTTP 200 with a valid OpenAPI document in YAML that declares `GET /api/health`, `GET /api/week-info`, and `GET /api/auth/session`

#### Scenario: Session verification still requires authentication

- **WHEN** a visitor reads the session operation or invokes it without credentials
- **THEN** the reference describes the Firebase bearer token requirement and the API rejects the unauthenticated request with HTTP 401 when auth is configured
