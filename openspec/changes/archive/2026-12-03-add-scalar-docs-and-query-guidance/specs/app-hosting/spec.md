# Spec Delta

## MODIFIED Requirements

### Requirement: Single deployment serves SPA and API

The system SHALL serve the built SPA assets, the API under `/api/*`, and the documentation at `/docs` and `/openapi.yaml` from one deployment. The Worker MUST handle the API and documentation routes. Other paths MUST be resolved by static asset routing and SPA fallback.

#### Scenario: API request routed to the API

- **WHEN** a client sends a request to `/api/health`
- **THEN** the response is produced by the API (a JSON body), not the SPA fallback

#### Scenario: Built static asset is served

- **WHEN** a client requests a hashed SPA asset produced by the web build
- **THEN** the deployment returns that asset's built content

#### Scenario: Unknown API path returns a JSON error, not the SPA

- **WHEN** a client requests an undefined path under `/api/*` (e.g. `/api/does-not-exist`)
- **THEN** the deployment responds with an HTTP 404 and a JSON error body, and never returns the SPA entry document

#### Scenario: Browser navigation reaches the documentation

- **WHEN** a browser navigates directly to `/docs` on an enabled non-production origin and loads `/openapi.yaml`
- **THEN** the Worker serves the reference HTML and the OpenAPI document at their respective URLs

#### Scenario: Disabled documentation bypasses the SPA fallback

- **WHEN** a browser navigates directly to either disabled documentation path on a deployed origin
- **THEN** the Worker returns HTTP 404

### Requirement: SPA deep-link fallback

The deployment SHALL respond to any GET request outside the API and documentation routes that does not match a static file with the SPA entry document (HTTP 200, HTML), so client-side routes survive refresh and direct entry.

#### Scenario: Deep link works on refresh

- **WHEN** the browser reloads a client-side route such as `/status`
- **THEN** the server responds with the SPA entry document and the application renders that route

### Requirement: Local development matches production behavior

Running the app locally SHALL match production API and SPA behavior. The local web dev server SHALL serve the SPA and forward requests for `/api/*`, `/docs`, and `/openapi.yaml` to the local Worker.

#### Scenario: Dev API integration

- **WHEN** the SPA running in local development fetches `/api/health`
- **THEN** the request reaches the locally running API process and its response is displayed by the SPA

#### Scenario: Dev documentation integration

- **WHEN** a browser opens `/docs` on the local web dev origin with both development servers running and documentation explicitly enabled
- **THEN** the reference renders and loads the OpenAPI document from the local web dev origin
