# Spec Delta: app-navigation

## Purpose

Defines the client-side navigation behavior of the SPA: the scaffold's route inventory, reload-free navigation between routes, a dedicated not-found view, and history-correct back navigation — the foundation every future feature route will extend.

## ADDED Requirements

### Requirement: Home route

The SPA SHALL render a home view at `/` that identifies the application and provides links to the other scaffold routes.

#### Scenario: Opening the app root

- **WHEN** a user opens `/`
- **THEN** the home view is rendered with the application identity and visible navigation to the other scaffold routes

### Requirement: About route

The SPA SHALL render an about view at `/about` describing the application.

#### Scenario: Navigating to about

- **WHEN** a user navigates to `/about`
- **THEN** the about view is rendered

### Requirement: Live status route backed by the API

The SPA SHALL render a status view at `/status` that displays live service status fetched from the API health endpoint. If the API cannot be reached, the view MUST show an error state instead of failing to render.

#### Scenario: Status retrieved from the API

- **WHEN** a user opens `/status` while the API is reachable
- **THEN** the view displays the service status reported by the health endpoint (including its reported status value and timestamp)

#### Scenario: API unreachable shows error state

- **WHEN** a user opens `/status` while the API cannot be reached
- **THEN** the view renders an explicit error state describing the failure

### Requirement: Unknown paths render a not-found view

The SPA SHALL render a dedicated not-found view for any path that has no matching route, and that view MUST offer navigation back to a valid route.

#### Scenario: Visiting an undefined path

- **WHEN** a user navigates to `/this-route-does-not-exist`
- **THEN** the not-found view is rendered with a link back to `/`

### Requirement: Internal navigation without page reload

Following an internal link SHALL update the URL and the rendered view without a full document reload.

#### Scenario: Client-side transition between routes

- **WHEN** a user follows an internal link from `/` to `/status`
- **THEN** the URL becomes `/status`, the status view is rendered, and no full page reload occurs

### Requirement: Browser history navigation

The browser's back and forward controls SHALL move between previously visited routes and render the matching view for each.

#### Scenario: Back returns to the previous route

- **WHEN** a user navigates `/` → `/status` and then presses the browser back control
- **THEN** the URL returns to `/` and the home view is rendered
