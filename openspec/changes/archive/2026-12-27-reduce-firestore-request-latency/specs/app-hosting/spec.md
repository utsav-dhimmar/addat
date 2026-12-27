# Spec Delta

## ADDED Requirements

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
