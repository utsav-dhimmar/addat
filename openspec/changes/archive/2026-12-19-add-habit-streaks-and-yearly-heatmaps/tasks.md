# Tasks

## 1. Lifetime streaks

- [x] 1.1 Add pure streak calculations to `packages/domain` using ordered completion results and calendar adjacency. Cover empty history, gaps, false, zero, partial today, completion today, leap day and January 1 in Vitest.
- [x] 1.2 Handle the inclusive archive boundary. Test that an incomplete archive day closes the run immediately and that a correction restores it without counting later days.

## 2. History integration

- [x] 2.1 Add the collapsed section in Habit History with current or final and longest counts. Test selected-habit lifetime reads on expansion, fresh cache reuse, range independence, loading and retry in the web suite.
- [x] 2.2 Add owner-date refresh scheduling through TanStack Query. Test visible midnight, return within 60 seconds, different device zones, daylight saving changes, bounded clock mismatch retries and draft date isolation with controlled clocks.
- [x] 2.3 Exercise sign-out, denied access, habit changes and session replacement with delayed reads. Verify private results cannot reappear and document lifetime reads and rollover invalidation in the web contributor guide.

## 3. Yearly heatmap

- [x] 3.1 Implement the pure calendar projection. Verify 365 and 366 dates, all four states, inclusive start and archive dates, future dates and date-effective targets in domain tests.
- [x] 3.2 Add eligible year selection, a legend and read-only day details. Test latest-year defaults, January rollover, earlier-year retention, keyboard navigation, accessible labels and year changes without extra reads or editor resets.
- [x] 3.3 Extend the Habits page integration tests to confirm both views update after saves, corrections, clears, target revisions and archive. Check failed writes preserve confirmed results and that zero and false remain distinguishable from missing.
- [x] 3.4 Update the roadmap after implementation. Verify its status and build sequence match the delivered streak and calendar behavior.

## 4. Integration verification

- [x] 4.1 Exercise a multi-year fixture in the built SPA on desktop and narrow screens. Check keyboard, touch and pointer inspection, owner-only access, request counts across year switches and consistency after reload.
- [x] 4.2 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` and `openspec validate add-habit-streaks-and-yearly-heatmaps --strict`. Record results and any remaining limitations.

## Verification on 2026-12-17

- Chrome at 1366 and 375 pixels passed pointer, keyboard and emulated touch inspection with a local 2024–2026 fixture. The current and longest streaks stayed at 23 and 61 after reload. Each expansion after page load made one lifetime request and switching years added none. A simulated denied session made no habit requests. Live Firebase was outside this fixture.
- A delayed January 1 regression test covers keeping the confirmed period with its entries until the new range arrives.
- All 267 tests passed with `VITEST_MAX_WORKERS=2` and `pnpm test --env-mode=loose`. Default concurrency hit the router back/forward sign-in timeout twice. Type checking, lint, build and strict OpenSpec validation passed.
- `pnpm format:check` flagged 204 files in the Windows checkout. Oxfmt passed all 343 files in a temporary copy with only CRLF converted to LF.
