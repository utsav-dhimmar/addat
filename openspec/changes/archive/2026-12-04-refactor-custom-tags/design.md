# Design

## Context

The current Tags page owns raw field state, manual validation, a counter that remounts the form, a browser confirmation prompt, authenticated requests, and query invalidation. The Worker uses separate route, operation, Firestore, and catalog files, but its inferred interfaces leave caller responsibilities, transaction retries, and error semantics implicit. Both shadcn configurations use Base UI with the `base-nova` style and share components from `packages/ui`.

## Goals / Non-Goals

- Give the Tags route, UI, form, and server-state integration clear responsibilities and keep feature code reusable within Tags.
- Make backend responsibilities legible while retaining the existing owner guard, API schema, Firestore paths, and transaction guarantees.
- Keep the work scoped to Tags and the shared UI primitives it uses.

## Decisions

### Form and shared components

Use React Hook Form with its Zod resolver and the existing shared create schema for the name and hex fields. Keep the current inline create/edit interaction. Use form defaults and explicit resets on selection changes and successful creation. Keep typed input and the native color picker synchronized through the same color field. Use field errors for validation and duplicate names, and a form-level alert for service failures. Keep pending submission and values intact through retry. [shadcn React Hook Form guide](https://ui.shadcn.com/docs/forms/react-hook-form)

Use shadcn `FieldGroup`, `Field`, `FieldLabel`, `FieldError`, and `Input`. Reuse the shared `Button`, `Card`, `Alert`, and `Spinner` where they match the interaction. Add a Base UI `AlertDialog` for deletion with a visible title and description, a safe initial focus target, and a predictable focus fallback when the triggering row disappears. Put new primitives in `packages/ui` through the existing shadcn configuration. Use the shared theme tokens for layout surfaces, controls, and feedback, and use the selected hex value for the swatch. [shadcn Alert Dialog](https://ui.shadcn.com/docs/components/alert-dialog) · [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo)

### Web module responsibilities

Keep the route responsible for resolving and presenting the owner session. Move request construction, response parsing, and typed HTTP failures into a Tags client. Keep query keys, mutation sequencing, and invalidation in a Tags data module. Scope requests and cache entries to the verified session, respect the session abort signal, and prevent late responses from repopulating protected state. Keep form values and lifecycle in the form, and keep UI selection local to the catalog. Use feature-specific components and concrete imports that make these boundaries visible.

### Worker module responsibilities

Keep OpenAPI operation definitions and route registration in their current roles. Give the route factory an explicit repository contract and keep owner verification and HTTP error mapping at the route boundary. Give the Firestore adapter responsibility for credential exchange, REST response decoding, and transport errors. Give the catalog repository responsibility for starter-tag initialization, normalized name reservations, and atomic changes. Extract the existing transaction runner into the Firestore boundary if doing so separates transport retry policy cleanly from tag business rules. Keep validation contracts in Zod and preserve Firestore document paths, fields, and IDs.

### Documentation

Use JSDoc on feature-level exported functions, types, components, and hooks that callers rely on. State what each boundary owns and describe meaningful inputs, returns, errors, and side effects. Explain why the verification and session checks run in their current order, why the initialization marker lives separately from tag documents, and how name reservations and retryable conflicts protect consistency. Document form reset and error ownership where the inputs or callbacks depend on it. Keep trivial private helpers readable through naming and TypeScript.

## Risks / Trade-offs

- The installed shadcn CLI reports that the shared UI workspace cannot resolve the configured hooks alias. Correct the alias configuration before adding primitives and verify the CLI resolves the workspace.
- Moving query code can recreate stale protected entries. Exercise sign-out, session replacement, and late completion in tests.
- Changing confirmation UI can lose focus after deleting the originating row. Verify cancel and success focus separately.
- A backend cleanup can alter retries or response mappings. Reuse the emulator suite, generated OpenAPI tests, and Postman collection as regression checks.

## Migration Plan

The refactor uses the existing Firestore records and API. Verify the result over a seeded catalog that includes a modified or deleted starter tag, so compatibility is checked with real persisted data.
