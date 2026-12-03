# Design

## Context

The Hono Worker mounts the API under `/api/*`. Wrangler and Vite currently single out that prefix for Worker routing. Root `openapi.yaml` describes session verification and uses a relative server URL. The status and planner pages currently initiate their API reads from component effects.

## Goals / Non-Goals

Use the existing Hono Worker and OpenAPI source to publish the reference. Keep authenticated session verification tied to the current Firebase auth state during the client migration. API generation, navigation redesign, and changes to Firebase authentication are outside this change's scope.

## Decisions

1. **Serve the reference from Hono.** Mount Scalar's Hono middleware at `GET /docs` with `url: "/openapi.yaml"`. Publish the root YAML as `application/yaml` from the Worker by including it as a Wrangler Text module. Add the corresponding TypeScript module declaration and configure Vitest to load the same file as text in Worker tests. Serving the existing document keeps its packaging and validation tied to one source. A generated contract would require converting the route declarations in this change. [Scalar Hono integration](https://scalar.com/products/api-references/integrations/hono) · [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)
2. **Route both documentation paths explicitly.** Add exact Worker-first matches in Wrangler and matching Vite proxy entries. Keep `servers[0].url` relative to the origin. Gate both handlers on the Worker runtime bindings. Require `APP_ENV=development` or `APP_ENV=staging` and the exact text value `API_DOCS_ENABLED=true`. Production uses `APP_ENV=production`, which always returns 404. Missing and unknown values also return 404. Wrangler reads local overrides from the root `.env` or `.dev.vars`. Deployed environments configure Worker bindings through Cloudflare. Keep owner authorization on the session route. Run interactive requests directly against the app origin with delegated proxies disabled and no prefilled credentials.
3. **Provide one TanStack Query client per app instance.** Wrap the existing Router provider at the web entry point. Use queries for health and session reads, keep Zod parsing in the query functions, and pass the query's abort signal to both HTTP requests. Keep retry behavior explicit so health failures and authorization decisions surface promptly. Query-owned state gives both pages a consistent request lifecycle. [QueryClientProvider](https://tanstack.com/query/latest/docs/framework/react/reference/functions/QueryClientProvider) · [Query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)
4. **Scope session verification to the current auth observation.** Firebase observation may use an effect for subscription and cleanup. The observer updates auth state, which enables the session query once Firebase supplies a user. Isolate the query by user identity and a non-secret auth observation identifier that cannot collide with cached entries across remounts. Cancel and remove obsolete session queries when the account changes or sign-out succeeds, and suppress planner content as soon as sign-out starts. Preserve the existing 401, 403, and other failure views. A global session key would allow cached verification to cross auth transitions. [Query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)

5. **Share the shadcn source in `packages/ui`.** Export the primitives and shared theme as concrete `@repo/ui` subpaths. Keep Tailwind's entry in the web app and register the shared source directory there. Set matching CLI style options and UI aliases in both workspaces so future primitives land in the package. [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo)

## Risks / Trade-offs

- Wrangler asset fallback can mask a working Hono route during browser navigation. Verify both paths using the Vite dev origin and a local Worker serving built SPA assets.
- A late session response can arrive after Firebase switches accounts. Check that an obsolete request cannot display or restore the planner and keep bearer tokens out of cache keys and stored query data.
- Scalar's hosted browser bundle adds a network dependency for browser rendering. Pin its version to match the chosen integration and verify the interactive page in a browser.

## Migration Plan

Ship Worker routing, the OpenAPI document, the shared UI package, and the frontend query migration in the same application build. Roll back by redeploying the previous build.
