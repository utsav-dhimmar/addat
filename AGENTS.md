# AGENTS.md

## Mission

- Build a secure, reliable, single-user **Yearly Habit Tracker & Weekly/Yearly Planner** application.
- Support daily habit tracking (boolean and quantifiable habits, streaks, yearly heatmaps), yearly milestones, weekly planning (`Focus of the Week`, weekly notes, date- and weekday-specific tasks, recurring weekday templates), and custom tags (`work`, `learning`, `health`, `travel`, `personal`, and user-defined tags) as defined by approved specifications.
- Use **OpenSpec** for specification-driven development. Treat approved specifications in `openspec/`, architecture decisions, and repository conventions as the single source of truth.
- Implement only the scope of the current task. Do not invent requirements, add multi-user features, or expand scope without explicit approval.

## Project Handoff

- Read the [habit tracking roadmap](docs/habit-tracking-roadmap.md) for the implementation baseline, planned build order, and next OpenSpec change. Check active OpenSpec changes and the code for progress since the roadmap was recorded.

---

## Non-Negotiable Engineering Rules

1. **Strict TypeScript Only**
   - Use TypeScript for all application code, shared packages, tests, scripts, and configuration files wherever supported.
   - Enable `strict: true` (including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`) across all `tsconfig.json` files.
   - Ban `any`. Use `unknown` and narrow types safely.
   - Ban `@ts-ignore`, `@ts-nocheck`, unsafe type assertions (`as Foo`), and non-null assertions (`!`) unless accompanied by an inline justification comment.

2. **Monorepo & Import Discipline**
   - Use **Turborepo** as the task orchestration layer and **pnpm** workspaces for package management.
   - Keep `apps/web` and `apps/api` inside the `apps/` directory.
   - **No barrel imports:** Never create `index.ts` files solely to re-export modules (`export * from ...`). Always import directly from the concrete source file (e.g., `@repo/schemas/week-plan`).
   - Avoid circular dependencies between workspace packages.

3. **Linting & Formatting**
   - Use **oxlint** for linting and **oxfmt** for code formatting across the entire repository.
   - Do not introduce ESLint or Prettier unless explicitly approved.

4. **Tech Stack**
   - **Package Manager:** `pnpm`
   - **Monorepo Orchestrator:** Turborepo
   - **Frontend (`apps/web`):** Pure React (Vite SPA), TypeScript, Tailwind CSS v4, Lucide icons; client-side routing via **TanStack Router** (user-approved addition to this stack)
   - **Frontend data fetching:** Use **TanStack Query**. Never initiate data fetching from `useEffect`, directly or through a helper. Effects may subscribe to Firebase auth state and clean up the subscription.
   - **Backend (`apps/api`):** Hono on Cloudflare Workers (serves `/api/*` routes and static SPA assets via Workers Assets) (Free tier)
   - **Database & Auth:** Firebase Authentication (Google Sign-In restricted to a single allowlisted user) and Cloud Firestore (Spark free tier)
   - **Edge JWT Verification:** `jose` (never use `firebase-admin` in Cloudflare Workers)
   - **Validation & Contracts:** Zod v4 (`z.infer` as the single source of truth for types)
   - **Testing & CI:** Vitest and GitHub Actions

5. **Dependency & Execution Discipline**
   - Always install dependencies via `pnpm add` (with `--filter <pkg>` as needed). Never manually edit dependency versions in `package.json` or hand-edit `pnpm-lock.yaml`.
   - Prefer small, cohesive, testable changes.
   - Never claim that a command, test suite, type check, lint check, build, or deployment succeeded unless it was actually executed and its output verified.

---

## Monorepo Structure

```text
habit-planner/
├── AGENTS.md
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── turbo.json
├── tsconfig.base.json
├── wrangler.jsonc
├── openspec/
│   ├── project.md
│   ├── specs/
│   └── changes/
├── apps/
│   ├── web/                  # Pure React SPA (Vite)
│   └── api/                  # Hono API & Cloudflare Worker entry
├── packages/
│   ├── domain/               # Pure streak math, ISO week/date logic, template resolution
│   ├── schemas/              # Zod v4 schemas & inferred TypeScript types
│   ├── ui/                   # Shared shadcn components, utilities, and theme
│   └── config/               # Shared tsconfig, oxlint, and oxfmt configurations
└── .github/
    └── workflows/            # GitHub Actions CI/CD
```

## Definition of Done

A task is complete only when its applicable acceptance criteria are satisfied.

Before completing a task:

- Verify the implementation against the approved specification.
- Run applicable Vitest tests.
- Run TypeScript type checking.
- Run lint and formatting checks.
- Run OpenAPI validation when API behavior changes.
- Run the production build when appropriate.
- Validate migrations when the database schema changes.
- Review security-sensitive changes.
- Update documentation and specifications when required.
- Report incomplete checks and known limitations honestly.
