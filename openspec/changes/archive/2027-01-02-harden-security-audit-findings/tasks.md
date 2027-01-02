# Tasks

## 1. Restrict the CI job

- [x] 1.1 Add `permissions: contents: read` at workflow level and `persist-credentials: false` on the checkout step in `.github/workflows/ci.yml`. Verify every step still passes in the pull request run for this change, including the pnpm cache and the final `git diff --exit-code`.
- [x] 1.2 Resolve the commit that the `v4` tag of `actions/checkout`, `pnpm/action-setup` and `actions/setup-node` points to on the day of implementation, and reference each by full-length SHA with the release in a trailing comment. Verify no `uses:` line in the workflow ends in a tag and the pull request run is green.
- [x] 1.3 Add `.github/dependabot.yml` for the `github-actions` ecosystem, targeting `main` on a weekly schedule with updates grouped into one pull request per run. Verify the file parses as YAML and GitHub's Dependency graph page shows the Dependabot configuration without an error.

## 2. Pin the documentation script

- [x] 2.1 Set the `cdn` option in `apps/api/src/documentation/documentation-routes.ts` to `https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0` with a comment naming the release and the upgrade rule. In `apps/api/tests/documentation.test.ts`, assert that the HTML of `/docs` contains that versioned script URL and no `@scalar/api-reference` script URL without a version. Verify with `pnpm --filter @repo/api validate:openapi`.
- [x] 2.2 Enable documentation locally and open `/docs` in a browser. Verify the reference renders and loads the same-origin `/openapi.yaml`, then record the pin and the upgrade rule (re-pin together with `@scalar/hono-api-reference` and check the page renders) in `docs/api-reference.md`.

## 3. Transport security and framing headers

- [x] 3.1 Register a first middleware in `apps/api/src/index.ts` that sets `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` after `await next()`. Add tests in `apps/api/tests/index.test.ts` and `apps/api/tests/documentation.test.ts` that a health response, an unknown `/api/*` `404`, an unhandled `500` and the enabled `/docs` page each carry all three headers.
- [x] 3.2 Create `apps/web/public/_headers` with one `/*` rule carrying the same three headers. Verify `pnpm --filter @repo/web build` emits `dist/_headers` and `_headers` is not ignored by the build. Then start the Worker with the production configuration (`wrangler dev --cwd ../.. --config wrangler.jsonc` from `apps/api`) and verify with `curl -I` that `/`, a deep link such as `/planner` and a hashed asset under `/assets/` each carry `Strict-Transport-Security` and the two documents also forbid framing. Record whether the deep link served by SPA fallback carries the headers; if it does not, stop and raise it, because the fallback in the design changes the routing.

## 4. Sign-out floor on the API

- [x] 4.1 Add a storage helper for `ownerSessions/{encodedOwnerUid}` with a read that returns the recorded `signOutAt` seconds or nothing when the document is missing, and a write that stores the greater of the recorded and the given second through `runFirestoreTransaction`. A field that is not a non-negative integer fails the read. Cover both with `apps/api/tests/memory-firestore.ts`: missing document, a stored value, a lower and a higher given second, and a malformed field.
- [x] 4.2 Extend `authorizeOwner` in `apps/api/src/auth/owner-service.ts` with an injected sign-out reader, called after the signature and UID checks, and refuse a token whose `auth_time` is at or before the recorded second. Make `requireOwner` map that refusal to the existing `401` and a reader failure to `503`, and give the four route factories an optional reader that defaults to the real one. In `apps/api/tests/auth.test.ts`, verify a token from before a recorded sign-out receives `401`, one from after it proceeds, a reader failure returns `503`, and a missing, invalid or non-owner token never calls the reader. Update the fixtures in `apps/api/tests/tags.test.ts`, `habits.test.ts` and `planner.test.ts` to pass a reader that reports no sign-out, and verify `pnpm --filter @repo/api test` passes.
- [x] 4.3 Add `POST /api/auth/sign-out` behind the owner guard: it records the current second for the verified user and returns `204`, and returns `503` when storage is unavailable. Add `Cache-Control: no-store` to every `/api/auth/*` response with the middleware pattern of the tag router. In `apps/api/tests/auth.test.ts`, verify a recorded sign-out returns `204` with `no-store` and the same token then receives `401` on session verification, a missing or invalid token receives `401` and another UID `403` with nothing recorded, a storage failure returns `503`, and `GET /api/auth/session` carries `no-store` with `200`, `401`, `403` and `503`. Add the operation to the inventory in `apps/api/tests/documentation.test.ts` and verify `pnpm --filter @repo/api validate:openapi` passes.
- [x] 4.4 Describe the sign-out operation and the `ownerSessions` record in `docs/api-reference.md`, including that Sign out ends every device's session and that other devices must sign in again. Verify the documented request and responses match the generated contract.

## 5. Sign-out in the SPA

- [x] 5.1 Add `apps/web/src/features/auth/sign-out.ts` with a function that calls `POST /api/auth/sign-out` through the shared transport with a fresh token, an empty response and a five-second timeout. In `use-planner-auth.ts`, call it before the local sign-out, sign out locally whatever it returns, and show the signed-out state with a notice that other sessions may remain signed in when the call fails. Verify in `apps/web/tests/access-gate.test.tsx` that the call carries the token and precedes the local sign-out, that a failed call still signs out locally and shows the notice, and that a failed local sign-out after a successful call keeps the existing retry message. Add the module to the mocks of every test file that signs out and verify `pnpm --filter @repo/web test` passes.
- [x] 5.2 Add a sign-out section to `docs/auth-setup.md` that explains the end of other sessions, the message other devices see and the recovery when the revocation could not be recorded. Verify the section matches the behaviour covered in 5.1.

## 6. Measure and verify

- [x] 6.1 With the existing harness in `apps/api/bench` and one fixture, measure warm p50 and p95 of Planner Week, Habits Today, Planner Year and a habit-entry save before and after this change. Record the sample counts and both results in the change, and state whether warm p95 worsened by more than 10% or 20 ms, which decides whether a bounded cache is proposed as a follow-up.
- [x] 6.2 Run `pnpm turbo run lint typecheck test build`, `pnpm turbo run check:routes` and `pnpm --filter @repo/api validate:openapi` and confirm they pass. Review the diff for the authorization order (signature, UID, then the sign-out read), for logged tokens or sign-out values, and confirm no secret or owner UID entered a committed file.

## Workflow follow-up

- Deploy the SPA and Worker together with `pnpm deploy`. Then confirm that `/`, a deep link, a hashed asset, `/api/health` and an unknown `/api/*` path carry `Strict-Transport-Security`, and that the SPA document forbids framing.
- Sign in on two browsers, sign out on one, and confirm the other cannot read planner data with its previous token and must sign in again.
- Check the two settings the audit could not read: the repository's default workflow permissions and the rules deployed in the Firebase project.
- Read `THREAT-MODEL.md` and apply the corrections from the audit before committing it.
- Archive the change after the project's review requirements are satisfied, and verify the archived result.

## Local verification

- The CI and Dependabot files parsed as YAML. The three action pins matched the upstream `v4` targets. CI run 52148778775 on `658ecbf` (pull request #10) completed with every step successful, including the pnpm cache step and the final `git diff --exit-code`. Dependabot opened pull request #11 from the new configuration one minute after the merge, bumping the three pins to commit SHAs with release comments. The GitHub Dependency graph page itself was not viewed.
- Chrome rendered the Scalar 1.89.0 reference and loaded the same-origin `/openapi.yaml` with HTTP 200.
- Wrangler 4.169.1, using the production configuration and the built SPA, returned the required HSTS and framing headers on `/`, `/planner`, and a hashed JavaScript asset. The `/planner` SPA fallback also carried the headers with browser navigation request headers. The Worker returned all three headers on API 200 and 404 responses.

### Warm Firestore latency

On 2026-12-27, the existing API benchmark harness ran both revisions in a
shared local Wrangler process against one disposable fixture in the configured
Firebase project. The baseline was `2206532`. Each block collected 50 warm
requests per operation per revision. The first block ran the baseline first,
and the second ran the candidate first. All 100 warm requests per operation per
revision returned HTTP 200. Times are in milliseconds, using nearest-rank
percentiles.

| Operation        | Before p50 / p95 | After p50 / p95 |         p95 change | Firestore calls before → after |
| ---------------- | ---------------: | --------------: | -----------------: | -----------------------------: |
| Planner Week     |    320.4 / 674.9 |   292.6 / 647.3 |   −27.6 ms (−4.1%) |                          6 → 7 |
| Habits Today     |    194.8 / 447.2 |   215.2 / 467.7 |   +20.5 ms (+4.6%) |                          3 → 4 |
| Planner Year     |    202.4 / 606.2 |   252.7 / 634.7 |   +28.4 ms (+4.7%) |                          2 → 3 |
| Habit-entry save |    271.8 / 532.1 |   310.8 / 640.5 | +108.4 ms (+20.4%) |                          3 → 4 |

Each operation made exactly one additional Firestore call. Both arms had one
OAuth exchange during warm Week requests. All missing, invalid, and non-owner
benchmark credentials produced the expected 401 or 403 with zero Firestore
calls. Cleanup verified the fixture paths were empty and removed both temporary
Firebase identities.

Habits Today, Planner Year, and habit-entry save exceeded the 20 ms p95
threshold. Save also exceeded 10%. Propose evaluating bounded caching in a
separate OpenSpec change that sets the acceptable revocation delay.
