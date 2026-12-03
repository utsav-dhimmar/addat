# Design: scaffold-application

## Context

Greenfield repository: only AGENTS.md (charter, non-negotiable engineering rules, target structure) and an empty OpenSpec root exist. AGENTS.md fixes the stack (pnpm + Turborepo, React/Vite SPA, Hono on Cloudflare Workers, Zod v4, oxlint/oxfmt, Vitest, GitHub Actions); the user explicitly approved TanStack Router for client-side routing. See proposal.md — Why.

## Goals / Non-Goals

**Goals:**

- A single `turbo build` / `turbo dev` / `turbo test` / `turbo lint` / `turbo typecheck` entry point over the whole monorepo.
- One deployable Worker unit: SPA assets + `/api/*` from the same deployment (prod and dev parity).
- Proof-of-work wiring: web route → API endpoint → Zod schema → domain function, all strict-typed.
- CI enforcing the engineering rules on every push/PR.

**Non-Goals:**

- Firebase Auth, Firestore, `jose`, and any authenticated surface (follow-up change).
- Product features (habits, planner, milestones, tags).
- Automated deploy workflow in CI (deploy stays a manual `wrangler deploy` for this change).
- Publishable packages (all workspace packages are internal-only).

## Decisions

### D1: Workspace layout — internal packages exporting TS source

`packages/domain`, `packages/schemas`, and `packages/config` are consumed directly by source: each package's `package.json` `exports` points at `src/*.ts`, and apps bundle them (Vite/esbuild handle workspace TS transparently). `packages/config` hosts the shared `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: bundler`).

- **Why:** no package build step, fastest dev loop, no d.ts sync issues, satisfies the no-barrel-import rule naturally (imports come from concrete files like `@repo/domain/iso-week`).
- **Alternative considered:** `tsc -b` per package with generated declarations — rejected as needless moving parts for an internal-only monorepo.
- Type checking stays per-workspace `tsc --noEmit` orchestrated by Turborepo, so cross-package strictness is still enforced.

### D2: Single Worker with Workers Assets, API-first routing

Root `wrangler.jsonc` (per AGENTS.md structure) with:

- `main`: `apps/api/src/index.ts`; `assets.directory`: `apps/web/dist`; `assets.not_found_handling: "single-page-application"` (deep-link fallback); `assets.run_worker_first: ["/api/*"]` (all API-prefixed requests hit Hono, so unknown API paths return JSON 404s, never the SPA).

- **Why:** native asset serving gives hashed-asset caching for free and keeps the API bundle small; `run_worker_first` cleanly separates the `/api/*` namespace from SPA fallback.
- **Alternative considered:** Hono serving static files from the bundle — rejected (bundle bloat, manual cache headers, two sources of truth for routing).

### D3: TanStack Router with code-based routes

`apps/web` uses `@tanstack/react-router` with a code-based route tree (`createRootRoute` / `createRoute` / `createRouter`), not file-based routing.

- **Why:** the scaffold has 3 routes; code-based routing avoids a Vite codegen plugin and a generated `routeTree.gen.ts` in the repo, keeps strict TS simple. File-based routing can be adopted later without changing route behavior (specs are unaffected).
- **Alternative considered:** React Router — rejected; TanStack Router was explicitly requested.
- Routes: `/` (home), `/about`, `/status` (fetches `/api/health`, renders data or an error state), plus a not-found route. `createFileRoute`-style type safety comes from the router generics; no `any`.

### D4: Proof-of-work API surface

- `GET /api/health` → `{ status: "ok", service: "addat-api", timestamp: <ISO-8601> }`, validated at the boundary by `healthResponseSchema` from `@repo/schemas` (API produces it, web validates it — one Zod source of truth).
- `GET /api/week-info?date=YYYY-MM-DD` → validated by `weekInfoQuerySchema`, computed by `currentIsoWeek`-style pure functions in `@repo/domain` (ISO-8601 week number/year), returned as typed JSON. This proves the full cross-package chain with logic that the future planner will genuinely reuse.
- Unknown `/api/*` → JSON 404 via a Hono not-found handler.

### D5: Local dev = Vite dev server + wrangler dev

`turbo dev` runs `apps/api` (`wrangler dev`, port 8787) and `apps/web` (Vite, port 5173) concurrently; Vite `server.proxy` forwards `/api/*` to `http://localhost:8787`. Only the API app is wrapped by wrangler; the SPA is proxied.

- **Why:** HMR for the SPA with realistic API behavior; mirrors production routing exactly (`/api/*` → API, everything else → SPA).
- **Alternative considered:** `wrangler dev` serving a fresh `vite build` on every change — rejected (no HMR, slow loop).

### D6: Toolchain orchestration

- Root `turbo.json` tasks: `build` (depends on `^build` so web builds after its inputs; api depends on web's build for assets), `typecheck`, `lint`, `test`, `dev` (persistent).
- oxlint (`.oxlintrc.json` at repo root) and oxfmt run as root-level turbo tasks; packages/config carries shared tsconfigs now and can absorb shared lint config later.
- Vitest per workspace that has tests: `@repo/domain` (pure functions), `apps/api` (Hono `app.request()` — no Worker runtime needed), `apps/web` (component/route smoke tests with jsdom).
- GitHub Actions: Node 22, pnpm via `packageManager` field (corepack), `pnpm install --frozen-lockfile`, then `turbo run lint typecheck test build`.
- Dependencies installed only via `pnpm add --filter …`; `packageManager` pins pnpm.

### D7: Tailwind CSS v4 + Lucide in the SPA

Tailwind v4 via the `@tailwindcss/vite` plugin with a single `@import "tailwindcss"` CSS entry (no PostCSS config, no tailwind.config.js); Lucide icons imported per-component (tree-shaken, no barrel).

## Risks / Trade-offs

- [Wrangler assets config drift (`run_worker_first` / `not_found_handling` semantics vary by wrangler version)] → pin the exact wrangler major/minor in `apps/api` devDependencies; verify both SPA fallback and API 404 behavior against the spec scenarios locally before merge.
- [Cross-package strict TS with source exports can surface config edge cases (`verbatimModuleSyntax`, worker vs DOM lib types)] → one shared `tsconfig.base.json`; app-level tsconfigs add only their environment libs (`lib.dom` for web, webworker types for api); CI typecheck gates every PR.
- [Two-process dev setup can confuse first-time setup (API must be up before API calls succeed)] → README quick-start uses `pnpm dev` only (Turborepo starts both); the `/status` route's explicit error state covers the API-down case gracefully.
- [Windows dev machines (this repo's environment)] → all scripts are pnpm/turbo invocations; no shell-specific commands in package scripts or docs.
- [Code-based routing grows unwieldy as features land] → revisit file-based routing at the first feature change; route behavior per spec does not change.

## Migration Plan

Greenfield — no migration. Sequence: workspace scaffolding → packages → API → web → toolchain/CI → docs. Deploy is manual: `turbo build` then `wrangler deploy` (requires Cloudflare auth); rollback via `wrangler rollback`. CI never deploys in this change.

## Open Questions

None blocking. Firebase project creation and Cloudflare account/project naming are deferred to the follow-up auth change and first deploy respectively.
