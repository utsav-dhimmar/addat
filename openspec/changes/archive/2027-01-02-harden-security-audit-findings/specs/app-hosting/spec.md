# Spec Delta

## ADDED Requirements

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
