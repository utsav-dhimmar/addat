# Spec Delta

## ADDED Requirements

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
