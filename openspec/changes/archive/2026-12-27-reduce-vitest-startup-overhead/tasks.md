# Tasks

## 1. Capture the baseline

- [x] 1.1 Record the baseline revision, runtime versions, test-file inventory and runtime test identities for the Web and API suites. Run `check:routes` and `validate:openapi` and record their separate inventories and outcomes.
- [x] 1.2 Record repeated baseline timings for direct Web and API Vitest runs and the forced Turbo test task. Save elapsed times, environment and worker metrics, worker limits, cache conditions and failures using the benchmark protocol.

## 2. Evaluate Web environments and pools

- [x] 2.1 Compare isolated jsdom forks against `vmThreads` in `apps/web/vitest.config.ts` with a fixed worker count. Verify that the full Web suite, including async navigation, lazy loading, fake timers and mocked HTTP, has identical passing results. Record timings and any realm or memory issues.
- [x] 2.2 Evaluate Node for `source-conventions.test.ts`, `habit-display.test.ts` and `year-progress.test.ts`, and check transport and client tests before considering them. Verify the Node group bypasses DOM-only setup and all Web files are discovered exactly once. Record whether environment splitting improves the package's elapsed time.

## 3. Evaluate API worker reuse

- [x] 3.1 Compare isolated forks, isolated threads, and a reuse configuration for an audited allowlist of API repository and tag lookup tests. Verify disjoint project discovery, keep the credential-cache tests isolated, and record measured startup and wall time for each candidate.
- [x] 3.2 Verify any shared-worker API candidate with at least two recorded shuffled file orders and one worker. Confirm global stubs, timers and fixture state do not leak between files. Keep any incompatible test isolated and record the result of `pnpm --filter @repo/api validate:openapi`.

## 4. Verify and report the selected defaults

- [x] 4.1 Run the finalists using matched before-and-after timings for the Web, API and root commands. Verify the adoption criteria across the reference Windows run and the Ubuntu Node 22 CI environment, and document candidates that did not qualify.
- [x] 4.2 Apply the verified settings to the normal test configuration. Run `pnpm test` with normal discovery, shuffled Web and API verification, the dedicated route and OpenAPI commands, type checking, lint and formatting checks. Confirm the baseline test identities and outcomes still match.
- [x] 4.3 Publish the comparison table and chart, with commands, timings, sample counts, variance and diagnostic counts. Verify the published values against the samples and record the config fallback in the report.
