# Proposal

## Why

Moving from Habits to Tags currently tears down the owner session and starts another check, while each page implements its own access UI and request handling. Daily tracking has shipped, yet the navigation still emphasizes scaffold pages and the same maintenance problems now appear in two features.

## What Changes

- Replace the hand-built TanStack Router tree with file routes. Keep all six URLs, direct entry, browser history and the unknown-path recovery link.
- Give Habits, Planner and Tags priority in a desktop sidebar and compact mobile menu. Use responsive page layouts and a consistent visual hierarchy across public, protected and error views.
- Share one verified session inside the protected layout. Clear private state on exit, sign-out, account replacement or loss of access. Keep drafts during recoverable failures.
- Put all SPA API calls behind a typed HTTP helper. Keep TanStack Query responsible for reads, writes and cache updates, with feature-owned options and mutations.
- Organize web code by feature. Separate schemas and reusable types, consolidate repeated utilities and document exports and non-obvious logic with JSDoc. Keep simple component props local.
- Extract the duplicated Firestore pagination code and isolate storage validation from public Zod contracts. Preserve server authorization, data formats and API behavior.
- Check route generation, web imports and raw fetch usage in CI. Document review criteria for module ownership and useful JSDoc.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation` gains responsive navigation and page layout requirements.
- `user-auth` defines session reuse, cleanup and recovery from protected request failures.
- `daily-habit-tracking` distinguishes retryable save failures from loss of access to a habit draft.
- `custom-tags` applies the same distinction to editor drafts and deletion confirmation.

## Impact

The main work is in `apps/web`, including tests and Vite routing tools. Smaller changes affect the Worker’s habit and tag repositories, Firestore adapter, shared schemas, CI and contributor guidance. Install compatible routing tools through pnpm during implementation. No new product features, full form redesign, API changes, Firestore migrations or hosting changes are planned.
