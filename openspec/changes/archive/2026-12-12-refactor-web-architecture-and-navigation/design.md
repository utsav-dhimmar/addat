# Design

## Context

See [the proposal](proposal.md) for scope. The roadmap predates the archived daily tracking change. Habits and Tags are working features with integration tests. Planner remains a placeholder.

- `apps/web/src/router.tsx` combines navigation markup, route definitions, lazy imports and a testable router factory. Public pages use fixed slate and emerald styles while protected pages use shared UI tokens and differing headings.
- Vite and TypeScript already resolve `@/`. Imports and test mocks mix aliases and relative source paths.
- Health, session, habits and tags already use Query. The Firebase effect subscribes to identity changes and TagEditor resets a form. Neither starts an API fetch. The four HTTP entry points duplicate transport work to varying degrees. Habit history directly invalidates a query from a form.
- Each protected page calls `usePlannerAuth`. Both feature session types extract the same authorized state from its return type. The hook correctly sets a unique observation key and clears it on unmount. Page-level ownership makes every sibling navigation end the session.

## Goals / Non-Goals

**Goals**

Give each piece of state one owner. A new feature should be able to use the shell, session and transport without copying access checks or changing a central route list. Verify changes against the existing memory router, QueryClient and in-memory Worker tests.

**Non-Goals**

Keep the current URLs, data model, Google sign-in, server checks and client-side SPA deployment. Leave streaks, heatmaps, planner functionality, new form libraries, URL-driven history filters and unrelated Worker modules outside this change.

## Decisions

### Glossary

| Term             | Meaning                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| Protected area   | The three sibling destinations Planner, Habits and Tags under a layout that adds no URL segment.    |
| Observation      | One Firebase identity notification with a unique lifetime, even for a returning UID.                |
| Verified session | An observation accepted by `/api/auth/session`, its private cache prefix and cancellation signal.   |
| Draft            | Unsaved input owned by a mounted editor. It survives retryable failures within that editor.         |
| Contract         | A public request or response validated at runtime. Firestore documents are private storage formats. |

### ADR 1. Group code by feature and generate routes

Use this target structure under `apps/web/src`. Folders represent ownership. Create files only for responsibilities that exist.

```text
main.tsx
router.tsx
routeTree.gen.ts
routes/
  __root.tsx
  index.tsx
  about.tsx
  status.tsx
  _protected.tsx
  _protected/
    planner.tsx
    habits.tsx
    tags.tsx
layout/
  app-shell.tsx
  navigation.tsx
  page-header.tsx
features/
  auth/
  habits/
  planner/
  status/
  tags/
shared/
  http/
    request.ts
    request.types.ts
```

The root renders the shell, outlet and unknown-path recovery. Small static views can live in route files. Keep feature pages, components, hooks, options, clients, types and helpers together. A global directory per file type would scatter changes to one screen. Layout and shared HTTP code must stay independent of feature implementations. Keep the router factory with optional memory history, typed registration and one stable QueryClient per app or test.

Use the [TanStack Vite plugin](https://tanstack.com/router/latest/docs/installation/with-vite) before React with route splitting for Habits and Tags. Preserve the proxy and Firebase environment allowlist. For standalone checks, run [`tsr generate`](https://tanstack.com/router/latest/docs/installation/with-router-cli) with the same route configuration. Match plugin and CLI versions to the installed router via pnpm. Vite owns local startup and watch mode.

Ignore only `apps/web/src/routeTree.gen.ts` in Git, oxlint, oxfmt and source convention checks. Its [generated casts](https://github.com/TanStack/router/blob/main/packages/router-generator/src/generator.ts) have an explicit machine-output exception. Keep its types available to TypeScript. Never hand-edit the file. An ignored output avoids generated diffs but a clean checkout has no tree. Add one web Turbo generation prerequisite for parallel checks, declare its output, and include route and generator configuration in its inputs. Have standalone web check commands prepare the tree too. Avoid concurrent writers by using the Vite watcher only in dev and separating generation from route splitting in test/build where needed. CI starts without a tree, verifies repeatable generation and fails on missing routes, source rewrites or a tracked tree.

Use `@/` for all hand-authored web source imports, including sibling modules, dynamic imports, test imports of web source and their mocks. Keep package subpaths such as `@repo/schemas/habit`. Test helpers, relative integration fixtures outside web source and tool configuration are separate. Avoid barrels. Check import specifiers and raw fetch via scoped oxlint rules or a small TypeScript source check where needed. Cover `fetch`, `window.fetch` and `globalThis.fetch`. Keep test stubs and Worker fetch outside the web restriction.

### ADR 2. Mount one owner gate under the pathless route

Mount the Firebase subscription and session query once in `_protected`. Use a typed provider for the verified session and key its outlet by observation. Share loading, sign-in, denial, unavailable and sign-out controls. Sibling navigation keeps the gate mounted. Public routes require no Firebase setup. An app-wide observer would extend the private lifetime into public pages. Independent page guards repeat verification.

Only mount the private outlet after successful verification. A parent component cannot block an eager child loader. Keep protected requests out of loaders, preloads and link previews. Query owns the data cache. Public Status can keep its `useQuery` consumer. Router owns matching, layouts, link state, code loading and navigation recovery.

| Event                                                      | Gate behavior                                                                                                                                                                                         |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase reports a user                                    | Start a unique observation and enable its verification query. Guard the response against replacement.                                                                                                 |
| Verification succeeds                                      | Provide the verified identity, token supplier, lifetime signal and cache prefix to descendants.                                                                                                       |
| Sign-out starts, account changes or layout unmounts        | Revoke access before awaiting work, abort the lifetime, cancel and remove that prefix, discard private mutation state and unmount drafts and dialogs. Only explicit sign-out calls Firebase sign-out. |
| Current verification or private request returns 401 or 403 | End this observation immediately. Show sign-in for 401 or denial with sign-out for 403. Require fresh verification to resume.                                                                         |
| Network, validation, duplicate or service failure          | Keep verified drafts available for retry. If verification itself fails, show a safe recovery state without mounting private views.                                                                    |

Pass a scoped access-failure callback with the request credentials. Check the observation and signal before handling errors as well as successes. A late 403 from one account cannot evict another. Scope mutation keys and cleanup to the same prefix. A client abort cannot undo a committed write. Reload server state on re-entry.

### ADR 3. Centralize transport and keep cache behavior in features

One typed function in `shared/http/request.ts` owns browser API fetch. Limit requests to same-origin `/api/` paths. Distinguish public health, verification with a Firebase user and calls with verified access. Only authenticated calls obtain a fresh token. Combine lifetime and query cancellation, checking before and after token retrieval, response and body decoding. Keep credentials out of logs, cache data and keys.

Accept a typed parser for JSON success or an explicit empty response for 204. Read JSON as `unknown` and use shared Zod parsers, including tag create/update results currently ignored. Preserve typed status codes and map safe errors in features, including tag 409 name feedback, 404 recovery and invalid health payloads. A generated client adds another build step without removing runtime validation.

- Feature clients own endpoints, encoded identifiers, input contracts and response selection. Extract query options and key factories for verification, health, tag list, habits today and history by habit ID and inclusive range. Preserve retry and focus behavior.
- Feature hooks own mutations, deletion cache updates after confirmation, scoped invalidation and explicit retry. Move same-range history refresh from `HabitHistoryDetail` to the history hook. Expose actions to views. Keep input state local and retain Firebase subscription cleanup. No effect starts an API request, directly or through a helper.
- Keep public health independent from private keys. Invalidate only the affected feature under the current observation. Preserve distinct histories, zero, false, missing values and the server's owner date.

### ADR 4. Place schemas, types and helpers with their owners

| Responsibility   | Placement and examples                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public contracts | Keep Zod schemas and their `z.infer` types together in concrete `packages/schemas` modules. Add tag path parameters alongside `tagIdSchema` as habits already do. Use shared create, update, entry and range schemas at submission.                                                                   |
| Storage formats  | Move OAuth, Firestore error, document, batch, transaction and page validators to API-only schema modules. Keep habit definitions and history query decoding private to the Worker.                                                                                                                    |
| Reusable types   | Put verified session, auth states, mutation unions, HTTP options and reusable repository types in dedicated owner-local `*.types.ts` modules. Replace the two hook-derived session aliases with one definition. Keep trivial props and one-use local details beside their components.                 |
| Helpers          | Share page size 100, token encoding, optional documents and iteration across the two repositories. Keep their decoding, initialization, transactions and sorting separate. Share habit number and completion formatting between Today and History. Keep calendar and scoring rules in `@repo/domain`. |

A global types or utilities folder obscures ownership. Extract shared behavior when two consumers need the same rule. Split the large habit history module into settings, range selection and entry editing. Reuse one test harness for authenticated route setup while retaining the Worker-backed habit integration tests.

Write JSDoc for hand-authored exported functions, hooks, components and reusable contracts across web and the API/shared modules in scope. Explain non-obvious private logic, especially cancellation, observation identity and pagination. State purpose, side effects, invariants and relevant failure or return behavior. Avoid repeating TypeScript signatures or documenting obvious inline callbacks. Review examples and ownership manually, since comment counts cannot establish quality.

### ADR 5. Make daily work easy to reach

Use a shared navigation model and semantic tokens from `@repo/ui/globals.css`. Use a persistent sidebar from the large breakpoint and a compact header with a keyboard-operated disclosure below it. Place Addat/Home first, group Habits, Planner and Tags, and separate About and Status visually. Use typed links, exact Home matching, visible focus and text labels. Close on selection or Escape, restore trigger focus on dismissal and move focus to main after navigation. Keep only one navigation surface focusable.

Use a shared page header and consistent heading scale. On wide screens put Today first with creation alongside and history below. Pair the tag catalog and editor. Stack content on phones in a logical reading order. Keep text pages narrower, preserve Home's public links, make existing features discoverable and remove stale scaffold copy. Preserve the Planner placeholder, status details, error recovery and dialog focus. Resizing must preserve mounted forms. A single fixed-width content column would leave the main editing screens cramped on desktop.

## Risks / Trade-offs

- Session reuse extends the time private data is held → test navigation and late successes and failures with the same QueryClient, including same-UID re-entry.
- Shared transport can erase feature-specific feedback → exercise response parsing, empty responses, conflicts and retryable drafts before deleting old clients.
- Generated code can hide local-only build dependencies → verify generation without a running dev server and from a clean CI checkout.
- Layout shifts can lose focus or drafts → check keyboard flows, long content and resizing in a real browser alongside component tests.

## Migration Plan

Land the independent contract and HTTP work first. Move feature modules with their tests, then switch the route tree and session ownership together. Introduce the shell and enable final checks once all consumers use the agreed patterns. Keep each stage testable. Ship the SPA and Worker together through the existing build. Roll back the affected stage or restore the previous matched build if verification fails. No data conversion is required.
