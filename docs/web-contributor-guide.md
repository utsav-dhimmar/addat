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
- A failed call throws `RequestError` with its status, the API's safe `error`
  text and, when the API names one, the request `field` at fault. Features branch
  on the status and the field, never on the wording of a message.
- The SPA creates one [query client](../apps/web/src/shared/query-client.ts).
  Habit lists, history ranges, tag catalogs and Planner Week and Year reads stay
  fresh for 60 seconds after a successful read, including the current-period
  discovery reads. Reopening a stale view triggers a request. Expiry alone does
  not poll the server. Explicit history refresh, Today and This year bypass
  freshness, and an owner-date crossing refetches the current period even inside
  the window. Session verification and public health use zero stale time so the
  window never suppresses those checks.
- The protected layout owns one session observation. Sibling navigation among
  planner, Habits and Tags reuses that verified session without another
  `/api/auth/session` request. Entering a protected route and returning from a
  public path verify again before rendering private content; account changes,
  sign-out and a current `401` or `403` remove the session prefix and abort work.
- Private query keys always start with the verified session's unique key. A feature
  invalidates only its own prefix: habits under `[...session.key, "habits"]`
  and tags under `[...session.key, "tags"]`. Removing the prefix is the gate's
  job when the observation ends. Public health stays independent of both.
- Successful habit and entry writes invalidate today's list and all cached
  history ranges for that session, the lifetime read below included. Tag writes
  invalidate the catalog, with confirmed deletions removed before refresh. The
  refresh replaces any catalog read still in flight, so a response that started
  before the write cannot put a deleted tag back. Confirmed tag deletions also
  invalidate cached Planner Week and Year reads because those confirmed reads
  drop missing tag IDs; renames and recolors only refresh the catalog. Tag
  writes never invalidate habit reads. Active reads refresh immediately, and
  inactive reads refresh on reopening. Rejected edits keep confirmed data.
  Writes that finish after teardown cannot update the replacement session.

## Lifetime reads and the owner-date rollover

Streaks and the heatmap sit in a collapsed section inside History. Both come
from one confirmed snapshot, and neither owns a request of its own beyond what
the habits query module already schedules.

- **Read on expansion.** The lifetime history and heatmap code load only when the owner expands the
  section. [`useHabitProgressHistory`](../apps/web/src/features/habits/habit-queries.ts)
  then reads the selected habit's whole history through the existing entries
  endpoint, with a range from the habit's start date through its archive date
  or the API's today. A year-only read would cut runs that cross January 1, and
  a stored counter would need repairing after a correction, so the streaks are
  derived from confirmed history. The read can finish while the heatmap code is
  still downloading and shares the 60-second freshness
  window and the invalidation above.
- **One snapshot, two views.** Streaks and the calendar derive from the same
  confirmed entries, so they cannot disagree. The displayed year is local state:
  changing years reads nothing and leaves the correction editor alone, because
  progress never depends on the range the editor has loaded. History keys its
  detail by habit, so switching the selection starts the section collapsed and
  aborts the previous read.
- **The end date is part of the key.** A new owner date makes a new range, and
  so a new read. `keepPreviousData` keeps the last confirmed snapshot in view
  until that read answers, so neither view blinks away at midnight. A pending or
  failed read shows loading or a retry action and is never shown as an empty
  history.
- **Rollover scheduling.** While the section is open,
  [`useHabitRollover`](../apps/web/src/features/habits/habit-queries.ts)
  observes the same today key as the board and schedules a refetch just after
  the next owner midnight, computed from the API's time zone so daylight saving
  changes keep their real day length. On opening or returning to the window it
  refetches once more whenever the device clock is past the API's date, even
  inside the freshness window. The browser clock only times these reads; today
  is still accepted from the API alone. When the API keeps answering with an
  earlier date the read repeats once a minute for five minutes, then reports
  `stalled` so the view can offer a retry. Collapsing the section removes the
  observer and with it every schedule; the board on its own never polls.
- **Drafts keep their date.** The Today form is keyed by date, so a draft typed
  before midnight is dropped when the new date arrives rather than saved as the
  next day's value. The History editor already keys its form by entry date.
- **Private like every habit read.** The lifetime read sits under the same
  session prefix. Sign-out, a rejected read or account replacement removes the
  prefix and aborts the request, so a late response cannot restore progress for
  the previous session or show one habit's result under another.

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

## Weekly planner queries

The entry and Today lookup is under `[...session.key, "planner", "current", visit]`. It seeds the dated key `[...session.key, "planner", monday]` and leaves that Monday pinned. Discovery and dated reads share the 60-second freshness window, so returning to Planner within it does not repeat the current lookup or the fresh dated read. `visit` increments only for an explicit Today action, which bypasses freshness without invalidating other cached weeks. Query timers and focus checks use the returned time zone to refresh Today across owner midnight; a remount also refreshes the current lookup when the device date has crossed the returned owner date. No effect initiates requests.

A move refreshes the origin and destination. A schedule change invalidates every planner week because each read includes template management data. Conflict refreshes leave the original draft and its revision available for review. Session teardown cancels requests and removes the protected prefix.

## Yearly milestone queries

Week and Year keep independent selections while Planner is mounted. Only the active panel observes its queries. Selecting Year starts its read while the Year view and milestone editor load. The view switch remains available during that download. Year entry and This year use `[...session.key, "milestones", "current", visit]`. The API's owner calendar year seeds `[...session.key, "milestones", year]`. Discovery and pinned year reads stay fresh for 60 seconds; returning within the window reuses them, while an explicit This year or an owner-date crossing bypasses freshness. Query timers, focus and remount checks refresh the pinned year across owner midnight. Only the returned date determines overdue labels.

Keep milestone keys separate from weekly schedule invalidation. Confirmed writes update the cached list before refreshing the active year. A move also invalidates the destination. A failed refresh leaves the confirmed result visible. A missing record or revision conflict triggers a refresh for comparison while retaining the draft. The shared transport and verified session handle cancellation and teardown.

## Tag assignments

Habits and both Planner views store only tag IDs. Every name and color the
owner reads comes from the catalog read the tags feature already owns.

- **One shared lookup.** [`TagLabels`](../apps/web/src/features/tags/tag-assignment.tsx)
  and [`TagPicker`](../apps/web/src/features/tags/tag-picker.tsx) observe `tagListQueryOptions(session)`,
  the same session-scoped key the Tags page uses, so a session makes one catalog
  read and a rename, recolor or deletion shows everywhere on the next catalog
  refresh without refetching a habit, week or year. Labels list tags in catalog
  order, with a decorative swatch beside readable text, and skip any ID the
  catalog no longer has. Week can show labels before it needs picker code.
  Opening an editor starts any needed catalog read while the search controls load.
- **Drafts stay with the host.** The picker is controlled: it receives the host's
  draft and reports each change. Cancel is the host discarding its draft.
- **Session lifetime.** Catalog reads and selections sit under the verified
  session like every private read. Sign-out, account replacement, leaving the
  protected routes or a current `401` or `403` removes the prefix, aborts the
  read and unmounts the draft, so a late response cannot restore a label or a
  selection for a later session.
- **Deletion.** A confirmed delete removes the row from the catalog cache before
  the refresh, and a read that began earlier is replaced rather than allowed to
  restore it. It also invalidates cached Planner Week and Year reads so their
  server-filtered tag lists refresh on reopen. Items keep the now-inert ID in
  storage and in confirmed item data until the owner replaces that set. In a
  draft the picker shows such an ID as unavailable for review, and it spends no
  slot. A tag created later with the same name has a new ID and attaches to
  nothing by itself.
- **Unavailable selection.** A save that names a tag missing from the catalog
  fails with `400` and `field: "tagIds"`. `isTagAssignmentError` recognizes it.
  The editor refreshes the catalog with `useRefreshTags`, explains the loss,
  keeps the remaining selections and every other field, and waits for the owner
  to review. It never resubmits on its own. `usePlannerSave` and `useMilestoneSave`
  make that refresh for their own editors.
- **Planner writes omit unchanged selections.** A planner draft records `tagIds`
  only after the owner changes the picker, so a quick toggle, a move, a rename or
  an edit that leaves the tags alone sends no `tagIds` and the API keeps what was
  saved. A template date's own tags use the `setTags` and `resetTags` occurrence
  actions and never carry a title. A milestone save returns only a revision, so
  `useMilestoneSave` fills the fields a request left out from the confirmed item
  in the year it was edited before it updates either year's cache.

A missing ID and a failed catalog read are different states, and the views keep
them different. `CouldNotLoadTags` below stands for the retry text both
components render.

```tsx
const list = useTagList(session);

if (!list.loaded) {
  // No catalog has been confirmed, so nothing is known about any ID.
  // Pending waits; failed offers retry. Neither may read as "no tags".
  return list.pending ? null : <CouldNotLoadTags retry={list.retry} />;
}

// The catalog answered. An ID it does not have was deleted, so that label is gone.
// In a picker draft the same ID stays visible as unavailable until it is removed.
const assigned = list.tags.filter((tag) => tagIds.includes(tag.id));
```

Rendering `assigned` before the catalog is confirmed would show a tagged item
as untagged. Rendering "could not load" after it is confirmed would hide a
deletion the owner already made.
