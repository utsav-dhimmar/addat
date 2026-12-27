# Proposal

## Why

The Web suite created 19 jsdom environments in the reported run, and the API suite started 13 isolated workers. Reducing environment and worker startup overhead can shorten local and CI feedback while preserving the existing checks and their ability to catch regressions.

## What Changes

- Measure the existing Web and API suites, then evaluate lower-overhead Vitest configurations for each package against the same workloads.
- Evaluate moving eligible Web tests to Node and using `vmThreads` for tests that need jsdom. Evaluate API worker reuse where tests can safely share a process, with isolation for files that depend on fresh state.
- Preserve test discovery, assertions and the existing route-generation and OpenAPI checks. Verify results across file orders and record any compatibility or reliability failures.
- Publish measured before-and-after wall time and startup diagnostics. Adopt candidate settings only where repeatable gains and passing checks support them.

## Capabilities

### New Capabilities

- `test-execution` covers reliable, faster Web and API verification and reproducible measurements of developer and CI test runs.

### Modified Capabilities

## Impact

The change applies to Vitest configuration, test environment assignment, narrowly scoped test cleanup if needed, and verification documentation. The existing pnpm and Turbo entry points continue to run the full verification workload.
