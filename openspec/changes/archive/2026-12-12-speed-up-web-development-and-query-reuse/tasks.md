# Tasks

## 1. Local development

- [x] 1.1 Add an asset-free local Wrangler config and select it in the API dev script. Compare Worker entry, compatibility date and binding defaults against production and verify root `.env` loading.
- [x] 1.2 Remove the API dev dependency on the frontend build. Check `pnpm exec turbo run dev --dry=json` excludes `@repo/web#build` and the build graph retains it before API bundling.
- [x] 1.3 Document Vite as the browser origin in README and smoke-test `pnpm dev` without web dist. Confirm direct `/status` navigation, hot edits, proxied health, enabled docs and OpenAPI responses, and absence of generated web dist.

## 2. Query freshness

- [x] 2.1 Add a shared QueryClient factory and wire one stable instance into main.tsx. Use isolated test clients and verify with timed Vitest remounts that habit, range and tag reads reuse data at 30 seconds and refetch at 60 seconds.
- [x] 2.2 Set session and health freshness overrides. Verify status remounts request health and access-gate tests require new verification after teardown within a minute.
- [x] 2.3 Document default freshness, exceptions and manual refresh in docs/web-contributor-guide.md and compare with the tested options.

## 3. Mutation invalidation

- [x] 3.1 Exercise existing habit and tag success handlers with fresh data in query-modules.test.tsx. Verify active refetch, inactive history refresh on reopening, immediate confirmed deletion, narrow range refresh and untouched unrelated keys. Correct any gaps in the feature hooks.
- [x] 3.2 Test rejected edits and pending writes across session teardown. Verify no success refresh for rejected edits and no private data restored or replacement session invalidated by late responses.
- [x] 3.3 Update the contributor guide with the habit and tag invalidation rules and check each against the mutation tests.

## 4. Integration verification

- [x] 4.1 Run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm format:check` and confirm all pass.
- [x] 4.2 Run `pnpm build` and confirm the production Worker dry run still bundles the built SPA with asset fallback configured.
