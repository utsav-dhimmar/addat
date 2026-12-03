# Tasks

## 1. Contracts and configuration

- [x] 1.1 Add the session response and auth error Zod schemas in `packages/schemas`; verify schema tests cover required and optional fields.
- [x] 1.2 Add Firebase client and `jose` dependencies with filtered `pnpm add`, and initialize shadcn for the Vite app using its CLI; verify package installation, generated configuration, and strict TypeScript compatibility.
- [x] 1.3 Document Firebase Google provider, authorized domains, matching project IDs, local env values, and `ALLOWED_FIREBASE_UID` Worker secret setup without real values; verify the documented local setup reaches the sign-in screen.

## 2. Worker authorization

- [x] 2.1 Implement reusable Hono auth middleware that verifies Firebase ID tokens with `jose` and compares the verified UID to the Worker secret; verify tests for allowed, missing, malformed, expired, wrong-project, wrong-signature, disallowed-UID, and missing-config cases.
- [x] 2.2 Add `GET /api/auth/session` using the middleware and schema; verify its 200/401/403 JSON responses and that anonymous `/api/health` and `/api/week-info` tests still pass.
- [x] 2.3 Document the new endpoint in the API contract/OpenAPI source if present, or add the project's first minimal contract document; run its validation command and verify documented responses match tests.

## 3. Web sign-in and protected route

- [x] 3.1 Initialize Firebase Auth once in `apps/web`, observe session changes, and add Google popup sign-in and sign-out; verify component tests cover success, cancellation/failure, and sign-out.
- [x] 3.2 Build accessible sign-in, loading, denied, and error states with shadcn components; verify component tests identify controls by accessible name and show no protected content before authorization.
- [x] 3.3 Add a protected `/planner` landing route and session probe with fresh bearer tokens; verify route tests cover anonymous visit, valid session restoration, disallowed account, 401/403, sign-out, and public Home/About/Status access.

## 4. Integration checks

- [x] 4.1 Run applicable Vitest suites, TypeScript type checks, oxlint, oxfmt check, OpenAPI validation, and production build; verify each command exits successfully and fix change-related failures.
- [x] 4.2 Exercise the local SPA-to-Worker flow with configured Firebase test credentials or an equivalent controlled token fixture; verify allowed access, denied access, public endpoints, and no token exposure in UI or logs, then record any environment-dependent check that could not run.
