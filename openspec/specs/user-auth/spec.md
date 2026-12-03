# user-auth Specification

## Purpose

Controls access to private planner features so only the one configured Google account can use protected data and API operations.

## Requirements

### Requirement: Google sign-in and sign-out

The app SHALL let a visitor sign in with Google and let a signed-in user sign out. Controls SHALL have accessible names and show recoverable errors.

#### Scenario: Successful sign-in

- **WHEN** the allowlisted user completes Google sign-in
- **THEN** the app displays the signed-in state and offers sign-out

#### Scenario: Sign-in cancelled or fails

- **WHEN** Google sign-in is cancelled or fails
- **THEN** the app remains usable and shows an appropriate non-sensitive message

#### Scenario: Sign-out

- **WHEN** the signed-in user chooses sign-out
- **THEN** protected views are no longer accessible

### Requirement: Session restoration and protected planner navigation

The app SHALL resolve authentication state before rendering protected planner content. Public Home, About, and Status views SHALL remain available to visitors.

#### Scenario: Refresh with a valid session

- **WHEN** the allowlisted user refreshes a protected planner route with a valid session
- **THEN** the app restores access without another sign-in

#### Scenario: Visitor opens a protected planner route

- **WHEN** a visitor opens a protected planner route
- **THEN** the app shows a sign-in prompt and does not render protected content

#### Scenario: Disallowed Google account signs in

- **WHEN** a Google account outside the allowlist completes Google sign-in
- **THEN** the app denies protected access and shows an access-denied state

### Requirement: Verified single-user API authorization

Every protected API operation SHALL require a valid Firebase ID token for the configured project and one allowlisted UID. A client-side session alone SHALL NOT grant API access.

#### Scenario: Allowed token

- **WHEN** a request presents a current, correctly signed ID token whose UID is allowlisted
- **THEN** the protected operation proceeds

#### Scenario: Missing or invalid token

- **WHEN** a request omits the bearer token or presents a malformed, expired, or unverifiable token
- **THEN** the API returns JSON `401` without protected data

#### Scenario: Valid token for another user

- **WHEN** a request presents a valid token whose UID is not allowlisted
- **THEN** the API returns JSON `403` without protected data

#### Scenario: Missing server authorization configuration

- **WHEN** a protected request is handled without a configured project ID or allowlisted UID
- **THEN** the API fails closed with a JSON server error without protected data

### Requirement: Session verification endpoint

The API SHALL expose `GET /api/auth/session` and report the verified user's UID and available email using the same authorization rule as other protected operations.

#### Scenario: Allowed session

- **WHEN** the allowlisted user calls `GET /api/auth/session` with a valid bearer token
- **THEN** the API returns `200` JSON containing the verified UID and available email

#### Scenario: Unauthorized session probe

- **WHEN** a caller without an allowed token calls `GET /api/auth/session`
- **THEN** the API returns `401` or `403` JSON according to the authorization failure

### Requirement: Public service endpoints remain public

Existing `GET /api/health` and `GET /api/week-info` SHALL remain callable without authentication.

#### Scenario: Anonymous health and week info

- **WHEN** a visitor calls either public endpoint without a bearer token
- **THEN** the API preserves its existing response behavior
