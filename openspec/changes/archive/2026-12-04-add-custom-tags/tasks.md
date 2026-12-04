# Tasks

## 1. Contract and persistence

- [x] 1.1 Define and review the four tag operations and shared Zod schemas before implementing handlers. Use Vitest to verify name trimming and normalization, length boundaries, hex validation, and partial updates.
- [x] 1.2 Add Worker Firestore REST access, direct-client deny rules, and local and deployment setup instructions. Verify the rules with the Firestore emulator or an isolated non-production project and verify missing Worker configuration fails closed.
- [x] 1.3 Implement catalog initialization, tag storage, and transactional name reservations. Verify concurrent first access, aborted-write retry, conflicting creates and renames, ID stability, name reuse after deletion, and an empty catalog that stays empty.

## 2. Protected API

- [x] 2.1 Register the list, create, update, and delete operations behind `requireOwner`. Test success responses, invalid inputs, duplicate names, missing tags, denied callers, and unavailable storage. Assert denied requests never call the repository.
- [x] 2.2 Validate generated OpenAPI YAML and confirm every tag operation documents its request, responses, and Firebase bearer security. Save runnable Postman requests for the CRUD flow and representative authorization and conflict cases using environment variables for credentials.

## 3. Tags screen

- [x] 3.1 Add the `/tags` route, navigation link, and session-scoped TanStack Query list and mutations. Verify direct navigation, session restoration, unauthenticated and denied states, and protected cache cleanup on sign-out.
- [x] 3.2 Implement the tag list, name and color editor, and delete confirmation. Verify keyboard access, arbitrary valid hex colors, readable labels, form errors, and loading, empty, and retry states.

## 4. Integration verification

- [x] 4.1 Exercise the signed-in SPA against the Worker and test Firestore instance from first load through create, rename, recolor, delete, and reload. Verify deleting a starter and refreshing does not restore it.
- [x] 4.2 Run Vitest, TypeScript, lint, format check, production build, and strict OpenSpec validation. Review Firestore IAM, Worker secrets, and cache handling before release.
