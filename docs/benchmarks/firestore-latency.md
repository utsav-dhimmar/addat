# Addat Firestore latency

The optimized Worker reuses unexpired Google service-account tokens and overlaps independent Firestore reads. Planner Week p95 improved from **581 to 174 ms** under a shared local Wrangler process and from **1,305 to 1,141 ms** on deployed Workers with default placement. Both improvements held across both benchmark blocks.

[Comparison chart](firestore-latency.png) · [Sanitized samples](firestore-latency-samples.jsonl)

## Warm API requests

Times are in milliseconds. Each cell shows p50 / p95. All 100 attempts per row and revision succeeded in each environment.

| Operation        | Local before | Local after | Cloudflare before | Cloudflare after |
| ---------------- | -----------: | ----------: | ----------------: | ---------------: |
| Planner Week     |    477 / 581 |   107 / 174 |       683 / 1,305 |      524 / 1,141 |
| Habits Today     |    410 / 470 |    70 / 119 |       462 / 1,185 |        365 / 997 |
| Planner Year     |    384 / 445 |     66 / 96 |         377 / 962 |      362 / 1,152 |
| Habit-entry save |    416 / 480 |    89 / 133 |       466 / 1,436 |      440 / 1,057 |

The original local run used two separate Wrangler processes. Week went from **608 / 4,185 ms** to **2,337 / 4,359 ms**. Habits went from 510 / 2,433 ms to 1,167 / 2,604 ms. Year went from 449 / 1,899 ms to 1,144 / 1,237 ms. Save went from 552 / 2,509 ms to 1,719 / 1,856 ms. Firestore fetch times increased during the run, including on the baseline in block two. The shared-process repeat holds local runtime and network conditions closer together. The separate-process results show how the app behaves when the upstream path slows down.

For Cloudflare Year, p95 increased on both independent origins, including a 100-pair repeat at 995 to 1,099 ms. In that repeat, Worker p95 fell from 219 to 169 ms while p95 outside the Worker span rose from 815 to 952 ms. A 100-pair repeat behind a single Cloudflare origin improved client p95 from 1,158 to 977 ms. The raw samples include all three Year measurements.

The first Week request, with one OAuth exchange per arm, took 1,334 to 448 ms in the shared local run and 1,410 to 879 ms on the separately deployed Workers. Each first-request figure represents one observation. The baseline made 400 exchanges across 400 warm API requests in each main environment. The candidate made zero in the shared local run and two on Cloudflare. Firestore call counts for Week, Habits, Year, and Save stayed at six, three, two, and three per request respectively. Week and Habits now overlap independent calls.

## Browser journeys

Times are in milliseconds. Each cell shows p50 / p95 from 30 attempts per revision.

| Cloudflare Chrome journey           |        Before |         After |
| ----------------------------------- | ------------: | ------------: |
| Open Week                           | 2,668 / 4,221 | 2,656 / 3,373 |
| Open Habits                         | 2,635 / 3,461 | 2,215 / 3,279 |
| Save through confirmed refresh      | 1,029 / 1,741 |   894 / 1,571 |
| Open Week within a verified session | 1,402 / 1,953 |   929 / 1,895 |
| Revisit Habits from the query cache |      73 / 135 |      96 / 179 |

All deployed browser journeys succeeded. Every cached Habits revisit made zero API requests.

| Local Chrome journey                |        Before |         After |
| ----------------------------------- | ------------: | ------------: |
| Open Week                           | 1,467 / 1,576 | 1,489 / 6,074 |
| Open Habits                         | 1,459 / 2,000 |   992 / 4,688 |
| Save through confirmed refresh      |   913 / 1,369 |   354 / 4,801 |
| Open Week within a verified session |   874 / 1,407 |   370 / 4,994 |
| Revisit Habits from the query cache |     125 / 187 |     124 / 227 |

All local browser journeys succeeded. The larger local p95 increases were concentrated in the first block, which spanned a run interruption and browser restart. In the second block, p95 fell from 930 to 426 ms for Save and from 886 to 520 ms for Week within a session. Full document loads include Vite asset loading, restored Firebase sessions, and rendering. Their local tail remains variable. The cached Habits revisits made zero API requests in both revisions, so their timing excludes the Firestore path.

## Cloudflare placement and quotas

The client reached Cloudflare through Singapore for all 818 records in the main API comparison. The Mumbai hint placed the experimental Worker in Mumbai. Week moved from 497 / 1,074 ms with default placement to 386 / 1,135 ms with the hint across 100 warm attempts per arm. Default placement keeps the lower measured p95.

Wrangler tail recorded 365 baseline and 439 candidate invocations across the fixture operations. CPU p50 / p95 moved from 6 / 14 ms to 5 / 9 ms, and wall time moved from 260 / 497 ms to 220 / 443 ms. All captured invocations reported an `ok` outcome. The largest instrumented API request used eight external subrequests, including the OAuth and Firebase signing-key fetches. The fixed fixture sizes and observed workload stayed within the planned Spark budget of 20,000 reads and 1,000 writes. Those are workload estimates. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)

## Method

Measured on December 27, 2026, from the same Windows development machine against the live Firestore database in `asia-south1`. The baseline is commit `ecc63798299def23a6f920fa9140f7db798043ef`. The candidate includes the Firestore credential cache and the Planner Week and Habits Today read changes. The main Cloudflare version IDs were `c575946a-a8c4-4959-99cf-53236134f961` before and `1263d17a-ed91-4284-bfc8-ade509f8b7bd` after. Both served the same built SPA.

Each environment used a disposable Firebase owner and a second, denied Firebase identity. Each fixture started with ten documents covering a tagged habit, an archived habit, a habit without an entry, a recorded boolean entry, a valid tag and a reference to a missing tag, week text, a dated task, a recurring template with a dated exception, and a milestone. The first catalog request can seed starter tags and name reservations in that same namespace.

The API test measures the time from starting the request to consuming the response body. Each main comparison uses 100 attempts per operation and revision, split into two blocks with reversed arm order. Those blocks start after the first authenticated Week request. The Chrome test uses 30 attempts per journey and revision. It measures the first rendered confirmed content after navigation, and Save through the confirmed Habits reload. Each browser context starts from a real Firebase session obtained before timing. The first full document loads are recorded separately. A revisit counts as a query cache hit when its API request count is zero. All percentiles use nearest rank on successful samples.

The first local comparison used separate Wrangler and Vite processes. The local repeat routed the two app builds through a single Wrangler process and Vite origin, with identical web code. A benchmark-only API header selects the revision for scripted API requests. In Chrome, a cookie scoped to `/api/` selects the baseline so both browser arms can use normal HTTP caching. The Cloudflare main comparison used two independently deployed Workers with default placement. The additional Year check also used two revisions behind one Cloudflare origin to control for transport differences.

Temporary Worker instrumentation recorded the invocation span and upstream OAuth, Firestore and Firebase signing-key fetches. Upstream spans end at response headers. Firestore elapsed time spans the start of the first fetch through the last response header and can contain gaps between calls. Client elapsed time includes the response download. The client time minus the instrumented Worker time includes transport and client overhead. Cloudflare invocation samples were collected through Wrangler tail during part of the run and summarize CPU and wall time separately.

## Correctness checks

- Missing and invalid Firebase credentials returned 401. A valid token for the disposable visitor returned 403. Traces showed zero OAuth exchanges and zero Firestore calls for each denied request after the owner had already read Week.
- Two overlapping cold Week requests both completed with their own OAuth exchanges in local Wrangler and on the deployed placement test Worker.
- A live snapshot check overlapped eight candidate Week requests with atomic edits to two fixture documents. Every response showed a complete version. Five read the edited pair and three read the original pair. The fixture was restored before removal.
- All 120 main browser saves returned a confirmed refreshed entry. The benchmark verified that the fixture documents and temporary identities were gone after cleanup and removed all four temporary Cloudflare Workers.

## Reproducing the run

Use the benchmark scripts under `apps/api/bench` and an authorized test project. Keep the fixture files and Worker secret files in a temporary directory outside the repository.

1. From `apps/api`, run `pnpm exec tsx bench/fixtures.ts prepare ENV_FILE RUN_DIRECTORY local` and repeat with `cloudflare` for the deployed arm. This creates isolated users and documents and emits the test bindings in the specified directory.
2. Use a detached checkout of the baseline and copy the same `bench/worker.ts` into both checkouts. For local Wrangler, point the temporary config at that entry and have each benchmark Vite origin proxy to its test port. For Cloudflare, use distinct temporary Worker names, configure the built SPA assets as in `wrangler.jsonc`, enable `nodejs_als` for the benchmark overlay, and deploy using the generated fixture secrets.
3. From `apps/api`, run `pnpm exec tsx bench/run.ts api ENVIRONMENT BASELINE_URL CANDIDATE_URL RUN_DIRECTORY ENV_FILE`, then repeat with `browser`. The browser arm uses installed Chrome through Playwright. A same-origin repeat uses a temporary wrapper that selects the detached Hono app when the `X-Latency-Variant` header or `addat_latency_variant` cookie is `before`, and otherwise selects the candidate. Both variants receive the same binding set.
4. Run `pnpm exec tsx bench/run.ts placement cloudflare DEFAULT_URL HINT_URL RUN_DIRECTORY ENV_FILE` to test a matched placement change. Collect timing summaries from temporary Workers with `wrangler tail WORKER --format json` piped to `tsx bench/invocations.ts OUTPUT_FILE`.
5. Run `pnpm exec tsx bench/fixtures.ts cleanup ENV_FILE RUN_DIRECTORY ENVIRONMENT` for each fixture and remove the temporary Workers.
