# Proposal

## Why

Route code combines HTTP handling with owner authorization and calendar orchestration, while the planner page manages both session lifecycle and presentation. The handwritten OpenAPI file duplicates live contracts, and setting up local Firebase and Scalar spans separate frontend and Worker files.

## What Changes

- Organize existing API features around route definitions, HTTP handlers, and services that own application decisions. Keep ISO week math in the domain package and use repository adapters when a feature has persistence.
- Move planner session orchestration and status fetching into feature-owned modules. Keep the pages focused on rendering and TanStack Query responsible for network reads.
- Standardize create, update, and delete request contracts on one shared Zod schema per operation in `packages/schemas`. The frontend, backend, and OpenAPI generator reuse the same schema, and common field and identifier rules are defined once per resource.
- Generate the OpenAPI contract from the mounted Hono operations and shared Zod schemas. Serve it as YAML at the existing Scalar URL and remove the independently maintained YAML source and its loader configuration.
- **BREAKING for local setup**. Consolidate local settings in the ignored repository-root `.env` and move the tracked template to root `.env.example`. Existing developers will migrate values from workspace dotenv files or Wrangler `.dev.vars`.
- Preserve API paths, payloads, status codes, navigation, single-owner authorization, and the documentation access rules.

## Capabilities

### New Capabilities

### Modified Capabilities

- `app-hosting` gains a single local configuration entry point for the SPA and Worker.
- `api-documentation` gains a generated contract that tracks the mounted API. The existing capability is defined in the completed `add-scalar-docs-and-query-guidance` change.

## Impact

The change affects `apps/api`, `apps/web`, shared Zod contracts, local development scripts and setup docs, and OpenAPI verification in CI. Cloudflare continues to host the SPA and API together and manage deployed Worker bindings. Database, authentication provider, and user-facing feature scope stay the same.
