# Design

## Context

TanStack Router already splits the protected routes in the Vite SPA. These static imports are inside those route boundaries.

| Priority | Finding                                                                                                                                                                                                                                                                                                                                       | Vercel rule                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1        | Week imports tag labels and the tag picker through the same module. The Week route's static import graph includes the 30.1 kB gzip `tag-assignment` chunk, whose source map contains the shadcn wrapper and Base UI Combobox. That size includes shared code. [Tag assignment source](../../../../apps/web/src/features/tags/tag-assignment.tsx) | `bundle-conditional`                           |
| 2        | `PlannerPage` imports `YearPanel` statically, and the Planner chunk contains the Year panel, milestone editor and milestone queries. Week already mounts its own queries only. [Planner source](../../../../apps/web/src/features/planner/planner-page.tsx)                                                                                      | `bundle-dynamic-imports`, `bundle-conditional` |
| 3        | `HabitProgress` imports `HabitHeatmap` statically. The heatmap is in the Habits chunk even though the component and its history query mount only on expansion. [Progress source](../../../../apps/web/src/features/habits/habit-progress.tsx)                                                                                                    | `bundle-dynamic-imports`, `bundle-conditional` |

A fresh Vite production build from the reviewed working tree generated the baseline. Following the manifest's static imports from the entry, protected layout and selected route totals about 247 kB gzip for Planner and 258 kB gzip for Habits. These totals sum each unique JavaScript asset once and exclude CSS, fonts and unrelated routes. They are build measurements. Browser timings and savings are implementation acceptance measurements.

## Goals / Non-Goals

**Goals**

- Keep Week and Today usable while secondary UI loads. For each activation that requires data, start the request and the module load independently.
- Verify that the deferred modules leave the initial import graphs and that the total initial JavaScript for both routes decreases.

**Non-goals**

- Route-wide preloading, new query cache semantics, component profiling work, and changes to combobox filtering or keyboard behavior are outside this change.

## Decisions

### Keep the Planner view switch outside the Year boundary

Keep the Week and Year selection and the view switch in eager Planner code. Mount an eager Year controller only when Year is selected. It uses the existing `useYear` query ownership to resolve the API's current owner year on the first visit and the pinned year on later visits. Render the lazy Year presentation and editor below that controller even while the data is pending, so the query and the import can overlap. Keep the current draft confirmation and pending-save guards around accepted switches. Returning to Week restores the pinned Monday and unmounts the Year query observer.

An entirely lazy Year controller would put the Year read after module evaluation. Preloading the full Year panel on focus would warm some visits and load the same code for owners merely tabbing past Year. The activation boundary keeps the code download tied to the request to open Year.

### Keep progress reads in the expanded History controller

Keep `useHabitProgressHistory`, the rollover observer and confirmed-period handling in the expanded section. Start the heatmap import as part of expansion, including when the lifetime query has yet to answer. Give the lazy heatmap the same confirmed entries and period as the streaks when available. Keep the History correction controls outside this boundary. Collapsing still removes the observers and switching habits still resets the section.

An import that starts when history resolves would add a second wait after the read. Fetching lifetime history when History first renders would spend an owner-scoped request before the owner expands progress. Independent activation of the existing read and the visualization follows Vercel's `async-parallel` rule.

### Give tag labels and picker code distinct imports

Move the read-only tag display and the assignment error predicate out of the picker implementation. Keep Week's label, template and conflict display paths pointed to the lightweight exports. Put the shadcn combobox UI behind an editor-local boundary. Keep the picker value controlled by the editor, and start the needed catalog read in the eager part of the picker on editor mount with `tagListQueryOptions` through the existing hook. Existing row labels may already have started or completed this read. The same session key and freshness behavior handle both cases. Preserve omitted `tagIds` when the picker has failed and the editor saves unrelated fields.

Moving the whole editor behind one boundary would delay basic fields and the catalog read. The picker-only boundary keeps the dialog, its focus handling and editor fields available. Habits also uses the combobox to search History, so the Week measurement is the target for removing the combobox dependency from the initial route. Habits' bundle improvement comes from the heatmap split.

## Risks / Trade-offs

- **First use adds a module request.** Start it at activation and keep the active area responsive with an inline loading state. Verify that the associated data request begins while an intentionally delayed script is in flight.
- **An old browser tab may request a missing chunk after deployment.** Use local error boundaries that keep the view switch, collapse control or editor actions usable. A cached import rejection can require a normal reload. Keep recovery user initiated so an editor draft can be saved or cancelled first.
- **Session or selection changes while code and data load.** Keep query keys, abort signals and cleanup tied to the current verified observation. Keep fallback UI inside that same protected tree so late loads cannot restore a dismissed pane or a previous session's draft.
- **Chunk names can conceal shared code.** Compare the deduplicated static dependency graphs with Vite's manifest and temporary source maps. Check an actual cold browser trace with signed-in fixtures to catch unintended requests regardless of chunk name or location.

## Migration Plan

Deploy through the existing SPA build. Roll back by redeploying the previous web build if verification finds a regression. The deployment requires no data migration.
