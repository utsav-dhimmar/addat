# Spec Delta: app-hosting

## Purpose

Defines how the application is delivered and reached: a single deployment serves both the web SPA and the `/api/*` surface, with identical behavior in local development and production, so client and API always ship together.

## ADDED Requirements

### Requirement: Single deployment serves SPA and API

The system SHALL serve the built SPA assets and handle requests under `/api/*` from one deployment. Paths under `/api/*` MUST be handled by the API; paths outside `/api/*` MUST be resolved as static assets or the SPA entry document.

#### Scenario: API request routed to the API

- **WHEN** a client sends a request to `/api/health`
- **THEN** the response is produced by the API (a JSON body), not the SPA fallback

#### Scenario: Built static asset is served

- **WHEN** a client requests a hashed SPA asset produced by the web build
- **THEN** the deployment returns that asset's built content

#### Scenario: Unknown API path returns a JSON error, not the SPA

- **WHEN** a client requests an undefined path under `/api/*` (e.g. `/api/does-not-exist`)
- **THEN** the deployment responds with an HTTP 404 and a JSON error body, and never returns the SPA entry document

### Requirement: SPA deep-link fallback

The deployment SHALL respond to any non-API GET request for a path that does not match a static file with the SPA entry document (HTTP 200, HTML), so client-side routes survive refresh and direct entry.

#### Scenario: Deep link works on refresh

- **WHEN** the browser reloads a client-side route such as `/status`
- **THEN** the server responds with the SPA entry document and the application renders that route

### Requirement: Local development matches production behavior

Running the app locally SHALL provide the same user-observable behavior as production: the SPA is served on the local web dev server and `/api/*` requests made by the SPA reach the locally running API and return its responses.

#### Scenario: Dev API integration

- **WHEN** the SPA running in local development fetches `/api/health`
- **THEN** the request reaches the locally running API process and its response is displayed by the SPA
