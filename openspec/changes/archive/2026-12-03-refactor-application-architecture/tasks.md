# Tasks

## 1. Worker boundaries

- [x] 1.1 Make the Worker entry the composition root and extract the health handler and calendar handler and service. Run the API and domain tests to verify liveness, ISO week results, the exact invalid-date response, and JSON 404 behavior.
- [x] 1.2 Extract the owner authorization service and typed Worker configuration, with the existing `jose` verifier injected into the service. Keep bearer parsing and status mapping in middleware. Run the signed-token and session endpoint tests for allowed, unauthorized, forbidden, and unconfigured requests.

## 2. Generated OpenAPI and Scalar

- [x] 2.1 Register health, week info, and auth session as Hono OpenAPI operations using their shared Zod schemas and existing handlers. Run API tests to verify the paths, response shapes, validation error, and authentication behavior.
- [x] 2.2 Replace the YAML import with generated OpenAPI 3.1 YAML at the current document URL. Remove the checked-in YAML, Wrangler text rule, declaration file, and Vitest loader. Update the API reference docs and test the Scalar URL, YAML content type, same-origin server URL, and 404 responses under disabled, invalid, and production settings.
- [x] 2.3 Add a CI validation command for the contract served by the composed Worker. Run it against the generated YAML and assert that the documented methods, paths, operation IDs, inputs, responses, and bearer scheme match the existing API.
- [x] 2.4 Audit the route inventory for create, update, and delete operations. For each operation present, verify that React request validation, Hono validation, inferred TypeScript types, and generated OpenAPI use the same canonical `@repo/schemas` contract and reuse common field and identifier rules. Record the inventory result in the implementation summary.

## 3. Web feature boundaries

- [x] 3.1 Extract Firebase session state and actions to a planner auth hook, keep the session request in TanStack Query, and reduce the planner page to rendering and action bindings. Run the planner, auth client, and router tests, and cover a stale response arriving after an account switch, sign-out, or remount.
- [x] 3.2 Move health request, schema parsing, and TanStack Query options into the status feature. Run the status tests for loading, success, offline, HTTP error, and invalid response behavior.

## 4. Root environment configuration

- [x] 4.1 Move the template to root `.env.example`, configure Wrangler and Vite to consume the root `.env`, and declare the required web build cache inputs. Verify a clean build without dotenv files and use synthetic values to confirm changes to the public root settings reach the SPA while Worker-only values stay out of its output. Verify the root `.env` remains ignored.
- [x] 4.2 Update the authentication and API reference setup docs with the one-file workflow, migration steps, public build inputs, and deployed Cloudflare bindings. Follow the documented local commands and verify the root settings reach both processes without a workspace dotenv or `.dev.vars`. Check that local documentation enablement does not change deployed defaults.

## 5. Integration verification

- [x] 5.1 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, OpenAPI validation, and `pnpm build`. Smoke-test the Vite origin and the Worker serving built assets for API requests, planner deep links, and documentation gating. Verify owner sign-in and a denied account with configured Firebase credentials when available, and record any credential-dependent checks still pending.
