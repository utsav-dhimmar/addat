# Addat

Addat is a single-user habit tracker and planner. Track daily habits, review streaks and yearly heatmaps, plan weeks, set yearly milestones and manage a custom tag catalog. Specifications live in [OpenSpec](openspec/).

## Weekly planning

Open `/planner` to edit the current ISO week or jump to any past or future week. Set a focus, capture notes and add dated tasks. Choosing a weekday within the week creates a one-off task. A weekday template repeats automatically from its first date. Rename, complete or skip a single occurrence independently. Stopping a template keeps completed and individually renamed work as one-offs unless skipped.

Configure `OWNER_TIME_ZONE` with an IANA time zone and use the same owner and Firestore configuration as the tracker. See the [planner API and rollout notes](docs/api-reference.md#weekly-planner).

## Yearly milestones

Choose **Year** in Planner to add a goal with optional notes and a target date. The list shows dated goals first and marks open goals overdue after their target date in the owner's time zone. Check or reopen a goal in any year. Use **Move** to change its year and replace or explicitly clear the date. Unfinished goals stay in their original year. Switching views remembers each selection until you leave Planner. Reload opens the current week.

Milestones are independent of weekly tasks, habits and tags. Planner tag assignment and habit integration remain future work. See the [milestone API](docs/api-reference.md#yearly-milestones).

## Firestore configuration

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

Production deploys run automatically through **Cloudflare Workers Builds** (GitHub
integration) on every push to `main`. Build logs, versions, and rollbacks are managed from
the Cloudflare dashboard; GitHub Actions CI only verifies pull requests and `main`.

Manual fallback:

```bash
pnpm deploy           # turbo build + wrangler deploy (requires Cloudflare auth: wrangler login)
```

Rollback a bad deploy from the Cloudflare dashboard or with
`pnpm --filter @repo/api exec wrangler rollback`. See the
[Cloudflare Workers and Firestore deployment guide](docs/deployment.md) for the full free-tier
setup, Workers Builds configuration, secrets, Firebase configuration, and post-deploy checks.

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
