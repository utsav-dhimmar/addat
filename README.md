# Addat

A secure, single-user **yearly habit tracker with weekly/yearly planning**: daily boolean and
quantifiable habits, streaks, a yearly heatmap, milestones, weekly focus and notes, and custom
tags. Specifications live in [openspec/](openspec/) (OpenSpec, spec-driven development).

## Firestore for Tags

Enable the default Firestore database in the Firebase project used by the Worker. Review and deploy
`firestore.rules` with `pnpm dlx firebase-tools deploy --only firestore:rules --project <project-id>`.
These rules deny direct client access. The Worker uses a dedicated Google service account with
read and write access to Firestore data in that project (for example, Cloud Datastore User).

Set `FIRESTORE_SERVICE_ACCOUNT_EMAIL` and `FIRESTORE_PRIVATE_KEY` using
`pnpm exec wrangler secret put <name>` for a deployed Worker. For local Worker development,
set both in the ignored root `.env` file, alongside `FIREBASE_PROJECT_ID` and
`ALLOWED_FIREBASE_UID`. Set the email from the service account's `client_email` and the PEM
from its `private_key`. Restart the local Worker after changing the file. Use a separate Firebase
project and service account for non-production checks. To rotate a key, put the new key in the
Worker secret, verify the Tags page can load and save, and revoke the old key.

To smoke-test against Firebase, point Addat at a dedicated test Firebase project and sign in
with the allowlisted Google account. Run the Tags Postman collection in order with `baseUrl`
set to the test Worker and `firebaseIdToken` set to a fresh ID token for that owner.
The collection creates, renames, and removes a temporary tag.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo, strict TypeScript everywhere
- **Frontend** ([apps/web](apps/web)): React SPA (Vite), Tailwind CSS v4, Lucide icons, TanStack Router
- **Backend** ([apps/api](apps/api)): Hono on Cloudflare Workers — one deployment serves `/api/*`
  and the built SPA (Workers Assets, SPA fallback for deep links)
- **Shared packages:** `@repo/domain` (pure ISO-week logic), `@repo/schemas` (Zod v4 contracts),
  `@repo/config` (shared tsconfigs)
- **Tooling:** oxlint + oxfmt, Vitest, GitHub Actions CI

Contributor conventions for web state ownership, the single HTTP transport and
a real habit read/write walkthrough live in
[docs/web-contributor-guide.md](docs/web-contributor-guide.md).

## Quick start

Requires Node.js 22+ and pnpm 10+ (Corepack: `corepack enable`).

```bash
pnpm install          # install all workspace dependencies
pnpm dev              # open the Vite origin below, no SPA build required
                      #   web → http://localhost:5173 (SPA, HMR)
                      #   api → http://localhost:8787 (Worker only, via wrangler.dev.jsonc)
                      #   Vite proxies /api/*, /docs and /openapi.yaml to the Worker
pnpm test             # run all Vitest suites
pnpm typecheck        # strict tsc --noEmit across all workspaces
pnpm lint             # oxlint across all workspaces
pnpm format:check     # oxfmt formatting check
pnpm build            # build every workspace (web → dist, api → dry-run bundle)
```

## Deploy

Deployment is manual (CI builds but never deploys):

```bash
pnpm deploy           # turbo build + wrangler deploy (requires Cloudflare auth: wrangler login)
```

Rollback a bad deploy with `pnpm --filter @repo/api exec wrangler rollback`.

## API surface (scaffold)

- `GET /api/health` — liveness: `{ status, service, timestamp }` (public, unauthenticated)
- `GET /api/week-info?date=YYYY-MM-DD` — ISO-8601 week info computed by `@repo/domain`
- Unknown `/api/*` paths return JSON 404s; every other path serves the SPA

## Repo layout

```text
apps/web        React SPA (Vite + TanStack Router + Tailwind v4)
apps/api        Hono worker (Cloudflare Workers)
packages/domain Pure domain logic (ISO week math)
packages/schemas Zod v4 schemas shared by API and web
packages/config Shared tsconfig presets
wrangler.jsonc  Root worker config (API + Workers Assets)
openspec/       OpenSpec specifications and changes
```
