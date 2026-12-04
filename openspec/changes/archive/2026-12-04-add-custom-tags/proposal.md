# Proposal

## Why

The original Addat plan calls for reusable tags to organize planner data. Building the tag catalog first gives later features stable tags to reference as they ship.

## What Changes

- Add a protected Tags screen to list, create, rename, recolor, and delete tags.
- Seed work, learning, health, travel, and personal once and allow the owner to edit or delete all five.
- Persist tags in Firestore through the authenticated Worker API.
- Defer tag assignment, filtering, and deletion behavior for assigned tags to the habit, planner, and milestone changes.

## Capabilities

### New Capabilities

- `custom-tags` covers the owner tag catalog, starter tags, and management.

### Modified Capabilities

- `api-documentation` adds the protected tag operations to the generated API contract.

## Impact

The change adds a TanStack Router route and TanStack Query operations to the SPA, shared Zod schemas, protected Hono routes, and the first Firestore persistence and setup guidance.
