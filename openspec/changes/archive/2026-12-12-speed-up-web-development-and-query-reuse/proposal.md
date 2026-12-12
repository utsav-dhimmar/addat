# Proposal

## Why

Starting the local Worker forces a production web build before developers can test API-backed changes in Vite. Returning to a recently viewed screen can also repeat reads because the web client has no shared freshness policy.

## What Changes

- Start Vite and the local Worker through `pnpm dev` without building the SPA or requiring existing assets. Keep production asset bundling intact.
- Give the SPA a dedicated TanStack Query client with a proposed 60-second freshness window for habits, history and tags. Preserve fresh session checks and live health reads.
- Keep successful writes visible immediately through targeted invalidation, even inside the freshness window. Preserve unrelated data and session isolation.

## Capabilities

### New Capabilities

- `web-query-cache` defines when the SPA reuses reads and which data it refreshes after writes.

### Modified Capabilities

- `app-hosting` requires source-based local startup from a clean checkout.

## Impact

Affects API development configuration, Turbo dependencies, web bootstrap and query options, tests and contributor documentation. The plan builds on the current web architecture refactor. API contracts, storage, deployment topology and dependencies stay unchanged.
