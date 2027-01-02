# Design

## Context

See proposal.md for why these changes are made. The approach is shaped by the current state below.

The Worker handles `/api/*`, `/docs` and `/openapi.yaml`; Workers Assets serves everything else with SPA fallback. No header middleware exists. The only header the API sets is `Cache-Control: no-store`, added by a small middleware ahead of the owner guard in the habit, tag and planner routers. Cloudflare applies an `_headers` file to static asset responses only and documents that it is not applied to responses the Worker generates, so headers need two halves.

Authorization is stateless. `requireOwner` runs in four routers, calls `authorizeOwner`, which verifies the bearer token and compares the UID with the allowlist, and stores the verified identity for the handler. Route factories accept an injected token verifier, which is how tests avoid the network. Nothing records that the owner signed out: the browser SDK's `signOut` only clears the local user, and an ID token minted from a refresh token keeps the original `auth_time`, so a copied refresh token keeps producing tokens the Worker accepts.

Firestore documents are string-only. Owner partitions follow `<collection>/{encodedOwnerUid}` (`habitTrackers`, `tagCatalogs`, `planners`), and the adapter already offers a batch read that reports missing documents and a read-modify-write transaction helper. Client rules deny all direct access.

The Scalar integration puts its `cdn` option verbatim into `<script src="…">` and offers no way to serve the script from the installed package. `bundle: false` selects the single-file script; the unversioned URL currently resolves to `@scalar/api-reference` 1.89.0 (npm `latest` on 2026-12-27).

The CI workflow has one job, runs on pushes to `main` and on pull requests, deploys nothing and holds no secret. The SPA has one request transport, sign-out lives in one hook, and the signed-out access state already carries an optional message.

## Goals / Non-Goals

**Goals:**

- Close each confirmed finding at the point the audit named, with the smallest change that is testable without network access.
- Keep "authorized" meaning the same on every protected operation, session verification included.
- Preserve the existing fail-closed behaviour and the rule that a missing, invalid or non-owner credential is refused before any Firestore access.

**Non-Goals:**

- A general `Content-Security-Policy` for the SPA. Only the `frame-ancestors` directive is added.
- Revoking refresh tokens at Google, or revocation accurate to less than a second.
- Hiding the added sign-out read behind a cache. It is measured first (see Risks).
- Changing asset-first hosting or adding a Worker invocation to static asset requests.

## Decisions

| #   | Decision                                                                                                                                                                                                                                                                                                                                    | Alternatives considered and trade-off                                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Set `permissions: contents: read` at workflow level and `persist-credentials: false` on the checkout step.                                                                                                                                                                                                                                  | The repository's default workflow permission is a setting outside the repository that does not travel with clones. No later step uses the stored credential, so keeping it buys nothing. Job-level scope is equivalent for one job.                                                            |
| 2   | Reference each of the three actions by full-length commit SHA with the release in a trailing comment, and add a Dependabot configuration for the `github-actions` ecosystem that opens weekly update pull requests.                                                                                                                         | Mutable major tags are the finding. Pins without an updater go stale silently. Renovate would add a second app for one ecosystem. The pins are resolved from the tags' targets on the day of implementation.                                                                                   |
| 3   | Pin `cdn` to `https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0` and keep `bundle: false`. Pin the release the unversioned URL serves today, so what runs does not change, only the fact that it stops following later releases.                                                                                                    | `bundle: true` loads an ESM build from its own unversioned URL. Serving the installed bundle from the Worker would exceed the Free-tier script size, and serving it as an asset would publish it outside the documentation gate. Adding an integrity attribute means rewriting generated HTML. |
| 4   | Send the same three headers from two places: a first middleware in the Worker for every Worker response, and `apps/web/public/_headers` for asset responses. The headers are `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`. No `preload`. | Routing every request through the Worker changes the hosting model and adds an invocation per asset. Hono's `secureHeaders` also sets headers the specifications do not ask for. `preload` is close to irreversible.                                                                           |
| 5   | Store the latest sign-out in a new top-level document `ownerSessions/{encodedOwnerUid}` with one string field, `signOutAt`, holding epoch seconds. Write it with the existing transaction helper as the maximum of the stored and the current second.                                                                                       | Reusing a planner or habit document couples authorization to a feature. A KV namespace or Durable Object adds a binding for one value. A numeric field does not fit the string-only storage format.                                                                                            |
| 6   | Apply the sign-out check inside `authorizeOwner` through an injected reader, after the signature and UID checks. A token at or before the recorded time is refused as `401`; a reader failure fails closed with `503`. Every protected request reads the document, with no cache.                                                           | Checking only session verification leaves data routes open to a stolen token. A short-lived cache delays revocation and would change the specified behaviour. Google's Admin REST API needs another OAuth scope and cannot be tested offline.                                                  |
| 7   | Reject when `auth_time` is at or before the recorded second, and record the Worker's clock at the sign-out request.                                                                                                                                                                                                                         | A strict comparison leaves a session created in the same second alive. Recording the presented token's `auth_time` fails because a stolen copy of the same session shares it. Clock skew can refuse one later sign-in, which heals at the next.                                                |
| 8   | In the SPA, call the sign-out operation first with a five-second timeout, then sign out locally whatever the outcome. When the call fails, show the signed-out state with a notice that other sessions may remain signed in.                                                                                                                | Refusing to sign out locally on failure leaves a shared device signed in. Signing out locally first destroys the token the call needs.                                                                                                                                                         |
| 9   | Add `Cache-Control: no-store` to both `/api/auth/*` operations with the middleware pattern the tag router already uses.                                                                                                                                                                                                                     | Setting the header per handler would miss the `401`, `403` and `503` responses.                                                                                                                                                                                                                |

### Sign-out floor

`POST /api/auth/sign-out` sits behind the owner guard. Its handler opens Firestore, reads the owner's `ownerSessions` document, writes `signOutAt` as the greater of the stored value and the current second, and returns an empty `204`. The read-modify-write uses `runFirestoreTransaction`, so two devices signing out together cannot move the time backwards.

The owner guard gains a second injected dependency beside the token verifier: a function that returns the owner's recorded sign-out second, or nothing when no sign-out was recorded. `authorizeOwner` verifies the token and the UID first, then calls the reader, then refuses the token when its `auth_time` is at or before the returned second. The order keeps a missing, invalid or non-owner credential from reaching Firestore, as the hosting specification requires. The middleware maps the refusal to the existing `401` response and a reader failure to the existing `503` "authentication unavailable" response.

The default reader is the real one, so a router mounted without injection is secure by default. The four route factories take the reader as an optional parameter and pass it to the guard, and the test fixtures pass a reader that reports no sign-out.

### Headers

The Worker middleware is registered first and sets the headers after `await next()`, so the JSON `404` of an unknown API path and the `500` of an unhandled error carry them too. Tests cover both.

The `_headers` file uses one `/*` rule, so the entry document, deep links served by SPA fallback and hashed assets all match. Cloudflare does not serve the file itself. Vite copies it from `public/` into the build output; the Vite dev server serves it as an ordinary static file, which is harmless.

### Latency of the sign-out read

Every protected request gains one Firestore document read after the token check and before the handler. The change measures warm p50 and p95 of the Planner Week, Habits Today, Planner Year and habit-entry save requests before and after, with the existing benchmark harness and the same fixture, and records the result in the change. No cache is added in this change.

## Risks / Trade-offs

- HSTS is sticky for a year once a browser has seen it → it is intended for an HTTPS-only host; `preload` is not requested, so a short `max-age` retires it if the host ever needs plain HTTP.
- Cloudflare's documentation does not say whether `_headers` reaches documents served by SPA fallback → verify locally with the production Wrangler configuration and on the deployed host for `/` and a deep link. If the fallback response lacks the headers, route document navigations through the Worker as a follow-up.
- One added read per protected request adds latency → measure it (above). If warm p95 worsens by more than the earlier latency change accepted (10% or 20 ms), record it and decide on a follow-up with a bounded cache, which needs a specification change to allow a short delay.
- Session verification now depends on Firestore → when storage is down the SPA shows its existing "Could not verify your session" state instead of passing verification and failing each data request. No data is exposed either way.
- A sign-in in the same second as a sign-out, or under clock skew, is refused once → the SPA already shows "Your session expired. Sign in again." and the next sign-in succeeds.
- Sign out now ends the owner's sessions on every device → other devices must sign in again. This is the intended behaviour and is documented in the setup guide.
- The SPA and Worker ship together → an old Worker answers the new SPA's sign-out call with `404`, which the SPA reports as a failed revocation; an old SPA simply does not revoke.
- Dependabot pull requests add review traffic → weekly, and each runs the normal CI job with the restricted token.
- The pinned Scalar release no longer receives fixes by itself → upgrade it deliberately together with the integration and check that `/docs` renders, as documented in the API reference guide. The release still runs with the authority of the origin it is opened on; keep documentation disabled on any origin where the owner signs in, and do not open `/docs` there.

## Migration Plan

Build and deploy the SPA and Worker together with `pnpm deploy`. No existing record changes, no index is needed and `ownerSessions` documents are ignored by the previous Worker, so a rollback is a redeploy of the previous build and the documents can stay. After deploying, check that `/`, a deep link, a hashed asset, `/api/health` and an unknown `/api/*` path all carry `Strict-Transport-Security`, and that the SPA document forbids framing. Then sign in, sign out, and confirm the same browser cannot read planner data with its previous token and that signing in again works.
