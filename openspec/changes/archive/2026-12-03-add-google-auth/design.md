# Design

## Context

See proposal.md. The Vite SPA uses TanStack Router; the Hono Worker already serves `/api/*` alongside SPA assets. `/`, `/about`, `/status`, `/api/health`, and `/api/week-info` are public scaffold surfaces. No Firebase, auth middleware, or shadcn configuration exists yet.

## Goals / Non-Goals

**Goals:** Establish one reusable protected route boundary, one reusable API guard, and a working end-to-end session probe. Keep configuration explicit for local and Worker deployments.

**Non-Goals:** Habit/planner CRUD, Firestore rules or collections, account management, custom OAuth server, and protection of the public scaffold pages.

## Decisions

1. **Firebase client SDK handles Google sign-in.** Initialize it once in `apps/web` from Vite public config, observe auth state, and use a Google popup. Render a sign-in screen and a minimal protected `/planner` landing screen so the route guard is executable now. The landing screen is an access proof, not planner functionality. Use shadcn Button, Card, Alert, and loading components; set up `components.json` and semantic Tailwind tokens. Alternative: hand-built Google OAuth flow, which would require token exchange and session infrastructure the project does not need.
2. **The Worker owns authorization.** The web app obtains a fresh Firebase ID token and sends `Authorization: Bearer <token>` to `/api/auth/session` before showing protected content. The Worker verifies the JWT signature against Google's Firebase public keys with `jose`, constrains issuer and audience to the configured Firebase project, checks token time claims and subject, then compares the verified UID with a single Worker secret. A valid but disallowed UID yields 403; missing/invalid credentials yield 401; missing server configuration fails closed. Do not trust email or the client-side Firebase user as the authorization key. Alternative: check email client-side, which would not secure the API.
3. **Keep public API routes explicit.** Attach middleware only to `/api/auth/*` and future private route groups, rather than to the whole Hono app. `GET /api/health` and `GET /api/week-info` keep their existing behavior. Add a Zod response schema for the session result in `packages/schemas` and update API contract documentation/OpenAPI if the repository has or gains a source document.
4. **Session lifecycle is driven by Firebase state and API confirmation.** On load or sign-in, keep protected UI in a loading state until the token and session endpoint confirm access. On sign-out or a 401/403 response, remove protected content; show sign-in or access-denied UI respectively. Avoid persisting the ID token separately. Fetch a fresh token for each protected API request so Firebase can refresh it.
5. **Configuration and rollout.** Client Firebase values are public build-time settings; Worker `FIREBASE_PROJECT_ID` is a non-secret setting and `ALLOWED_FIREBASE_UID` is a Worker secret. Document Firebase Google provider, authorized domains, local Vite configuration, `wrangler secret put`, and how to discover the owner's UID. Do not commit real credentials. Existing deploy config serves both SPA and API from one origin, so no cross-origin callback API is needed.

## Risks / Trade-offs

- Popup blocked or unsupported → Show a recoverable sign-in error and allow retry; document supported browser behavior.
- Firebase key fetch unavailable → Fail closed for protected API calls and show a service error; do not reuse unverified claims.
- Client config points at a different Firebase project than the Worker → Session probe fails with 401; document the matching project ID requirement.
- Allowlisted UID changes when a Firebase user is recreated → Access remains denied until the Worker secret is updated.

## Migration Plan

1. Enable Google sign-in in Firebase, set authorized domains, and obtain the owner's UID.
2. Configure matching client Firebase project values and Worker project ID; set `ALLOWED_FIREBASE_UID` via Wrangler secret in each environment.
3. Deploy web and Worker together; verify public routes, allowed sign-in, denied account, and sign-out. Roll back the deployment if auth blocks the owner; no data migration is involved.
