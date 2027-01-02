# user-auth Specification

## Purpose

Controls access to private planner features so only the one configured Google account can use protected data and API operations.

## Requirements

### Requirement: Google sign-in and sign-out

The app SHALL let a visitor sign in with Google and let a signed-in user sign out. Sign out SHALL also end the owner's other sessions on the server, reaching full refusal after any bounded 5-second sign-out reuse window. Controls SHALL have accessible names and show recoverable errors.

#### Scenario: Successful sign-in

- **WHEN** the allowlisted user completes Google sign-in
- **THEN** the app displays the signed-in state and offers sign-out

#### Scenario: Sign-in cancelled or fails

- **WHEN** Google sign-in is cancelled or fails
- **THEN** the app remains usable and shows an appropriate non-sensitive message

#### Scenario: Sign-out

- **WHEN** the signed-in user chooses sign-out
- **THEN** protected views are no longer accessible

#### Scenario: Sign out ends the owner's other sessions

- **WHEN** the owner signs out on one device
- **THEN** a token minted from a refresh token issued before that sign-out is refused by protected requests after any bounded reuse window expires, from any device
- **AND** the recording Worker isolate refuses it immediately
- **AND** the owner can sign in again and regain access

#### Scenario: Sign-out cannot be recorded on the server

- **WHEN** the owner chooses sign-out and the server cannot record it
- **THEN** the app still ends the local session and shows a non-sensitive message that other sessions may remain signed in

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

Every protected API operation SHALL require a valid Firebase ID token for the configured project and one allowlisted UID. A token whose authentication time is at or before the owner's latest recorded sign-out SHALL be refused, except that a Worker isolate MAY reuse a successfully read sign-out time for at most 5 seconds. Missing, invalid or non-owner credentials MUST be refused without consulting that cache or Firestore. Failed reads MUST NOT be cached. A client-side session alone SHALL NOT grant API access.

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

#### Scenario: Token from before a sign-out

- **WHEN** a request presents a correctly signed, unexpired token for the allowlisted UID whose authentication time is at or before the owner's latest recorded sign-out
- **AND** the Worker isolate has no cached sign-out time younger than 5 seconds
- **THEN** the API returns JSON `401` without protected data

#### Scenario: Bounded sign-out reuse

- **WHEN** a Worker isolate has successfully read the owner's sign-out time less than 5 seconds ago
- **THEN** subsequent protected requests reaching that isolate MAY reuse the cached time without another sign-out storage read
- **AND** a token at or before that time SHALL be refused once the cached entry expires or is replaced

#### Scenario: Sign-out on another device during the reuse window

- **WHEN** the owner signs out on another device after this isolate cached a sign-out time less than 5 seconds ago
- **THEN** a request presenting a token minted before that sign-out MAY proceed in this isolate for at most 5 seconds after it read the cached value
- **AND** after the entry expires, the next request reads storage again and returns `401` without protected data

#### Scenario: Sign-out updates the same-isolate cache

- **WHEN** the owner records a sign-out successfully in a Worker isolate that has a cached sign-out time
- **THEN** the cached time immediately reflects the latest recorded value
- **AND** a token at or before it reaching the same isolate is refused without waiting for the window to expire

#### Scenario: Failed sign-out read is not reused

- **WHEN** a Worker isolate fails to read the sign-out record for a request and a later request reaches the same isolate after storage is available
- **THEN** the later request reads the record again instead of reusing the failed result

#### Scenario: Token from a later sign-in

- **WHEN** the owner has signed in again after a sign-out and a request presents that token
- **THEN** the protected operation proceeds

#### Scenario: Sign-out record cannot be read

- **WHEN** a request presents a valid allowlisted token, no cached sign-out time younger than 5 seconds exists, and the owner's latest sign-out time cannot be read from storage
- **THEN** the API fails closed with a JSON `503` without protected data

### Requirement: Session verification endpoint

The API SHALL expose `GET /api/auth/session` and report the verified user's UID and available email using the same authorization rule as other protected operations. Its responses SHALL carry `Cache-Control: no-store`.

#### Scenario: Allowed session

- **WHEN** the allowlisted user calls `GET /api/auth/session` with a valid bearer token
- **THEN** the API returns `200` JSON containing the verified UID and available email

#### Scenario: Unauthorized session probe

- **WHEN** a caller without an allowed token calls `GET /api/auth/session`
- **THEN** the API returns `401` or `403` JSON according to the authorization failure

#### Scenario: Session response is not cacheable

- **WHEN** any caller receives a response from `GET /api/auth/session`
- **THEN** it carries `Cache-Control: no-store`, whether the status is `200`, `401`, `403` or `503`

### Requirement: Public service endpoints remain public

Existing `GET /api/health` and `GET /api/week-info` SHALL remain callable without authentication.

#### Scenario: Anonymous health and week info

- **WHEN** a visitor calls either public endpoint without a bearer token
- **THEN** the API preserves its existing response behavior

### Requirement: Shared access across protected routes

The SPA SHALL verify the owner before showing private content or requesting habit or tag data. It SHALL reuse the verified session while the same account navigates among `/planner`, `/habits` and `/tags`. Every protected API request SHALL still require server authorization.

#### Scenario: Direct entry or preview

- **WHEN** a visitor opens, hovers over or focuses a link to a protected page without a verified session
- **THEN** no private feature data is requested or displayed before verification
- **AND** opening the page keeps the requested URL while access is resolved

#### Scenario: Navigate within the protected area

- **WHEN** a verified owner moves from Habits to Tags to Planner without a session change
- **THEN** the app keeps the signed-in state without another session verification request or access prompt caused by that navigation

### Requirement: End of protected access

The SPA SHALL immediately hide private content, discard drafts and cached private data, and prevent pending work from restoring it when sign-out starts, the account changes, the visitor leaves the protected area or a current protected request returns `401` or `403`. Returning to protected content SHALL require fresh verification.

#### Scenario: Leave and return

- **WHEN** the owner visits a public or unknown path and returns using Back
- **THEN** the app verifies access again before displaying private content, even for the same UID
- **AND** visiting the public path does not itself sign the owner out of Google

#### Scenario: Access expires

- **WHEN** a current protected read or write returns `401`
- **THEN** the requested page shows a sign-in prompt without any previous private content

#### Scenario: Access denied

- **WHEN** a current protected read or write returns `403`
- **THEN** the requested page shows an access-denied message and offers sign-out without any previous private content

#### Scenario: Obsolete response

- **WHEN** a previous session's verification, read or write succeeds or fails after a session change
- **THEN** it cannot restore private data, change the current session's access or affect its displayed results

### Requirement: Sign-out endpoint

The API SHALL expose `POST /api/auth/sign-out` for the verified owner only. It SHALL record the time of the request as the owner's latest sign-out, respond with an empty `204` that cannot be cached, and respond `503` when the sign-out cannot be recorded.

#### Scenario: Record a sign-out

- **WHEN** the allowlisted user calls `POST /api/auth/sign-out` with a valid bearer token
- **THEN** the API records the time of the request and returns `204` with `Cache-Control: no-store`
- **AND** a request that presents the same token in the recording isolate receives `401` immediately
- **AND** requests reaching other isolates receive `401` once any bounded reuse window has expired

#### Scenario: Sign-out refuses other callers

- **WHEN** a caller without an allowed token calls the operation
- **THEN** the API returns `401` or `403` JSON according to the authorization failure and records nothing

#### Scenario: Sign-out cannot be recorded

- **WHEN** storage is unavailable when the owner calls the operation
- **THEN** the API returns JSON `503` without claiming that sessions were ended

#### Scenario: Repeated sign-out keeps the latest time

- **WHEN** the owner signs out again after signing in again
- **THEN** the recorded time never moves to an earlier second
