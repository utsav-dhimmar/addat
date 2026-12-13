# Spec Delta

## ADDED Requirements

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
