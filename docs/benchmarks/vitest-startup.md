# Vitest startup benchmark

## Paired wall times

![Median Web, API and root wall times before and after, with observed ranges for Windows and Ubuntu](vitest-startup.png)

| Platform               | Workload | Before median (range), s | After median (range), s | Median reduction | Passed before / after | Faster with both passing |
| ---------------------- | -------- | -----------------------: | ----------------------: | ---------------: | --------------------- | -----------------------: |
| Windows · Node 26      | Web      |     68.63 (59.08–106.20) |     32.32 (22.49–49.92) |            52.9% | 7/7 and 6/7           |                      6/7 |
| Windows · Node 26      | API      |         6.10 (5.91–6.50) |        5.07 (5.01–5.30) |            16.9% | 5/5 and 5/5           |                      5/5 |
| Windows · Node 26      | Root     |   124.13 (115.23–140.33) |     56.43 (54.48–58.55) |            54.5% | 5/5 and 5/5           |                      5/5 |
| Ubuntu (WSL) · Node 22 | Web      |      86.83 (82.08–92.12) |     52.40 (48.04–58.76) |            39.7% | 5/5 and 5/5           |                      5/5 |
| Ubuntu (WSL) · Node 22 | API      |        9.35 (8.79–10.00) |       9.05 (7.74–10.91) |             3.2% | 5/5 and 5/5           |                      3/5 |
| Ubuntu (WSL) · Node 22 | Root     |     47.68 (41.21–110.20) |     27.64 (26.84–76.13) |            42.0% | 4/5 and 5/5           |                      4/5 |

The Windows Web row includes both two-worker rounds and the failed timed sample. The ten timed Windows root runs each passed all 428 tests. An earlier candidate root run at automatic concurrency also passed 428 tests in 47.91 seconds. A subsequent direct Web run at seven workers reported four timeouts and one missing-element assertion with 1.81 GiB free at start. The final Web configuration uses two workers by default, as in the paired root runs.

Across the timed Windows Web runs, median summed jsdom setup fell from 45.35 to 4.89 seconds, and median summed worker startup fell from 49.92 to 0.23 seconds. Workers spawned fell from 19 to two. The 19 jsdom contexts keep file state isolated. These phase totals include parallel work.

The Ubuntu Web and root results cleared the paired acceptance threshold. One Ubuntu root baseline run failed one Web case and remains in the table. The candidate completed all 428 tests in every root pair. Ubuntu’s API samples overlapped, with three wins and two losses. The API adoption rests on the repeatable Windows gain and the absence of a reproducible Ubuntu slowdown.

On Ubuntu, Web workers fell from 19 to two across 19 jsdom contexts. Median summed Web environment setup fell from 37.87 to 4.62 seconds. API workers fell from 13 to ten, and median summed API worker startup fell from 3.86 to 3.06 seconds.

The sample standard deviations in seconds were 18.35 → 9.05 for Windows Web, 0.25 → 0.12 for Windows API, and 9.97 → 1.68 for Windows root. On Ubuntu, they were 3.76 → 4.27 for Web, 0.53 → 1.27 for API, and 32.37 → 24.45 for root.

## Workload and method

The baseline is revision `f23b0db15fe24fe161ce23d7f09f338695ed694c`. The direct Web and API runs invoke Vitest in their package directories. The root runs invoke `pnpm turbo run test --force` with the same worker limit in both arms. This includes package script overhead, Web route generation and the domain and schema suites. Each timed run has a fresh Vitest process and follows a warmup of both arms.

The reference host has an AMD Ryzen 3 5300U, eight logical CPUs and 7.3 GiB of memory. Windows tests use Node 26.15.1. The Ubuntu 26.04 comparison uses WSL 2 on the same host with 3.5 GiB and Node 22.24.0. The lockfile resolves pnpm 10.33.4, Turborepo 2.11.13, Vitest 5.1.2, Vite 8.4.0 and jsdom 31.0.1. Paired runs use two workers per package, default Vitest caches and a forced Turbo test workload.

The [baseline inventory](vitest-startup-baseline.json) records the full case names and outcomes for 208 Web, 94 API, 3 route-generation and 11 OpenAPI checks. The identity hash includes the file path, case name and result. Generated UUIDs and ISO dates in case titles are normalized for comparison. Web and API package commands are compared independently so package improvements can be attributed to the relevant runner setting.

The original Vitest output attributed 89.29 seconds of aggregate work to 19 jsdom environments and reported about 1.51 seconds of API worker startup per file. The suggested 1.29-second API saving was an estimate. The wall times in this report come from an external monotonic timer. The runner’s environment and startup totals sum work across workers.

Vitest 5.1.2’s installed jsdom VM adapter imports jsdom in the worker and creates a new JSDOM and VM context for each file. Reusing the worker reduces the repeated import and process overhead. The diagnostic reporter counts files with a recorded setup duration separately from workers spawned. [Vitest performance guide](https://vitest.dev/guide/improving-performance#test-environments) · [Vitest pool configuration](https://vitest.dev/config/pool#vmthreads)

## Web pool screening

All five baseline Web runs at Vitest’s automatic seven workers had test timeouts, and all five uncapped baseline root runs exited unsuccessfully. The first two-worker series with an all-jsdom VM pool took 22.49–49.92 seconds against 59.08–76.66 seconds for forks. VM won in all four pairs with both arms passing. Two Web cases timed out in one VM sample during concurrent dependency setup. The later two timed pairs both passed and took 106.20 → 41.63 seconds and 99.85 → 35.97 seconds. The rerun’s fork warmup had a worker startup timeout. All failures are preserved in the sample log.

The VM environment exposes jsdom’s `window.crypto`, which lacks `subtle`. Web test setup supplies Node Web Crypto when `subtle` is absent so the in-memory API fixtures can hash tag reservations. The two-worker memory samples peaked at 978 MB for VM threads and 809 MB for forks across the process tree. Maximum reported file heap was 315 MB and 252 MB, respectively. The VM memory sample spawned two workers for 19 files, with no observed worker recycling. The automatic seven-worker VM screening run passed all 208 cases.

The initial Node screens moved the three DOM-free files into a separate project, then included the HTTP transport, auth client and feature client files. Both screens passed all 208 cases with the baseline identities. The Node project ran three or six files with no DOM setup. The matched comparison of the six-file split lost all five Windows pairs. Its median was 21.96 seconds (21.69–28.90) against 21.58 seconds (21.46–22.57) for the all-jsdom VM configuration. It spawned four workers across the two projects against two for the all-jsdom configuration.

The Ubuntu Node 22 compatibility screens also passed 208 cases for both splits, in 53.32 seconds for three Node files and 53.71 seconds for six.

## API pool screening

Each row summarizes five timed Windows runs at two workers. Each candidate was alternated with its own fork baseline after a warmup per arm. Both candidates were faster in all five respective pairs, with all 94 cases passing in every attempt.

| Pool and comparison arm        | Median (s) | Range (s) | Workers spawned | Median worker startup (s, summed) |
| ------------------------------ | ---------: | --------- | --------------: | --------------------------------: |
| Isolated forks vs. threads     |       6.00 | 5.94–6.25 |              13 |                              2.40 |
| Isolated threads               |       5.67 | 5.45–5.68 |              13 |                              1.74 |
| Isolated forks vs. reuse       |       6.10 | 5.91–6.50 |              13 |                              2.47 |
| Forks with five reusable files |       5.07 | 5.01–5.30 |              10 |                              1.86 |

The five reusable files cover the habit, milestone, planner and tag repositories and tag lookup. They construct their own in-memory Firestore fixtures. Spies attach to the local fixture objects. The reuse project discovers five files and the isolated project discovers eight, including authentication, OpenAPI and the Firestore credential-cache file. Its full identity hash matches the fork baseline.

Single-worker shuffled runs using seeds `4242` and `90210` passed all 94 cases in 7.79 and 7.83 seconds. Each run prepared one reused worker for all five eligible files and spawned eight additional isolated workers. The dedicated `pnpm --filter @repo/api validate:openapi` command passed 11 cases once through the normal configuration.

On Ubuntu Node 22, isolated threads passed all 94 cases in an 8.86-second compatibility run. The reuse configuration passed the two one-worker shuffles in 13.31 and 12.71 seconds, each with nine workers spawned and the baseline identities.

## Implementation decisions

| Decision                                                                                                                                                              | Alternatives considered                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use `vmThreads` for the Web suite with a separate VM context per file. The process-tree memory sample was 169 MB higher than forks.                                   | Isolated forks use less memory in the sample. `vmForks` was reserved for worker recycling or compatibility issues. Shared Web contexts would expose hoisted mocks across files. A different DOM implementation would change the UI test environment.                            |
| Keep all Web files in the one jsdom project.                                                                                                                          | The three- and six-file Node projects both preserved coverage. The six-file split spawned more workers and lost all five paired timings. File-level environment annotations were considered as a way to avoid separate projects, with a guard needed around the DOM setup file. |
| Supply Node Web Crypto in Web setup when the active jsdom global lacks `subtle`.                                                                                      | The forks environment already supplies Web Crypto. Mocking the repository’s reservation hash would exercise a different fixture path.                                                                                                                                           |
| Reuse API workers for the five audited files and use per-file isolation for default discovery.                                                                        | Isolated threads were a faster isolated option. The reused fork project had the lowest Windows median. Package-wide reuse would share credential and verifier caches with tests that modify timers or global fetch.                                                             |
| Default Web to two workers. Both paired arms use two workers per package, and the shuffle checks use one. API uses Vitest’s automatic worker limit for ordinary runs. | Automatic Web concurrency passed an initial Windows root run and later failed five Web cases with about 1.81 GiB free. A higher limit can be requested with `--maxWorkers` on hosts with more resources.                                                                        |
| Record package wall time and full Turbo wall time with a warmup per arm.                                                                                              | Runner phase totals mask parallel activity. Turbo cache hits lower measured wall time without executing the tests.                                                                                                                                                              |

To fall back to Web forks for a run, add `--pool=forks` to the Vitest command. A permanent rollback restores the Web config and setup from the baseline revision. To return the API package to fully isolated forks, restore its baseline implicit Vitest configuration by reverting the package’s new `vitest.config.ts`. The API reuse settings from the screening config were promoted into this file.

## Verification

The final Windows `pnpm test --force` passed all 428 tests with the normal package settings. Turbo reported 39.35 seconds for this verification run. Both one-worker shuffles using seeds `4242` and `90210` passed. The Windows and Ubuntu inventories matched the baseline’s 208 Web, 94 API, three route and 11 OpenAPI cases, including identities and outcomes.

The Ubuntu worktree ran the repository’s CI commands locally with Node 22 and `CI=true`. All 17 forced lint, typecheck, test and build tasks passed. The route check verified deterministic generation and a clean worktree diff. The dedicated OpenAPI command passed 11 cases.

The benchmark TypeScript project and formatting checks for the changed files passed. The repository-wide format check reported 54 baseline files and the unrelated `THREAT-MODEL.md`.

## Reproducing the measurements

Use the lockfile and generate the route tree before direct Web runs.

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/web generate:routes
pnpm --filter @repo/web check:routes
pnpm --filter @repo/api validate:openapi
node apps/api/bench/vitest-startup.ts verify \
  --samples vitest-verify.jsonl \
  --baseline docs/benchmarks/vitest-startup-baseline.json
```

For controlled package comparisons, use the benchmark runner with matching worker limits and a separate output file. Explicit pool overrides let the comparison run from either configuration. The isolated forks arm of the Web comparison already has access to Node Web Crypto.

```sh
node apps/api/bench/vitest-startup.ts pairs --pkg web --samples vitest-local.jsonl \
  --before web-forks --after web-vm --pairs 5 --warmup 1 \
  --args-before="--pool=forks --maxWorkers=2" \
  --args-after="--pool=vmThreads --maxWorkers=2"
```

To reproduce the Node project screening, set `ADDAT_BENCH_NODE=3` or `ADDAT_BENCH_NODE=6` and add `--config vitest.bench-node.config.ts` to the Web candidate arm. To reproduce the isolated API threads screening, run the baseline API checkout with `--pool=threads --maxWorkers=2`.

For paired root runs, use a baseline checkout of the recorded revision and a candidate checkout on the same host. With installed dependencies in both, invoke the two arms alternately, starting with one warmup per arm.

```sh
node apps/api/bench/vitest-startup.ts run --pkg root --cwd "$baseline_checkout" \
  --samples vitest-local.jsonl --label root-before -- --maxWorkers=2
node apps/api/bench/vitest-startup.ts run --pkg root \
  --samples vitest-local.jsonl --label root-after -- --maxWorkers=2
```

The [raw samples](vitest-startup-samples.jsonl) contain command arguments, exit codes, identities, environment and worker diagnostics, and failed case details where available. Warmups carry a separate flag. The Windows power log records idle Modern Standby during a fork warmup and a candidate root warmup. Both interruptions remain in the log. A temporary Windows execution-state request kept the machine awake for the remaining timed root pairs and was released at the end of the benchmark. [Windows execution-state API](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate)
