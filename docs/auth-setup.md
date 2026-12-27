# Google sign-in setup

1. Create a Firebase project and register a web app. In Firebase Authentication, enable the Google provider. Add the local host and deployed app host to Authentication's authorized domains.
2. Copy the repository-root `.env.example` to `.env` if you have no root `.env` yet. Fill in the four public Firebase web settings from Firebase project settings. These are the Firebase values bundled into the browser.
3. In the same root `.env`, set the Worker's `FIREBASE_PROJECT_ID` to match `VITE_FIREBASE_PROJECT_ID` and set `ALLOWED_FIREBASE_UID` to the owner's Firebase UID. The root file is ignored by Git. For an existing setup, move values from `apps/web/.env.local` and any local Wrangler `.dev.vars` into the root `.env`, keeping a private copy until you have verified the migration.
4. Find the owner's Firebase UID in Firebase Authentication's Users list after the first Google sign-in. Until the UID is configured, the session endpoint fails closed; the sign-in screen can still render. Use the UID, not an email address, for the allowlist.
5. Run `pnpm dev`, open the Vite URL, then visit `/planner`. Sign in with Google. The app sends the Firebase ID token to `GET /api/auth/session`; only the allowlisted UID receives the planner landing screen. `/`, `/about`, `/status`, `/api/health`, and `/api/week-info` remain public.

The client and Worker project IDs must match. If a user is recreated and gets a new UID, update the Worker secret. Firebase ID token verification uses the project's public signing keys.

For a production web build, supply the four public Firebase settings as build environment variables. They take precedence over local dotenv values. Configure `FIREBASE_PROJECT_ID` as a deployed Worker variable in Cloudflare and set the owner binding with `pnpm --filter @repo/api exec wrangler secret put ALLOWED_FIREBASE_UID`.

## Sign out

Sign out ends the owner's session on every device. The next protected request
on another device returns HTTP 401 and the app shows “Your session expired.
Sign in again.” Sign in with Google on any device you want to keep using.

If the server cannot confirm sign-out within five seconds, the app still
signs out on the current device and shows “You signed out on this device.
Other sessions may still be signed in.” To end those sessions, sign in
again once service is restored and choose **Sign out**.

## Habit calendar

Set `OWNER_TIME_ZONE` in the root `.env` for local tracking and in the deployed environment's Wrangler `vars` for production. Use the owner's IANA timezone, such as `Asia/Kolkata` or `America/New_York`. Restart the local Worker after changing the setting. Habit requests use this timezone to decide which calendar date is today and return HTTP 503 when it is missing or invalid. Keep the timezone consistent across deployments for the same tracker.

Habit data uses the same Worker-only Firestore service account bindings as Tags. Use a dedicated Firebase project and its own Firebase configuration and service account when verifying persistence outside production.
