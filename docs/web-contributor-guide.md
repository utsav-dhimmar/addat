# Web contributor guide

The SPA has one owner for each piece of state: the router owns navigation, the
protected layout owns the verified session, the shared transport owns browser
`fetch`, and a feature's query module owns its cache keys, options, retry
actions and invalidation. Read the [design](../openspec/changes/archive/2026-12-12-refactor-web-architecture-and-navigation/design.md)
for the full reasoning.

## Transport, cancellation and cache ownership

- [`src/shared/http/request.ts`](../apps/web/src/shared/http/request.ts) is the
  only place that calls `fetch`. It accepts same-origin `/api/` paths only,
  obtains a fresh token only for authenticated calls, decodes JSON as `unknown`,
  and runs a caller-supplied Zod parser before a success reaches a feature. A
  `204` uses the explicit `empty` option. Credentials are never logged or placed
  in a query key.
- Cancellation combines the observation's lifetime signal with the query signal
  from TanStack Query. Both are checked before token retrieval, after token
  retrieval, after the response, and after the body is decoded, so a late result
  from an ended session cannot be committed. A `401` or `403` also invokes the
  scoped `onAccessFailure` callback before throwing `RequestAccessError`.
- The SPA creates one [query client](../apps/web/src/shared/query-client.ts).
  Habit lists, history ranges and tag catalogs stay fresh for 60 seconds after
  a successful read. Reopening a stale view triggers a request. Expiry alone
  does not poll the server. Explicit history refresh bypasses freshness for
  the selected habit and range. Session verification and public health use
  zero stale time so the window never suppresses those checks.
- Private query keys always start with the verified session's unique key. A feature
  invalidates only its own prefix: habits under `[...session.key, "habits"]`
  and tags under `[...session.key, "tags"]`. Removing the prefix is the gate's
  job when the observation ends. Public health stays independent of both.
- Successful habit and entry writes invalidate today's list and all cached
  history ranges for that session. Tag writes invalidate the catalog, with
  confirmed deletions removed before refresh. Active reads refresh immediately,
  and inactive reads refresh on reopening. Rejected edits keep confirmed data.
  Writes that finish after teardown cannot update the replacement session.

## Contributor example: a real habit read and write

The path from a view to a validated response has four steps. Follow it when
adding a protected feature rather than introducing a second client.

1. **View consumes a hook.** `HabitBoard` in
   [`habit-board.tsx`](../apps/web/src/features/habits/habit-board.tsx) calls
   `useHabits(session)` and uses the hook's `retry` action from a button. It
   never calls the API from an effect or an event handler.

   ```tsx
   const list = useHabits(session);
   // list.data is parsed by habitListSchema; list.retry() refetches on demand.
   ```

2. **Query module owns the options and invalidation.** `habitsQueryOptions` in
   [`habit-queries.ts`](../apps/web/src/features/habits/habit-queries.ts) supplies the
   scoped key and the fetch function. `useHabitMutation` invalidates only
   `habitKeys(session)` after a successful write.

   ```ts
   const list = useQuery(habitsQueryOptions(session));
   ```

3. **Client validates input and output.** `listHabits` in
   [`habit-client.ts`](../apps/web/src/features/habits/habit-client.ts) calls the shared
   transport with `parse: (body) => habitListSchema.parse(body)`. `mutateHabit`
   applies `createHabitSchema`, `changeHabitSchema` or `saveHabitEntrySchema` at
   submission and parses the returned summary or entry.

   ```ts
   const list = await requestWithAccess(session, "/api/habits", {
     signal,
     parse: (body) => habitListSchema.parse(body),
   });
   ```

4. **The server still authorizes.** The Worker's owner guard verifies every
   request. The client never grants access; it only stops showing private data
   and cancels pending work when the observation ends.

The same shape applies to tags: `useTagCatalog` → `tagListQueryOptions` →
`listTags`/`changeTag`. Public status uses `requestPublic` and stays outside the
private cache prefix.

## Module placement and small local props

Put code where its owner can change it without touching unrelated features:

- `src/features/<feature>/` holds that screen's page, components, hooks, query
  module, client, types and helpers. Import siblings with `@/` too; never add an
  `index.ts` that only re-exports modules.
- `src/features/auth/auth.types.ts` defines the one verified session and access
  states. Do not derive a feature session from a hook's return type.
- `src/layout/` owns the shell and navigation; `src/shared/http/` owns the only
  browser transport. Neither imports a feature.
- `src/routes/` owns route files and small static views. A page with state or a
  client stays in its feature and is imported by the route. Habits and Tags use
  `.lazy.tsx` companions so Vite emits separate chunks.
- `src/routeTree.gen.ts` is the one generated exception: it is ignored by Git,
  oxlint, oxfmt and the import conventions check, and is regenerated by Vite on
  local startup or by `pnpm --filter @repo/web generate:routes` in standalone
  checks. Never hand-edit it; its machine-generated casts are intentional.

Keep props small and local: a component that is used in one place can declare
its props inline. Extract a shared type only when two owners need the same rule,
and extract a helper only when two consumers need the same behavior (for
example `habit-display.ts` is shared by Today and History). This keeps a screen
reviewable in one directory.

## JSDoc examples

Write JSDoc for exported functions, hooks, components and reusable contracts.
Explain purpose, side effects, invariants and failure behavior; do not repeat the
TypeScript signature or narrate an obvious callback.

```ts
/**
 * Refreshes one loaded range without invalidating another habit or range.
 * Does nothing once its observation's lifetime signal has been aborted.
 */
export function useRefreshHabitHistory(session: VerifiedSession) {
  // ...
}
```

For non-obvious private logic, name the invariant in a short comment:

```ts
// The token survives reserved characters because it is form-encoded, never
// concatenated raw into the request path.
```
