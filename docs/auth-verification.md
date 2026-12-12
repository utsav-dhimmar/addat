# Auth verification record

Local checks on 2026-11-30:

- Signed RSA token fixtures exercised the Hono session route with a controlled JWKS: allowlisted UID returned 200, another UID returned 403, and absent or invalid tokens returned 401. The fixture tests also cover wrong project, signature, expiry, and missing Worker config.
- The Vite dev server at `127.0.0.1:5173` proxied `/api/health` to the local Worker with 200 JSON. `/planner` returned the SPA document. Without Firebase values or an allowlisted UID, `/api/auth/session` returned 503 JSON, as required by fail-closed behavior.
- The web tests verified the client sends a bearer token only in the request header and withholds planner content until the session response succeeds. Code review found no token logging or UI rendering.

Live Google account sign-in and a production Worker secret could not be checked because this workspace has no Firebase project configuration or owner UID. Follow [auth setup](auth-setup.md) to complete that environment-dependent check.

## Protected navigation and expiry (2026-12-12)

Memory-router tests verified one session check across Habits, Tags and Planner. Direct entry and link previews withheld feature requests until verification. Leaving for About or an unknown path cleared private data without Google sign-out. Back required another check for the same UID.

With controlled responses, a 401 during a habit correction or tag save returned to sign-in. A 403 on a cached catalog refresh or confirmed deletion showed denial and sign-out. Re-entry discarded drafts. Delayed deletion responses after failed sign-out could neither change the new catalog nor revoke access. Conflict and service errors retained editable values.
