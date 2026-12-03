# Proposal

## Why

The OpenAPI contract lives in the repository, but the deployed app has no browser-accessible API reference. Frontend reads currently use component effects, so each page manages request lifecycle and error state on its own.

## What Changes

- Serve the Scalar API reference at `/docs` in explicitly enabled non-production environments, using the repository's OpenAPI document.
- Move the existing shadcn primitives and shared theme into a reusable `@repo/ui` workspace package.
- Include the existing health, week info, and authenticated session operations in the published reference.
- Require TanStack Query for frontend data fetching in root `AGENTS.md` and prohibit initiating data fetches in `useEffect`, including through helpers invoked by an effect.
- Migrate the existing health and session reads to TanStack Query while preserving the status and planner views' behavior.

## Capabilities

### New Capabilities

- `api-documentation` provides a browser-accessible Scalar reference for the deployed API.

### Modified Capabilities

- `app-hosting` routes the documentation and its OpenAPI document alongside the existing API and SPA.

## Impact

- Hono Worker routing and packaging, Wrangler asset routing, Vite development proxy, and root `openapi.yaml`.
- Web application bootstrap, status page, planner page, Firebase session client, and their Vitest coverage.
- Shared UI package exports, web imports, shadcn CLI aliases, and Tailwind source discovery.
- Scoped dependencies on Scalar's Hono integration and TanStack Query for React, plus the root engineering instructions.
