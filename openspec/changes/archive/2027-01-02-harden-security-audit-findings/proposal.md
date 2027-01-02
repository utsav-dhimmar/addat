# Proposal

## Why

A security audit of the application reviewed all 20 source units and confirmed five low-severity findings and one primitive. None is exploitable on its own today, but each is cheap to close and two of them compound: the documentation page runs an unversioned third-party script on the origin that holds the owner's sign-in, and a session stolen that way outlives the owner's Sign out because Sign out revokes nothing the Worker checks. The rest are missing baseline controls: no HSTS, no anti-framing header, and a CI job that runs dependency code with an unrestricted token behind mutable action tags.

## What Changes

- Restrict the CI job token to `contents: read` and stop `actions/checkout` from storing it in the checkout. Pin the three third-party actions to full-length commit SHAs with the release in a comment, and let Dependabot open pull requests that update the pins.
- Pin the documentation page's Scalar script to one exact release (`@scalar/api-reference@1.89.0`, the release the unversioned URL serves today) instead of the unversioned jsDelivr URL.
- Send `Strict-Transport-Security` (one year, `includeSubDomains`) on every response the deployment produces: a first middleware in the Worker for `/api/*`, `/docs` and `/openapi.yaml`, and an `apps/web/public/_headers` file for the SPA served by static asset routing. The same file adds `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY` to the SPA.
- Add an owner-only `POST /api/auth/sign-out` that records the sign-out time in the owner's Firestore partition. The authorization gate rejects any owner token whose `auth_time` is not later than that time, so tokens minted from a refresh token copied before the sign-out are refused. The SPA calls it before its local sign-out and tells the owner when the revocation did not succeed.
- Send `Cache-Control: no-store` on both `/api/auth/*` responses, as the habit, tag and planner routes already do.

Not in this change: a broader Content-Security-Policy for the SPA (`script-src` and the like), revoking refresh tokens at Google through the Admin REST API, the `500` that `GET /api/week-info` returns for years before 1000 (a correctness bug, not a security one), and deploying or verifying the Firestore rules, which is an operator check.

## Capabilities

### New Capabilities

- `continuous-integration`: how the CI workflow must run, independent of what it verifies — a least-privilege job token and third-party actions pinned to a reviewed commit.

### Modified Capabilities

- `app-hosting`: adds a requirement for transport-security and anti-framing headers on every response the deployment produces.
- `api-documentation`: the reference page must load its script from one exact released version, and the published contract gains the sign-out operation.
- `user-auth`: Sign out also ends the owner's other sessions, a failed revocation is reported, protected operations reject tokens from before the latest sign-out, and session responses are not cacheable.

## Impact

Affected code: `.github/workflows/ci.yml` and a new `.github/dependabot.yml`; `apps/api/src/index.ts`, `apps/api/src/documentation/documentation-routes.ts`, the `apps/api/src/auth/` modules (a new sign-out route and storage helper, and the time floor in the owner gate); a new `apps/web/public/_headers`; `apps/web/src/features/auth/use-planner-auth.ts` and a new request function beside `session-query.ts`; the API, web and documentation tests; `docs/auth-setup.md` and `docs/api-reference.md`.

Behavior changes to plan for:

- Every protected request gains one Firestore document read for the sign-out check. The change measures the added latency with the existing benchmark harness before it is accepted.
- Sign out on one device ends the owner's sessions on every device. The owner signs in again to continue.
- A new document, `ownerSessions/{encodedOwnerUid}`, stores the latest sign-out time. No existing record changes and no migration is needed: a missing document means no sign-out has been recorded. The deny-all Firestore rules cover it.
- `POST /api/auth/sign-out` joins the OpenAPI contract, so the SPA and Worker ship together, as the hosting specification already requires.
- Both `/api/auth/*` operations fail with `503` when Firestore is unavailable, including session verification, which until now made no Firestore request.
- The SPA and Worker keep working when only one of them is updated: an old Worker answers the new SPA's sign-out request with `404`, which the SPA reports as a failed revocation.

No new npm dependency is introduced. The pinned Scalar release is loaded from jsDelivr at run time exactly as today; only the version becomes fixed.
