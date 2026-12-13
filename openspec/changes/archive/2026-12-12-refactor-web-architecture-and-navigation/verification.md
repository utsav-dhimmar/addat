# Web architecture verification

## Chrome, 2026-12-12

A local Wrangler fixture served a separate Vite build with a test identity and the real habit and tag handlers backed by in-memory Firestore. Long unbroken 40-character names, invalid quantity and hex values, and a partially entered name exercised both forms.

| CSS width | Habits document width | Tags document width | Draft across resize | Delete dialog                           |
| --------- | --------------------- | ------------------- | ------------------- | --------------------------------------- |
| 320       | 320                   | 320                 | Retained            | Cancel focused, Escape restored trigger |
| 768       | 768                   | 768                 | Retained            | Cancel focused, Escape restored trigger |
| 1280      | 1280                  | 1280                | Retained            | Cancel focused, Escape restored trigger |

At each width Tab moved from sign-out through the Today entry and Save, then creation and history. Tags followed name, picker, hex, submit, Edit and Delete. No tested field or button crossed the viewport boundary. The initial Habits check exposed an overflowing visually hidden label. The input now carries its accessible name directly.

## Workspace checks

- `pnpm test` passed with 179 tests across four suites, including 73 web tests.
- `pnpm typecheck`, `pnpm lint`, `pnpm build` (including the Worker dry run) and `pnpm --filter @repo/api validate:openapi` (9 tests) passed.
- `pnpm format:check` reported 176 files outside the change, including CRLF checkouts and local skills. Scoped oxfmt passed on all 98 matched files in the change. No unrelated formatting was applied.
- Git ignored the generated route tree and listed no tracked copy.

## Local Worker smoke checks

Chrome refreshed all six URLs against the production SPA build served by Wrangler. Home, About and live Status rendered, protected URLs prompted for sign-in, and both unknown paths (including a nested one) showed recovery with no current link. At 320 px Enter opened the menu, Escape restored trigger focus and selecting Home closed the menu and focused main.

Health returned 200 JSON, anonymous session, habit and tag reads returned 401 JSON and an unknown API path returned 404 JSON. With local documentation enabled, /docs returned HTML and /openapi.yaml returned YAML. The asset scan found no Worker-only service account email, private key, allowlisted UID or owner timezone.

In the isolated fixture, Chrome created a habit and tag, reloaded both, saved a quantity and read it back after reload. Sign-out and re-entry restored access. These checks used a simulated identity and in-memory storage. Live Google sign-in and persistence in a hosted Firestore project remain unverified.

## Final review

Strict OpenSpec validation, the three route-generation checks and Git whitespace checks passed. Reviewed the navigation, auth, habit and tag deltas against the route and form tests. The layout and HTTP modules remain independent of features. Shared session and mutation types live with their owners. The session, habit and tag route groups still apply requireOwner before handlers. Firestore collection paths, string fields, serialized habit payloads and transaction writes are unchanged. No migration is needed.
