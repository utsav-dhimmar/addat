# Test Execution Spec Delta

## Purpose

Keeps local and continuous integration verification fast enough for routine use while preserving the reliability and coverage of the Web and API test suites.

## ADDED Requirements

### Requirement: Complete and independent Web and API verification

The standard local and CI commands SHALL run every existing Web and API test exactly once per invocation. Separate route-generation and OpenAPI verification commands SHALL continue to discover and run their designated checks. Tests MUST behave independently of which files ran earlier on the same worker.

#### Scenario: Verify the default and dedicated commands

- **WHEN** a developer or CI runs the normal test command and then the dedicated route and OpenAPI checks
- **THEN** test identities and outcomes match the baseline for each command
- **AND** the run adds no skips, retries, duplicate execution, or timeout changes to reach a pass

#### Scenario: Reorder suites under the selected configuration

- **WHEN** test files run under different reproducible orders, including a single-worker run that exercises worker reuse where enabled
- **THEN** every test passes without relying on state left by a different file
- **AND** the runner surfaces failures and unhandled errors normally

### Requirement: Measured reduction in test execution overhead

Changes to the default test configuration SHALL show reproducible end-to-end wall-time savings for the optimized workload. The project MUST record comparable before-and-after results and retain a baseline configuration for any package where the candidate fails reliability or performance checks.

#### Scenario: Compare equivalent baseline and candidate runs

- **WHEN** the developer measures the existing and candidate configurations under matched conditions
- **THEN** a report shows elapsed wall time in seconds, sample counts, median, range, and test outcomes for the Web suite, API suite, and root test command
- **AND** it shows available environment creation and worker startup diagnostics, with the measurement platform, versions, cache mode, and worker counts

#### Scenario: Evaluate a candidate for adoption

- **WHEN** a candidate lowers startup overhead, passes the same workload, and repeatedly improves elapsed time without a reproducible overall workload slowdown
- **THEN** the optimized settings can become the default with their measured effect documented
- **AND** the report records any rejected candidate or regression
