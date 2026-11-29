# Tasks

## 1. Workspace & shared config scaffolding

- [x] 1.1 Create root workspace files — `package.json` (name, `packageManager` pnpm pin, root scripts `dev`/`build`/`lint`/`test`/`typecheck` via turbo), `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `turbo.json` with `build` (depends on `^build`), `dev` (persistent), `lint`, `test`, `typecheck` tasks — and verify `pnpm install` succeeds and `pnpm exec turbo --version` prints a version
- [x] 1.2 Create `packages/config` with `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: "bundler"`, banned `any`/`@ts-ignore` posture) and verify a throwaway workspace `tsconfig.json` extending it passes `tsc --noEmit --showConfig` without errors
- [x] 1.3 Add root tooling files — `.oxlintrc.json`, oxfmt config, `.gitignore` (`node_modules`, `dist`, `.wrangler`, `.turbo`, generated files) — and verify `pnpm turbo run lint` exits 0 on the scaffolded tree

## 2. Shared packages: schemas and domain

- [x] 2.1 Create `packages/schemas` with Zod v4 (`pnpm add --filter @repo/schemas zod`); add `health-response.ts` (`healthResponseSchema`) and `week-info.ts` (`weekInfoQuerySchema`, `weekInfoResponseSchema`) as concrete files with inferred types via `z.infer`; verify `turbo run typecheck` passes and a Vitest test asserts each schema parses a valid sample and rejects an invalid one
- [x] 2.2 Create `packages/domain` with `iso-week.ts` pure functions (ISO-8601 week number, ISO week-year, formatted label) exported from the concrete file; verify Vitest unit tests pass, covering boundary dates around year transitions (e.g., a late-December date belonging to week 1 of the next year)
- [x] 2.3 Configure both packages' `package.json` `exports` to point at TS source (internal-packages pattern per design D1) and verify `turbo run lint typecheck test` is green for the packages workspace

## 3. API application (Hono on Cloudflare Workers)

- [x] 3.1 Create `apps/api` with `hono` and wrangler; add root `wrangler.jsonc` per design D2 (`main: apps/api/src/index.ts`, `assets.directory: apps/web/dist`, `assets.not_found_handling: "single-page-application"`, `assets.run_worker_first: ["/api/*"]`); verify `pnpm exec wrangler dev` boots and `curl http://localhost:8787/api/health` returns HTTP 200 JSON (system-health scenario)
- [x] 3.2 Implement `GET /api/health` returning a body that satisfies `healthResponseSchema` (`status: "ok"`, service name, ISO-8601 timestamp); verify Vitest tests using Hono `app.request()` assert 200, `content-type: application/json`, a schema-valid body, and access without credentials
- [x] 3.3 Implement `GET /api/week-info` validating `date` with `weekInfoQuerySchema` and computing the result with `@repo/domain` ISO-week functions; verify Vitest tests assert a valid date returns typed week info and a missing/invalid date returns HTTP 400 with a JSON error body
- [x] 3.4 Add a Hono not-found handler for unknown `/api/*` paths returning a JSON error; verify a Vitest test asserts `GET /api/does-not-exist` yields HTTP 404 JSON and never HTML (app-hosting scenario)

## 4. Web application (Vite SPA)

- [x] 4.1 Create `apps/web` — Vite + React + TypeScript, Tailwind CSS v4 via `@tailwindcss/vite` with a single `@import "tailwindcss"` entry, `lucide-react`, `@tanstack/react-router` — installing each with `pnpm add --filter web …`; verify `pnpm --filter web build` succeeds and emits `dist/`
- [x] 4.2 Set up TanStack Router (code-based route tree per design D3) with `/` (home: app identity + links), `/about`, and a not-found route offering a link back to `/`; verify Vitest route smoke tests (jsdom) render home and about views and show the not-found view with a home link for an unknown path
- [x] 4.3 Implement the `/status` view that fetches `/api/health`, validates the body with `healthResponseSchema`, and renders loading, success (reported status + timestamp), and error states; verify Vitest tests with mocked fetch cover all three states (app-navigation status scenarios)
- [x] 4.4 Configure the Vite dev proxy for `/api/*` → `http://localhost:8787`; verify with `pnpm turbo run dev` that the SPA loads at `http://localhost:5173`, following internal links `/` → `/status` → `/about` updates the URL and view without a full reload, and `/status` displays live health data from the local API (app-navigation scenarios)

## 5. Build pipeline, CI, and docs

- [x] 5.1 Wire the `build` pipeline so `apps/web` builds before the worker's asset step; verify `pnpm turbo run build` produces `apps/web/dist` and `pnpm exec wrangler deploy --dry-run` validates the root `wrangler.jsonc` bindings without deploying
- [x] 5.2 Add `.github/workflows/ci.yml` (Node 22, pnpm via `packageManager`/corepack, `pnpm install --frozen-lockfile`, `pnpm turbo run lint typecheck test build`); verify the workflow YAML parses and the identical command sequence passes locally
- [x] 5.3 Update `README.md` with a quick-start (install, `pnpm dev`, test, build, manual `wrangler deploy`) and add a note to `AGENTS.md` recording TanStack Router as a user-approved frontend dependency; verify every documented command runs as written on this machine

## 6. Final integration verification

- [x] 6.1 From a clean state (`pnpm install --frozen-lockfile`), run `pnpm turbo run lint typecheck test build` and verify all tasks pass (Definition of Done gate)
- [x] 6.2 Run the production-parity check: `pnpm turbo run build` then `wrangler dev` serving built assets, and verify the spec scenarios — `/api/health` returns JSON 200, unknown `/api/*` returns JSON 404, `/` serves the SPA, refreshing `/status` deep link re-renders the status view, and an unknown client path shows the not-found view
