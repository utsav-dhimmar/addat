# app-navigation Specification

## Purpose

Defines the client-side navigation behavior of the SPA: the scaffold's route inventory, reload-free navigation between routes, a dedicated not-found view, and history-correct back navigation — the foundation every future feature route will extend.

## Requirements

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

### Requirement: Responsive application navigation

The SPA SHALL offer Home, Habits, Planner, Tags, About and Status on every view, including unknown paths. It SHALL prioritize Habits, Planner and Tags over About and Status. Navigation SHALL identify the current destination visually and to assistive technology.

#### Scenario: Desktop navigation

- **WHEN** a visitor opens the app at a desktop width
- **THEN** a persistent sidebar provides links to `/`, `/habits`, `/planner`, `/tags`, `/about` and `/status`
- **AND** only the matching destination is marked current, with none marked on unknown paths

#### Scenario: Mobile navigation by keyboard

- **WHEN** a visitor activates the menu button in the compact header using the keyboard
- **THEN** the expanded state is announced and all six destinations are reachable by keyboard
- **AND** Escape closes the menu, returns focus to the button and keeps the current URL

#### Scenario: Mobile route change

- **WHEN** a visitor follows a menu link to another view
- **THEN** the menu closes and focus reaches the destination's main content without a document reload
- **AND** browser back and forward restore the matching view and current link

### Requirement: Responsive page content

Each view SHALL provide a main landmark, a clear page heading and visible keyboard focus. Content and controls SHALL remain usable without page-wide horizontal scrolling on phone and desktop layouts.

#### Scenario: Narrow screens with long content

- **WHEN** the owner uses Habits or Tags at 320 CSS pixels wide with long names and field errors
- **THEN** labels, inputs, feedback and actions remain readable and reachable without overlap or clipping

#### Scenario: Shared layout during recovery

- **WHEN** a visitor sees a loading, sign-in, denied, service error or unknown-path view
- **THEN** the layout retains accessible navigation and the main content identifies the state and any available recovery action
