# Tasks

## 1. Scalar reference and hosting

- [x] 1.1 Extend root `openapi.yaml` with the current health and week-info contracts. Run OpenAPI validation, compare the documented inputs and responses with the route tests and Zod schemas, and confirm Firebase bearer auth applies to session verification.
- [x] 1.2 Add `@scalar/hono-api-reference` to `@repo/api` with pnpm. Serve Scalar at `/docs` and the canonical YAML at `/openapi.yaml`. Gate both routes by explicit non-production environment and enable flag. Configure text loading for Wrangler and Vitest. Add API assertions for status, content type, Scalar's document URL, the served contract, and 404s for disabled, missing, invalid, and production configurations.
- [x] 1.3 Route both documentation paths through the Worker in Wrangler and Vite. Document the local and Cloudflare bindings. Open `/docs` on the enabled Vite dev origin and verify the rendered reference fetches the YAML on the same origin and can call the health endpoint.

## 2. Frontend data fetching

- [x] 2.1 Update root `AGENTS.md` to require TanStack Query for frontend data fetching and prohibit requests initiated from `useEffect`, including through helpers. Verify the wording permits Firebase auth subscription and cleanup.
- [x] 2.2 Add `@tanstack/react-query` to `@repo/web` with pnpm, provide a stable app QueryClient, and move the health read into a cancellable query. Update the test setup and verify status loading, success, and request or payload failures.
- [x] 2.3 Move the planner's session read into an auth-scoped query. Pass through the abort signal and clear obsolete session data at auth transitions. Update the planner and auth-client tests to verify sign-in, 401, 403, service failure, and sign-out, including a late response after the user signs out or switches accounts.
- [x] 2.4 Review frontend effect callbacks and their helpers to verify that the health and session reads run through TanStack Query.

## 3. Shared shadcn package

- [x] 3.1 Move existing primitives, UI helper, and shared theme into `packages/ui`. Update component exports, workspace dependencies, shadcn configs, and Tailwind source scanning. Verify via workspace type checks, planner tests, and the built styles.

## 4. Integration checks

- [x] 4.1 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm build`. Verify the results and resolve change-related failures.
- [x] 4.2 Run the Worker locally with the built SPA assets. Verify direct browser navigation to `/docs`, YAML retrieval, SPA deep-link fallback, JSON for unknown API paths, and session authorization. Confirm Scalar sends test requests directly to the app origin. Verify both documentation URLs return 404 under production and disabled settings.
