# app-hosting Specification

## Purpose

Defines how the application is delivered and reached: a single deployment serves both the web SPA and the `/api/*` surface, with identical behavior in local development and production, so client and API always ship together.

## Requirements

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

Running the app locally SHALL match production API and SPA behavior. The local web dev server SHALL serve the SPA and forward requests for `/api/*`, `/docs`, and `/openapi.yaml` to the local Worker. The root `pnpm dev` command SHALL start both servers directly from source without running a frontend production build or requiring built SPA assets.

#### Scenario: Dev API integration

- **WHEN** the SPA running in local development fetches `/api/health`
- **THEN** the request reaches the locally running API process and its response is displayed by the SPA

#### Scenario: Dev documentation integration

- **WHEN** a browser opens `/docs` on the local web dev origin with both development servers running and documentation explicitly enabled
- **THEN** the reference renders and loads the OpenAPI document from the local web dev origin

#### Scenario: Clean development startup

- **WHEN** a developer runs `pnpm dev` with dependencies installed, local settings configured and no `apps/web/dist`
- **THEN** the web origin serves a direct visit to `/status` and reaches the local API without producing a frontend build

#### Scenario: Edit a running screen

- **WHEN** a developer saves a change to a visible component during local development
- **THEN** the browser reflects the change without a production build or server restart

### Requirement: Single local environment file

The supported local workflow SHALL use the ignored repository-root `.env` as the sole environment file for the SPA and Worker. The repository SHALL provide one root `.env.example` with placeholder values and identify which settings are browser-visible and which belong to the Worker.

#### Scenario: Configure both apps from the root

- **WHEN** a developer copies the root template to `.env`, supplies local Firebase settings, and runs the root development command
- **THEN** the SPA can initialize Google sign-in and the local Worker can verify the configured owner's session without a workspace dotenv or Wrangler `.dev.vars` file

#### Scenario: Enable documentation locally

- **WHEN** the developer enables documentation for development in the root `.env` and starts the apps
- **THEN** both documentation URLs respond through the local web origin

### Requirement: Worker configuration stays server-side

Browser artifacts SHALL contain only the designated public Firebase configuration. Deployed Worker settings and secrets SHALL be supplied through Cloudflare bindings independently of the local `.env`.

#### Scenario: Build the browser with local configuration present

- **WHEN** the SPA is built with public Firebase settings and an owner UID in the root `.env`
- **THEN** the SPA receives the public Firebase settings and its assets exclude the owner UID and other Worker-only values

#### Scenario: Run a deployed Worker

- **WHEN** the application runs on Cloudflare
- **THEN** owner authorization and documentation availability use deployed Worker bindings, with the existing fail-closed behavior when required settings are absent

### Requirement: Lower latency for authenticated Firestore requests

The app SHALL reduce warmed Planner Week API latency in both local development and a Cloudflare Workers Free deployment. Protected requests MUST continue to verify the owner before storage access and prevent shared caching of private responses.

#### Scenario: Authenticated Week loads with lower latency

- **WHEN** the baseline and candidate load the same populated week using the same client, fixture, and environment with warmed runtimes and requests reaching the Worker
- **THEN** the candidate has lower median and 95th-percentile client elapsed time in each environment
- **AND** the response preserves the same weekly text, tasks, exceptions, template history and effective tag assignments

#### Scenario: Missing or denied access after a successful authenticated request

- **WHEN** a missing, invalid, or non-owner credential reaches a Worker that has recently served the owner successfully
- **THEN** the request still receives the applicable 401 or 403 response before accessing Firestore

### Requirement: Reproducible before and after latency report

The project SHALL provide a visual comparison backed by live Firebase measurements for local development and a deployed Workers Free environment. The report MUST identify the tested revisions, fixture, sample counts, timing boundaries and errors.

#### Scenario: Report covers reads and a save

- **WHEN** the performance comparison is run
- **THEN** it shows client API p50 and p95 in milliseconds for Planner Week, Habits Today, Planner Year and a representative habit-entry save, with a separate browser measurement for the confirmed Week and Habits views and the save through confirmed refresh
- **AND** it reports first-request or credential-miss observations with their own sample counts and labels sessions where the SPA reused data without making an API request

#### Scenario: A comparison is incomplete or regresses

- **WHEN** a measurement environment is unavailable, failures occur, or a path slows down
- **THEN** the report identifies the gap, failure counts, or regression using the observed results
- **AND** it labels a component probe as such and does not substitute it for missing application measurements

### Requirement: Transport security and framing headers on every response

The deployment SHALL send a `Strict-Transport-Security` header with a one-year `max-age` and `includeSubDomains` on every response it produces, whether the Worker or static asset routing serves it. Every HTML document it serves, including the SPA entry document and the documentation page, SHALL also forbid framing.

#### Scenario: Worker response carries transport security

- **WHEN** a client receives any response from a route the Worker handles, including a JSON error response
- **THEN** the response carries the `Strict-Transport-Security` header

#### Scenario: SPA entry document carries transport security and framing protection

- **WHEN** a browser loads the SPA entry document at `/` or through a deep link such as `/planner`
- **THEN** the response carries the `Strict-Transport-Security` header
- **AND** it forbids framing with a `Content-Security-Policy` limited to `frame-ancestors 'none'` and with `X-Frame-Options: DENY`

#### Scenario: Built static asset carries transport security

- **WHEN** a client requests a built asset such as a hashed script
- **THEN** the response carries the `Strict-Transport-Security` header

#### Scenario: Documentation page carries transport security and framing protection

- **WHEN** the documentation page is served on an enabled non-production origin
- **THEN** its response carries the `Strict-Transport-Security` header and forbids framing
