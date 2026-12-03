# Proposal

## Why

The app currently has no sign-in or server-side identity checks, so future habit and planner data cannot be restricted to its single intended user. Add Google sign-in and a verified allowlist boundary before private planner features are built.

## What Changes

- Add Firebase Authentication Google sign-in, sign-out, and session restoration to the React app, with accessible shadcn components for the auth UI.
- Add a single-user identity check in the Cloudflare Worker using verified Firebase ID tokens and an allowlisted UID stored as a Worker secret.
- Add a protected session endpoint and a reusable guard for future private `/api/*` routes. Keep existing public scaffold routes and health/status behavior accessible without sign-in.
- Define configuration and local development setup for Firebase client credentials, project ID, and the Worker allowlist secret.

## Capabilities

### New Capabilities

- `user-auth`: Google sign-in, session state, single-user authorization, and protected API access.

### Modified Capabilities

None. Existing public navigation, hosting, and health requirements remain valid.

## Impact

- `apps/web`: Firebase client initialization, auth state, sign-in UI, route guard for future planner pages, and shadcn component setup.
- `apps/api`: JWT verification with `jose`, allowlist enforcement, session endpoint, and reusable auth middleware.
- `packages/schemas`: response/error contracts; root configuration and setup documentation for Firebase and Worker environment values.
- Dependencies added through `pnpm add`; tests cover allowed, denied, missing, expired, and invalid credentials.
