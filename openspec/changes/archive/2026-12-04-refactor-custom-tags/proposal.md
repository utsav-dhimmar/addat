# Proposal

## Why

The Tags page combines session-aware networking, query orchestration, form state, and rendering. The Worker catalog also relies on undocumented transaction and authorization assumptions that future maintainers need to understand before extending it.

## What Changes

- Replace manual tag field state and form remounting with React Hook Form backed by the shared Zod schema.
- Compose the Tags UI from shared shadcn components and use an in-app confirmation dialog for deletion.
- Separate tag HTTP requests, session-scoped query behavior, and presentation. Give the Worker transport, route, and repository boundaries explicit contracts and focused names.
- Add JSDoc for the tag feature's exported boundaries and comments for the transaction and session invariants that affect correctness.
- Preserve the existing tag API, Firestore data model, tag rules, and owner authorization.

## Capabilities

### New Capabilities

### Modified Capabilities

- `custom-tags` gains field-specific validation feedback and a keyboard-accessible in-app deletion confirmation. Its baseline is the completed `add-custom-tags` change, which should be archived before this delta is synced or archived.

## Impact

Tags in `apps/web`, its Worker modules in `apps/api`, the shared tag schema, and the shadcn primitives in `packages/ui`. React Hook Form and its Zod resolver are proposed dependencies of the web app.
