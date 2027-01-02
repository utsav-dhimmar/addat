# Cloudflare Workers and Firestore deployment guide

This guide deploys Addat entirely on free tiers:

- **Cloudflare Workers Free** serves the Hono API (`/api/*`) and the built Vite SPA
  (Workers Assets) from one Worker, so there is no CORS setup and no separate frontend host.
- **Cloud Firestore Spark** stores owner data and sessions.
- **Firebase Authentication** (Google Sign-In, allowlisted to one UID) issues ID tokens.
  The Worker verifies them with `jose` against Google's public keys; no `firebase-admin`
  is used.

Everything below is a one-time setup followed by automatic deploys on pushes to `main` through
Cloudflare Workers Builds (with manual `pnpm deploy` available as a fallback).

## 1. Prerequisites

- Node.js 22+ and pnpm 10+ (Corepack: `corepack enable`).
- A Cloudflare account on the **Workers Free** plan.
- A Google account for Firebase. Keep the Firebase project on the **Spark** plan; do not
  attach a billing account or upgrade to Blaze.
- Repository dependencies installed: `pnpm install`.
- Wrangler authenticated once:

```bash
pnpm --filter @repo/api exec wrangler login
```

## 2. Set up Firebase

### 2.1 Create the project, Firestore database, and rules

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
   Google Analytics is optional.
2. Open **Build → Firestore Database → Create database**.
   - Use **Native mode** (not Datastore mode).
   - Start in **production mode**.
   - Pick a location such as `asia-south1` and keep it. The location cannot be changed later.
3. Deploy the repository's deny-all client rules (`firestore.rules`). The Worker reads and
   writes with a service account, which bypasses security rules; browsers get no direct
   Firestore access.

```bash
pnpm dlx firebase-tools login
pnpm dlx firebase-tools deploy --only firestore:rules --project <firebase-project-id>
```

You can alternatively paste `firestore.rules` into the Firestore **Rules** tab and publish.

### 2.2 Enable Google Sign-In

1. Open **Build → Authentication → Get started**.
2. Enable the **Google** provider and choose a project support email.
3. Leave the default authorized domains for now; add the deployed Worker hostname in
   [step 6.1](#61-authorize-the-deployed-domain).

### 2.3 Register the web app and copy public settings

1. In **Project settings → General**, add a web app (`</>`).
2. Copy these four public values into the repository-root `.env` (the file is gitignored)
   for the `VITE_` variables:

```dotenv
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project-id>
VITE_FIREBASE_APP_ID=...
```

These values are bundled into the browser. They are not secrets. The Worker's
`FIREBASE_PROJECT_ID` must equal `VITE_FIREBASE_PROJECT_ID`.

### 2.4 Create the Firestore service account

1. Open [Google Cloud Console → IAM & Admin → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts)
   for the same project.
2. Create a dedicated service account (for example `addat-firestore`) and grant it the
   **Cloud Datastore User** role (`roles/datastore.user`).
3. Open the account → **Keys → Add key → Create new key → JSON**. Download the JSON file.
4. Keep the file out of Git. The Worker needs two fields from it:
   - `client_email` → Worker secret `FIRESTORE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → Worker secret `FIRESTORE_PRIVATE_KEY`
5. Delete the downloaded JSON file after saving the secrets in [step 4](#4-store-worker-secrets)
   (or keep it only in a password manager for key rotation).

## 3. Configure the production Worker

### 3.1 Worker variables

Edit the root `wrangler.jsonc` and add the project-specific non-secret variables:

```jsonc
"vars": {
  "APP_ENV": "production",
  "API_DOCS_ENABLED": "false",
  "FIREBASE_PROJECT_ID": "<firebase-project-id>",
  "OWNER_TIME_ZONE": "Asia/Kolkata",
},
```

- `APP_ENV=production` with `API_DOCS_ENABLED=false` keeps `/docs` and `/openapi.yaml`
  returning 404 in production.
- `OWNER_TIME_ZONE` must be the owner's valid IANA time zone (for example `Asia/Kolkata`
  or `America/New_York`). Habit endpoints return 503 if it is missing or invalid. Keep it
  consistent for the lifetime of the tracker.
- `name` (`addat`) determines the `workers.dev` hostname; change it if
  `addat.<your-subdomain>.workers.dev` is taken.
- Leave `assets` and `main` as they are: the Worker serves the API and the SPA from one
  origin with SPA fallback.

### 3.2 Optional custom domain

To serve the app from your own hostname on the free plan, add a Workers custom domain
route (requires the domain's DNS to be managed on the same Cloudflare account):

```jsonc
"routes": [{ "pattern": "habits.example.com", "custom_domain": true }],
```

Add that hostname to Firebase Auth authorized domains as well. For a first deployment,
the `workers.dev` URL is enough; you can add the custom domain later.

## 4. Store Worker secrets

Never put secrets in `wrangler.jsonc`, `.env.example`, or Git. Set them on the Worker once;
they persist across code deploys. You can add them in the Cloudflare dashboard under
**Settings → Variables and Secrets** (type **Secret**), or with the commands below. The
Worker must exist before either works, so if you have not created it yet, connect it in
section 5 first; runtime secrets are not needed to build and deploy.

```bash
pnpm --filter @repo/api exec wrangler secret put ALLOWED_FIREBASE_UID
pnpm --filter @repo/api exec wrangler secret put FIRESTORE_SERVICE_ACCOUNT_EMAIL
pnpm --filter @repo/api exec wrangler secret put FIRESTORE_PRIVATE_KEY
```

- `ALLOWED_FIREBASE_UID`: the owner's Firebase UID. You can set it now with a known UID, or
  run the first deploy first and follow [step 6.2](#62-allowlist-the-owner-uid). The API
  fails closed (503/403) until it is set.
- `FIRESTORE_SERVICE_ACCOUNT_EMAIL`: `client_email` from the service account JSON.
- `FIRESTORE_PRIVATE_KEY`: `private_key` from the service account JSON. Paste the full PEM,
  including the `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----` lines. The
  Worker also accepts a PEM with literal `\n` escapes, so pasting the raw JSON field value
  works too.

On PowerShell, extract the key from the downloaded JSON directly to avoid shell escaping
issues:

```powershell
$key = Get-Content path\to\service-account.json | ConvertFrom-Json
$key.private_key | pnpm --filter @repo/api exec wrangler secret put FIRESTORE_PRIVATE_KEY
$key.client_email | pnpm --filter @repo/api exec wrangler secret put FIRESTORE_SERVICE_ACCOUNT_EMAIL
```

Verify only the secret names are listed (values are write-only):

```bash
pnpm --filter @repo/api exec wrangler secret list
```

## 5. Deploy with Cloudflare Workers Builds

Cloudflare Workers Builds connects the Worker directly to the GitHub repository and builds
and deploys on every push to `main`. Build logs, deployment history, and rollbacks are all
in the Cloudflare dashboard. No GitHub Actions deployment secrets are required; the existing
`.github/workflows/ci.yml` keeps verifying pull requests and `main` with lint, typecheck,
tests, route checks, and OpenAPI validation, but it does not deploy.

### 5.1 Before connecting the repository

1. Complete sections 2–3: Firebase and the `wrangler.jsonc` variables. Have the service
   account `client_email` and `private_key` ready for section 4; you will store them once the
   Worker exists.
2. Commit and push the repository to GitHub with `main` as the production branch.
3. The Worker name in the Cloudflare dashboard must match `name` in `wrangler.jsonc`
   (`addat`). If you choose a different dashboard name, change `name` in `wrangler.jsonc`
   and commit it before connecting.

### 5.2 Connect the Worker

1. In the Cloudflare dashboard, open **Workers & Pages → Create application → GitHub**
   (the dashboard may label it **Connect to Git**) and authorize access to the Addat
   repository.
2. Configure the build:

   | Setting           | Value                       | Why                                                                          |
   | ----------------- | --------------------------- | ---------------------------------------------------------------------------- |
   | Worker name       | `addat`                     | Must match `name` in `wrangler.jsonc` or the build fails                     |
   | Production branch | `main`                      | Pushes to `main` trigger production builds                                   |
   | Root directory    | leave blank (`/`)           | `wrangler.jsonc` and the root `package.json` are in the repository root      |
   | Build command     | `pnpm build`                | Runs Turborepo build: SPA into `apps/web/dist` and the Worker dry-run bundle |
   | Deploy command    | `pnpm exec wrangler deploy` | Uses the repository's pinned Wrangler and resolves the root `wrangler.jsonc` |

3. Add build-time variables under **Settings → Build → Build variables and secrets**:

   | Name                        | Type | Value                                                                        |
   | --------------------------- | ---- | ---------------------------------------------------------------------------- |
   | `NODE_VERSION`              | Text | `22` (matches CI; optional, the build image default Node version also works) |
   | `VITE_FIREBASE_API_KEY`     | Text | Web app API key from Firebase                                                |
   | `VITE_FIREBASE_AUTH_DOMAIN` | Text | `<project-id>.firebaseapp.com`                                               |
   | `VITE_FIREBASE_PROJECT_ID`  | Text | `<project-id>`; must match the Worker `vars.FIREBASE_PROJECT_ID`             |
   | `VITE_FIREBASE_APP_ID`      | Text | Web app ID from Firebase                                                     |

   These four `VITE_FIREBASE_*` values are public and are compiled into the SPA at build
   time. They are build variables only, not Worker runtime bindings. Do not put Worker
   runtime secrets (`ALLOWED_FIREBASE_UID`, `FIRESTORE_SERVICE_ACCOUNT_EMAIL`,
   `FIRESTORE_PRIVATE_KEY`) here; they belong in the Worker's runtime secrets.

4. Keep **Preview builds** disabled. This single-user app uses one production Firebase
   project; a preview branch needs separate preview bindings and a separate Firebase project
   before it is safe to enable.

5. Select **Save and deploy**. Workers Builds installs dependencies automatically using the
   `packageManager` field (`pnpm@10.33.4`), then runs the build command and deploy command.
   Do not add `pnpm install` to the build command.
6. Once the Worker exists, add the runtime secrets from section 4 under **Settings →
   Variables and Secrets** (or with the `wrangler secret put` commands). The build itself
   does not need them, but the API will return 503 until they are set.

The first build prints the public URL, normally:

```text
https://addat.<your-subdomain>.workers.dev
```

If the `workers.dev` route is not enabled, open **Cloudflare dashboard → Workers & Pages →
addat → Settings → Domains & Routes** and enable it. If Cloudflare asks you to choose a
workers.dev subdomain, do so once for the account.

### 5.3 Ongoing releases

- Merge or push to `main`: Workers Builds automatically builds and promotes a new version.
- Pull requests: only the GitHub Actions CI workflow runs; nothing deploys until merge.
- To redeploy without a code change (for example after changing a build variable), use
  **Deployments → Retry build** or run an empty commit.
- Build history and logs are kept for 90 days under the Worker's **Deployments** tab.
- Roll back from the dashboard under **Deployments / Version History**, or with
  `pnpm --filter @repo/api exec wrangler rollback` from an authenticated machine.

### 5.4 Manual deploy fallback

A locally populated gitignored root `.env` is enough for a manual deploy from your machine.
For another shell, export the four public build values first:

```powershell
$env:VITE_FIREBASE_API_KEY="..."
$env:VITE_FIREBASE_AUTH_DOMAIN="<project-id>.firebaseapp.com"
$env:VITE_FIREBASE_PROJECT_ID="<project-id>"
$env:VITE_FIREBASE_APP_ID="..."
pnpm deploy
```

```bash
export VITE_FIREBASE_API_KEY="..."
export VITE_FIREBASE_AUTH_DOMAIN="<project-id>.firebaseapp.com"
export VITE_FIREBASE_PROJECT_ID="<project-id>"
export VITE_FIREBASE_APP_ID="..."
pnpm deploy
```

`pnpm deploy` runs `turbo run build` and then `wrangler deploy`. Before the first manual
deploy, run the quality gates:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm format:check
pnpm --filter @repo/api validate:openapi
```

Optional bundle check before uploading:

```bash
pnpm --filter @repo/api exec wrangler deploy --dry-run --outdir dist
```

## 6. Finish post-deploy configuration

### 6.1 Authorize the deployed domain

In Firebase console → **Authentication → Settings → Authorized domains**, add the exact
deployed hostname (for example `addat.<your-subdomain>.workers.dev`) or your custom domain.
Without this, Google Sign-In popup fails with `auth/unauthorized-domain`.

### 6.2 Allowlist the owner UID

1. Open `https://addat.<your-subdomain>.workers.dev/planner` and sign in with Google.
   The first sign-in may be refused by the API (403 until the allowlist matches, or 503 if
   secrets are missing), but the Google account is now created under
   **Authentication → Users**.
2. Copy that user's **UID** (not the email address).
3. Store it as a Worker secret:

```bash
pnpm --filter @repo/api exec wrangler secret put ALLOWED_FIREBASE_UID
```

4. Sign out and sign in again on `/planner` (or reload after a few seconds). Only the
   allowlisted UID gets access; any other Google account is rejected with 403.

### 6.3 Smoke test

- `GET /api/health` returns `{ "status": "ok", ... }`.
- `GET /api/week-info?date=2027-01-02` returns ISO week data.
- `/docs` and `/openapi.yaml` return 404 (production docs are disabled).
- Sign in on `/planner`, then create a tag, a habit, a weekly task, and a yearly milestone.
  Reload the page and confirm the data persists.
- Sign out and verify another signed-in device is asked to sign in again.
- In Firestore, confirm documents appear under the owner-scoped collections and
  `ownerSessions` (owner data lives under encoded-UID paths; never edit it by hand unless
  intentionally resetting).

If something fails, inspect live Worker logs in another terminal:

```bash
pnpm --filter @repo/api exec wrangler tail
```

## 7. Free-tier fit

Approximate free allowances at the time of writing (check the Cloudflare and Firebase
dashboards for current limits):

| Service         | Free allowance                                                                    | Why it is enough here                                        |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Workers         | 100,000 requests/day, 10 ms CPU per invocation, 50 subrequests, 3 MB compressed   | Single user; static assets are served by Workers Assets      |
| Workers Assets  | Static asset requests are free and do not count against Worker request limits     | SPA bundle, fonts, icons                                     |
| Workers Builds  | 3,000 build minutes/month, 1 concurrent build, 20-minute timeout, 90-day logs     | One build per push to `main`; this build takes a few minutes |
| Firestore Spark | 1 GiB stored, 50k reads/day, 20k writes/day, 20k deletes/day, 10 GiB egress/month | One owner's habits, planner, milestones, tags, and sessions  |
| Firebase Auth   | Google Sign-In provider and generous monthly active user quota                    | One allowlisted user                                         |

Notes:

- Workers Free counts only Worker invocations (`/api/*`, `/docs`, `/openapi.yaml`); asset
  requests are free. The SPA is a single user, so daily gaps between requests keep usage
  negligible.
- The 10 ms CPU limit applies to CPU time, not waiting on network calls to Firestore or
  Google. The first request in a fresh Worker isolate does extra crypto/network work
  (Google OAuth token exchange and key fetches) and is slower; the Firestore service-account
  token is cached per isolate.
- Keep the Firebase project on Spark. Upgrading to Blaze adds billing; it is not required
  for this app, service-account credentials, or Firestore REST access.
- Firestore daily Spark quotas reset daily. A single user writing a few dozen documents a
  day is far below them.

## 8. Updating, rollback, and rotation

- **New release:** push or merge to `main`; Cloudflare Workers Builds builds and deploys
  automatically. Manual fallback: `pnpm deploy` from an authenticated machine.
- **Build variables:** changing `VITE_FIREBASE_*` in the Cloudflare dashboard does not
  update the live SPA until a new build runs. Trigger **Deployments → Retry build** (or push
  a commit) so the new values are baked into `apps/web/dist`.
- **Cloudflare runtime variables:** changing `vars` in `wrangler.jsonc` takes effect on the
  next build/deploy.
- **Worker secrets:** set them in the Cloudflare dashboard under **Settings → Variables and
  Secrets** (type Secret), or use `wrangler secret put <NAME>`. They update the deployed
  Worker immediately and persist across future builds and deploys. `wrangler secret delete
  <NAME>` removes one.
- **Rollback:** pick a previous version in the Cloudflare dashboard under **Deployments /
  Version History**, or run `pnpm --filter @repo/api exec wrangler rollback` from an
  authenticated machine.
- **Service account key rotation:** create a new JSON key for the same service account, run
  `wrangler secret put FIRESTORE_PRIVATE_KEY` with the new PEM, verify the app can load and
  save data, then delete the old key in Google Cloud. Repeat for the email only if the
  service account changes.
- **Owner UID change:** update `ALLOWED_FIREBASE_UID` with `wrangler secret put`, then have
  the owner sign out and sign in again.

## 9. Troubleshooting

| Symptom                                              | Likely cause and fix                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workers Builds fails with a Worker name mismatch     | The Worker name in the Cloudflare dashboard must equal `name` in `wrangler.jsonc` (`addat`). Rename the Worker or update `wrangler.jsonc` and rebuild.                                |
| Workers Builds cannot find `wrangler.jsonc`          | Set the Workers Builds **Root directory** to the repository root (blank or `/`), and keep the deploy command `pnpm exec wrangler deploy`.                                             |
| Workers Builds installs dependencies slowly or fails | Let Workers Builds run the automatic `pnpm install` (driven by `packageManager` in root `package.json`); do not add `pnpm install` to the build command. Check the build log.         |
| Sign-in popup fails with `auth/unauthorized-domain`  | Add the exact deployed hostname to Firebase **Authentication → Settings → Authorized domains**.                                                                                       |
| UI shows "Firebase client configuration is missing"  | `VITE_FIREBASE_*` were absent when the SPA was built. Add them under Cloudflare **Settings → Build → Build variables and secrets**, then trigger a new build (Retry build).           |
| `/planner` shows "Authentication unavailable" (503)  | `FIREBASE_PROJECT_ID`, `ALLOWED_FIREBASE_UID`, or a Firestore secret is missing on the deployed Worker. Check Worker **Settings → Variables and Secrets**, or `wrangler secret list`. |
| Session returns 403                                  | The signed-in account's UID does not match `ALLOWED_FIREBASE_UID`. Copy the UID from Firebase Auth Users and update the Worker secret.                                                |
| Session returns 401 after signing in                 | The ID token is expired or signed out; sign in again. Verify client and Worker project IDs match.                                                                                     |
| API returns 503 "Habit calendar unavailable"         | `OWNER_TIME_ZONE` is missing or not a valid IANA time zone in `wrangler.jsonc` `vars`; commit and redeploy.                                                                           |
| Firestore reads/writes fail with 500/503             | Service account lacks **Cloud Datastore User** on the same project, Firestore database is not created, or `FIRESTORE_PRIVATE_KEY` is mangled. Re-set the secret.                      |
| `/docs` is visible in production                     | Ensure `APP_ENV=production` and `API_DOCS_ENABLED=false` in `wrangler.jsonc` `vars`; production always hides docs.                                                                    |
| Deep link returns 404                                | Build the SPA before deploying (`pnpm build` does) and keep the `assets` block in `wrangler.jsonc` unchanged.                                                                         |
| `wrangler deploy` fails with an auth error           | Run `wrangler login`, or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` for manual/non-interactive deploys.                                                                   |
| First request after idle is slow                     | Expected cold start plus per-isolate Google OAuth token exchange; subsequent requests reuse the cached credential.                                                                    |
