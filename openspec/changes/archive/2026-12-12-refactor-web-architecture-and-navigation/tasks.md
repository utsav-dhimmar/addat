# Tasks

## 1. Separate public contracts from storage

- [x] 1.1 Move tag path validation into `@repo/schemas/tag` and reuse it in tag operations. Add schema tests for valid and malformed IDs and verify `pnpm --filter @repo/api validate:openapi` preserves the existing operation inventory, parameters, responses and auth.
- [x] 1.2 Extract Firestore and habit persistence validators into Worker-only schema modules, infer parsed types and separate reusable adapter and repository types. Document storage assumptions with JSDoc and verify malformed responses fail safely in API tests.
- [x] 1.3 Replace both collection page loops with a documented Firestore helper. Test empty pages, encoded tokens, multiple pages and malformed documents. Run API tests for owner checks, sorting, starter initialization, history and transactions.

## 2. Consolidate web requests and Query behavior

- [x] 2.1 Introduce the typed same-origin HTTP helper and its types. Test public requests without credentials, authenticated requests with fresh tokens, rejected foreign destinations, JSON parsing, malformed payloads, 204 and cancellation during token and body resolution.
- [x] 2.2 Move health and session HTTP work to this helper. Keep Firebase SDK actions separate and extract verification options. Verify status loading, malformed responses, session denial and cancellation in the status, auth-client and planner tests.
- [x] 2.3 Migrate tags and habits to the helper. Apply shared operation schemas at submission and validate successful response bodies. Test encoded paths, 404, duplicate-name feedback, invalid responses, retryable drafts and empty deletes.
- [x] 2.4 Move query keys, options, retry actions, same-range history refresh and mutation invalidations into each feature’s query modules. Test range isolation, confirmed deletes and feature-specific invalidation. Verify no API call starts from an effect or view.
- [x] 2.5 Document transport, cancellation and cache ownership with JSDoc and a contributor example. Verify the example follows a real habit read and write from view to validated response.

## 3. Establish feature boundaries and import rules

- [x] 3.1 Move auth, habits, tags, planner and status into `src/features` with their pages. Extract reusable session, auth state and mutation types into owner-local modules. Verify one shared authorized session type, no hook-derived duplicates, no barrels and passing web type checks.
- [x] 3.2 Split habit settings, range selection and history entry editing. Share display helpers across Today and History. Test missing, false and zero values, API dates, archived entries, draft isolation and corrections.
- [x] 3.3 Use `@/` for all hand-authored imports of web source, including test mocks. Consolidate memory router, auth observation and QueryClient setup in test utilities. Run web tests with the real in-memory habit API integration retained.
- [x] 3.4 Enforce import and raw fetch restrictions in CI through the web lint or test task. Prove violations fail with negative examples covering relative source imports, dynamic imports, mocks and global fetch forms. Verify workspace subpaths, test fixtures and the single transport remain allowed.
- [x] 3.5 Complete JSDoc coverage for scoped exports and non-obvious helpers. Add module placement, small local props, utility extraction and JSDoc examples to contributor guidance. Update moved source links and daily tracking status in the roadmap and check each link resolves.

## 4. Generate routes and share protected access

- [x] 4.1 Add compatible TanStack router plugin and CLI dev tools with `pnpm --filter @repo/web add -D`. Configure Vite and generation as in ADR 1. Ignore only the generated tree in Git and source checks. Document its exception and verify local startup regenerates it without changing handwritten files.
- [x] 4.2 Replace manual route registration with the root, three public files and three protected children beneath a pathless layout. Preserve typed links, lazy feature chunks and memory history. Verify direct entry to all URLs, unknown-path recovery, back/forward and production code splitting.
- [x] 4.3 Wire generation into Turbo and standalone checks. Add a clean CI check for deterministic generation and an untracked tree. Verify web typecheck, tests and build can each start without Vite or a prior tree, and parallel CI leaves tracked files clean.
- [x] 4.4 Move session observation and access states from individual pages into the protected layout. Test one verification across sibling navigation, zero premature feature requests on hover or direct entry, and public access without Firebase settings.
- [x] 4.5 Scope protected queries, mutations, drafts and dialogs to the observation. Test immediate cleanup on sign-out, failed sign-out, account replacement, public or unknown path exit and fresh same-UID re-entry. Assert late successes and errors cannot restore data or revoke a new session.
- [x] 4.6 Connect current-session 401 and 403 failures to the gate. Test sign-in versus denial, including cached reads, a habit correction, tag save and open deletion dialog. Verify 409 and 503 still preserve drafts. Update `docs/auth-verification.md` with the navigation and expiry checks.

## 5. Redesign the shell and page layouts

- [x] 5.1 Build shared navigation, main landmark and page header with existing UI tokens. Test all six destinations, active links, unknown paths, compact menu state, Escape, focus restoration and focus after selection.
- [x] 5.2 Update Home, About, Status, Planner, access and recovery views. Verify accurate feature copy, Home links, live status, sign-in, sign-out, placeholder and recovery actions in route tests.
- [x] 5.3 Lay out Today, creation, history, tag catalog and editor responsively. Verify keyboard order, dialog focus, wrapping and draft retention while resizing. Record browser results at 320, 768 and 1280 CSS pixels with long content and validation messages.

## 6. Verify the combined change

- [x] 6.1 Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` and `pnpm --filter @repo/api validate:openapi`. Record outcomes and verify the generated tree stays ignored.
- [x] 6.2 Smoke-test direct refresh and navigation against the built SPA and Worker. Verify public pages, protected session transitions, habit and tag persistence, API and documentation routing, and absence of Worker-only configuration in browser assets. Record any environment limitations.
- [x] 6.3 Review the final diff against all four spec deltas and the documented module rules. Verify the server still authorizes each protected operation, no storage format changed and `openspec validate refactor-web-architecture-and-navigation --strict` passes.
