# Tasks

## 1. Worker and shared contracts

- [x] 1.1 Make the tag route factory and repository boundary explicit. Document operation outcomes and expected errors with JSDoc. Verify the existing owner-guard, endpoint-status, and generated OpenAPI tests.
- [x] 1.2 Clarify Firestore credential exchange, response decoding, retry handling, and catalog responsibilities. Document why the initialization marker and name reservations must be written atomically. Verify the emulator tests for concurrency, failed commits, rules, and persistent deletion.
- [x] 1.3 Document the shared Zod schemas and normalization semantics where callers depend on them. Verify shared schema tests and typecheck the frontend and backend consumers.

## 2. Tags frontend

- [x] 2.1 Extract the authenticated tag client and query and mutation logic from the page. Document the abort and session cache boundaries. Verify no catalog request runs before owner verification and that sign-out and late responses cannot leave protected data in the cache.
- [x] 2.2 Resolve the shared UI hooks alias reported by shadcn info, add the form dependencies using pnpm, and add the required Base UI shadcn primitives. Verify shadcn info, shared component imports, and type checking of the existing primitives.
- [x] 2.3 Implement the inline editor with React Hook Form, shared Zod validation, and shadcn fields. Document the editor's reset and save contract. Test separate field errors, color synchronization, duplicate-name focus, preservation on failed save, and reset on success or tag selection.
- [x] 2.4 Compose loading, empty, error, and ready states from the shared UI. Use a shadcn Alert Dialog for deletion. Test keyboard confirmation and cancellation, pending and failed deletes, and focus restoration after both cancellation and success.

## 3. Integration verification

- [x] 3.1 Run the existing Worker and Firestore integration flow with previously edited tag data and the Postman collection to verify the refactor preserves data and HTTP behavior.
- [x] 3.2 Run Vitest, typecheck, lint, formatting checks, generated OpenAPI validation, the production build, and strict OpenSpec validation.

## Workflow follow-up

- Archive the completed add-custom-tags change before syncing or archiving this delta so the custom-tags capability is present in the main specs.
