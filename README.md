# Addat

A secure, single-user **yearly habit tracker with weekly/yearly planning**: daily boolean and
quantifiable habits, streaks, a yearly heatmap, milestones, weekly focus and notes, and custom
tags. Specifications live in [openspec/](openspec/) (OpenSpec, spec-driven development).

## Stack

- **Monorepo:** pnpm workspaces + Turborepo, strict TypeScript everywhere
- **Frontend** ([apps/web](apps/web)): React SPA (Vite), Tailwind CSS v4, Lucide icons, TanStack Router
- **Backend** ([apps/api](apps/api)): Hono on Cloudflare Workers — one deployment serves `/api/*`
  and the built SPA (Workers Assets, SPA fallback for deep links)
- **Shared packages:** `@repo/domain` (pure ISO-week logic), `@repo/schemas` (Zod v4 contracts),
  `@repo/config` (shared tsconfigs)
- **Tooling:** oxlint + oxfmt, Vitest, GitHub Actions CI

## Quick start

Requires Node.js 22+ and pnpm 10+ (Corepack: `corepack enable`).

```bash
pnpm install          # install all workspace dependencies
pnpm dev              # run both dev servers:
                      #   web → http://localhost:5173 (SPA, HMR)
                      #   api → http://localhost:8787 (worker; /api is proxied from 5173)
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
