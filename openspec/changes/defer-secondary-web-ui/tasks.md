# Tasks

## 1. Baseline

- [x] 1.1 Record the entry, protected layout and target route's unique static JavaScript bytes and gzip totals from a production build with a manifest and temporary source maps. Confirm the Week graph contains the Year view and picker, and the Habits graph contains the heatmap. Use the same build flags and fixtures for the after measurements.

The baseline build used `pnpm exec vite build --manifest --sourcemap --outDir <temporary-directory>` from `apps/web`. Summing unique JavaScript assets in the entry, protected layout and route graphs gives Week at 763,296 raw bytes and 247,431 gzip bytes and Habits at 794,175 raw bytes and 257,521 gzip bytes. Source maps confirm Week includes `year-panel.tsx` and `combobox.tsx`, and Habits includes `habit-heatmap.tsx`.

## 2. Week tag picker

- [x] 2.1 Separate the existing tag label and assignment error imports from the picker UI. Place the lazy picker below the eager, session-scoped catalog observer in tag-capable editors. Extend the tag integration coverage to verify a tagged Week can render labels independently and a cold editor shares the catalog query with its labels.
- [x] 2.2 Keep the existing editor and draft mounted across picker loading and failure. Verify loading announces its state, cancellation and unrelated saves preserve assignments, and the loaded shadcn picker still filters and selects by keyboard inside the modal. Run the tag assignment, integration and editor dialog tests.

## 3. Planner Year

- [x] 3.1 Keep the view switch and Year read controller eager and load the Year presentation and milestone editor on activation. Verify in the Planner suite that Week starts without a milestone request, selecting Year starts the needed request with the presentation still pending, and revisiting the views restores each pinned selection.
- [x] 3.2 Add an accessible pending state and local failure recovery. Extend Planner tests to cover returning to Week during the load, retaining a draft when a switch is declined, and ignoring a late Year result after access ends.

## 4. Habit heatmap

- [x] 4.1 Keep the progress query, rollover observer and confirmed period in the expanded panel and load the heatmap on expansion. Extend the habit progress tests to verify one lifetime request starts with the heatmap still pending and a fresh result is reused on reopening.
- [x] 4.2 Add accessible pending and failure feedback inside progress. Verify a failed heatmap load leaves Today and the correction draft usable, collapse and selection changes discard pending views, and the existing progress and owner-date rollover tests pass.

## 5. Integration verification

- [x] 5.1 Build again and compare Vite's manifest and module attribution with the baseline. Record raw and gzip totals by route. Verify initial Week omits the Year presentation and picker, initial Habits omits the heatmap, and both initial import graphs are smaller in gzip bytes.
- [x] 5.2 Use a cold-cache browser session against a production preview with controlled data. Verify Week and Habits initial script requests, then hold each deferred script request open and confirm any needed API request starts before the script completes. Exercise script failure, keyboard focus, and local recovery at desktop and 320 CSS pixels. Record the observed script and API request ordering.
- [x] 5.3 Run the web Vitest suite, TypeScript type checking, oxlint, formatting checks and the production build. Check these results against the three spec deltas and record any remaining verification limitations in the change before review.

## Verification record

| Initial route | Raw bytes before | Raw bytes after | Gzip bytes before | Gzip bytes after |
| ------------- | ---------------: | --------------: | ----------------: | ---------------: |
| Planner Week  |          763,296 |         623,957 |           247,431 |          199,786 |
| Habits        |          794,175 |         788,725 |           257,521 |          256,640 |

The final manifest and source maps put the Year presentation, milestone editor and shadcn combobox outside Week's static imports. Habits retains the combobox for History search and loads the heatmap separately on expansion.

Chrome production preview checks used a fresh browser context per scenario with controlled owner and API data. At both 1120 and 320 CSS pixels, cold Week showed its saved labels without requesting the tag picker or Year code, and cold Habits left the heatmap and lifetime read idle. For Year, the Week tag picker and the heatmap, the order was script requested, API request started, then the held script released or failed. All 12 scenarios passed. They covered keyboard tag selection in the modal, saving an unrelated task edit after a picker failure, returning to Week with focus after a Year failure, and keeping a correction editable after a heatmap failure.

The workspace test run passed all 417 tests, including 208 web tests. Type checking, lint, a fresh production build, strict OpenSpec validation and formatting on changed files passed. The repository-wide formatting check reports 77 existing issues outside the changed files.
