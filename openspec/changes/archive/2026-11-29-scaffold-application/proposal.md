# Proposal: scaffold-application

## Why

The repository currently contains only the project charter (AGENTS.md) and an empty OpenSpec root — no application code exists. Before feature work (auth, habits, planner) can land as small, verifiable changes, the repo needs a production-shaped skeleton: a monorepo with strict TypeScript discipline, a single deployable Cloudflare Worker that serves both the SPA and the API, and CI quality gates that enforce the non-negotiable engineering rules on every commit.

This change delivers that skeleton plus minimal proof-of-work routes so the entire pipeline (packages → API → SPA → deploy) is demonstrably wired end to end.

## What Changes

- Create a **pnpm + Turborepo monorepo**: `apps/web` (React SPA), `apps/api` (Hono on Cloudflare Workers), `packages/domain`, `packages/schemas`, `packages/config` — matching the structure defined in AGENTS.md.
- Enforce **strict TypeScript** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) across all workspaces via shared configs in `packages/config`.
- Build **`apps/api`**: a Hono Worker that mounts `/api/*` routes, serves the built SPA via Workers Assets with SPA fallback, and exposes proof-of-work endpoints:
  - `GET /api/health` — liveness/status check returning JSON.
  - One sample endpoint validated with a `@repo/schemas` Zod schema and computing a result via a `@repo/domain` function, proving cross-package wiring.
- Build **`apps/web`**: a Vite React SPA with Tailwind CSS v4 and Lucide icons, using **TanStack Router** for client-side routing (user-approved addition to the AGENTS.md stack) with basic routes (`/`, `/about`, and a not-found view) and a status view that fetches `/api/health`.
- Add a **sample pure function** in `packages/domain` (ISO week utilities) with a **Zod v4 schema** in `packages/schemas`, both covered by Vitest unit tests.
- Stand up the **toolchain**: oxlint + oxfmt (root-level scripts via Turborepo), Vitest, and a GitHub Actions workflow running lint → typecheck → test → build on every push/PR to `main`.
- Add **Wrangler configuration** for local dev (`wrangler dev` serving API + assets) and production deploy.
- Update documentation: README quick-start (install, dev, test, build, deploy) and a note in AGENTS.md recording TanStack Router as an approved frontend dependency.

**Out of scope (deferred to follow-up changes):** Firebase Authentication (Google Sign-In, single-user allowlist, `jose` JWT verification), Cloud Firestore persistence and its security rules, and all product features (habits, streaks, heatmap, weekly planner, milestones, tags). The skeleton ships no authenticated surface and no database access.

## Capabilities

### New Capabilities

- `app-hosting`: The application is delivered as a single Cloudflare Worker that serves the static SPA (with deep-link fallback to the app entry) and handles `/api/*` requests, in both local dev and production, so client and API always deploy and evolve together.
- `app-navigation`: The SPA provides client-side navigation between routes without full page reloads, renders a dedicated view for unknown paths, and keeps deep links working on refresh — the navigation foundation every future feature route will extend.
- `system-health`: The API exposes a health endpoint reporting service liveness, giving deploys, uptime checks, and the SPA a canonical proof-of-work signal.

### Modified Capabilities

(none — the repository has no existing specs)

## Impact

- **Code:** Entirely new code — root workspace config (`package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`), `apps/web`, `apps/api`, `packages/{domain,schemas,config}`, `.github/workflows/`. No existing code is affected (greenfield).
- **APIs:** Introduces the public `GET /api/health` endpoint and one sample validated endpoint under `/api/*`; no breaking changes (nothing exists yet).
- **Dependencies (new, installed via `pnpm add`):** `react`, `react-dom`, `@tanstack/react-router`, `tailwindcss` v4, `lucide-react`, `hono`, `zod` v4; dev tooling `turbo`, `vite`, `@vitejs/plugin-react`, `wrangler`, `vitest`, `oxlint`, `oxfmt`, `wrangler`-types, `typescript`.
- **Systems/Infrastructure:** Cloudflare Workers (deploy target, Workers Assets), GitHub Actions (CI), pnpm registry. Firebase (Auth + Firestore) is intentionally untouched in this change.
- **Docs:** README and AGENTS.md gain small updates (quick-start; approved-dependency note).
