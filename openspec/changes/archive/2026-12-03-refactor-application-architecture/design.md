# Design

## Context

The Worker entry mounts health, week info, auth session, and documentation routers. The week info route already uses pure ISO week logic from `packages/domain`, and session middleware currently owns the bearer token check, the Firebase verification call, and the owner policy. The planner and status pages use TanStack Query, with query configuration and session lifecycle still embedded in the pages.

## Goals / Non-Goals

Give HTTP handling, application logic, external adapters, and React presentation clear ownership. Keep dependency flow towards shared contracts and pure domain code. This change covers the existing features and their configuration. Persistence, habit and planner features, and new UI behavior are outside its scope.

## Decisions

### Organize the Worker by feature

- Keep `apps/api/src/index.ts` as the composition root for router mounting, typed bindings, and common 404 and 500 handling. Feature route modules own method, path, contract metadata, and middleware registration. Named handlers translate validated inputs and typed outcomes into HTTP responses.
- Move owner authorization into an auth service that accepts a token and validated Worker bindings and returns a verified identity or a typed failure. Keep bearer header parsing, Hono context, and HTTP status mapping at the middleware boundary. Keep the existing `jose` Firebase verifier as an injectable integration. Preserve missing configuration as 503, malformed or invalid credentials as 401, and a valid token for another UID as 403.
- Put week-info orchestration in the calendar feature and reuse `packages/domain/src/iso-week.ts` for the calculation. A health handler can assemble its fixed liveness response directly. Repository adapters belong at data access boundaries for features with persistence. The current routes have no database reads or writes.
- Import contracts directly from `@repo/schemas` subpaths and retain Zod v4 inference. Keep infrastructure-specific types out of services and avoid proxy modules that only forward calls.

### Share create, update, and delete request schemas

- Define one canonical Zod request schema per resource operation in `packages/schemas`. Derive create and update shapes from common field definitions so constraints live in one place. Keep operation-specific requirements explicit, including create required fields and update fields allowed by the API. Reuse the resource identifier schema for delete, typically as a path parameter. A delete request needs a body schema only when its contract defines a body.
- Import the same schema directly in React for request validation before submission and in Hono for authoritative validation of inbound requests. Infer TypeScript input and parsed types from the shared definition and use it to generate the OpenAPI request contract. Keep authorization and persistence-dependent checks in the Worker.
- Apply this convention as approved write operations are introduced. The current Worker exposes only read operations.

### Generate the contract from mounted routes

Use `@hono/zod-openapi` with Zod v4 in the API workspace. Define each operation once with its typed request, response statuses, and security metadata, reusing the same Zod schemas for validation and documentation. Mount those operations into the Worker app that supplies the OpenAPI 3.1 document. Use a route-level validation hook for the existing week-info 400 response and keep the existing response parsing. Preserve operation IDs, relative server URL, the public operations, and the session bearer scheme. Link the week-info and session errors to the shared error response schema where their payloads match. [Hono Zod OpenAPI integration](https://hono.dev/examples/zod-openapi)

Serialize the generated object to YAML for `GET /openapi.yaml`. Keep Scalar and both documentation URLs behind the same Worker environment gate and same-origin routing. Remove the root YAML and its Wrangler text rule, TypeScript declaration, and Vitest text loader once the generated route passes compatibility checks. CI should validate the YAML returned by the composed app and assert the documented route, schema, and auth inventory. Generated output can be temporary during validation.

### Give web features ownership of their queries

- Extract a planner auth hook that owns Firebase observation, sign-in and sign-out actions, and the derived access state. Keep Firebase integration and session HTTP transport at the feature boundary. The Firebase effect subscribes and unsubscribes. TanStack Query invokes the session request when an auth observation exists.
- Scope each verification to the current Firebase observation with a non-secret identity that remains unique across remounts. Cancel and remove obsolete queries on account changes, sign-out, and observer cleanup. Suppress planner content as soon as sign-out starts and ignore late results from obsolete observations. Keep tokens in request transit and out of cache keys and cached session data.
- Move health fetching, response parsing, and query options into a status feature module. Keep the router, QueryClient provider, and existing page content. A feature-local hook and query definitions fit the current workload without an app-wide session store.

### Use one root dotenv file for local development

- Provide a root `.env.example` containing the existing four `VITE_FIREBASE_*` settings, `FIREBASE_PROJECT_ID`, `ALLOWED_FIREBASE_UID`, `APP_ENV`, and `API_DOCS_ENABLED`. Identify the public Firebase values and the Worker-only values. Keep the two Firebase project IDs aligned.
- Select the root `.env` explicitly for Wrangler development and resolve the path relative to the root Wrangler configuration. Configure the Vite build to read that exact file using a Node-only config reader, with Vite's automatic dotenv discovery disabled and only the four public Firebase keys exposed. Process-provided public build settings take precedence for CI and deployments. Keep the Worker-only fields outside Vite's client definitions and shared app modules.
- Make web build caching account for root dotenv changes and for the public environment variables supplied by CI. Retain the SPA build prerequisite for Wrangler. Keep the root file optional for clean CI and public local routes. Preserve the existing configuration error behavior when sign-in is attempted without Firebase settings.
- Manage deployed Worker bindings and secrets in Cloudflare. Keep production documentation disabled even if local development enables it.

## Risks / Trade-offs

- OpenAPI middleware can change validation errors or lose mounted path prefixes during generation. Compare the generated method and path inventory and run request-level regression checks against the composed app.
- Account changes and sign-out can race with verification. Test late responses, account switches, and remounts with a shared QueryClient.
- Local Worker settings share a file with public SPA settings. Use distinct synthetic values in a local smoke test and inspect built assets for all Worker-only markers.
- The current auth and Scalar capabilities are specified in completed, unarchived changes. Preserve their documented behaviors and use their existing capability paths. The new API documentation delta adds a distinct requirement so it can coexist with the Scalar delta.

## Migration Plan

1. Land the Worker, web, generated contract, and local configuration changes together. Update the auth and API reference setup docs with the new root template and existing deployment instructions.
2. Move local values from `apps/web/.env.local` and any local Worker dotenv or `.dev.vars` into the ignored root `.env`. Keep a private copy until local sign-in and documentation work. Restart Vite and Wrangler.
3. Roll back by redeploying the preceding build. For a local rollback, restore the previous file layout from the private copy.
