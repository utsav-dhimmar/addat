# Spec Delta

## MODIFIED Requirements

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
