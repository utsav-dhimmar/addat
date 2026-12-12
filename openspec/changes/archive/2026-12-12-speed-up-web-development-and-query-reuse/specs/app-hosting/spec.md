# Spec Delta

## MODIFIED Requirements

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
