# Design

## Context

The SPA already restores a Firebase session for Planner. The Worker exposes an owner guard and generates OpenAPI from its registered Hono routes. Firestore has no application collections yet. See [proposal.md](proposal.md) for feature scope.

## Goals / Non-Goals

- Keep database access behind the Worker and preserve a stable tag ID for future references.
- Handle retries and concurrent writes without duplicating starter tags or normalized names.
- Leave assignment data and the lifecycle of referenced tags to the features that introduce those references.

## Decisions

### Worker owns database access

Use Firestore REST from the Worker with a dedicated Google service account and a short-lived OAuth access token. Store the credentials in Worker secrets and grant the minimum Firestore data access needed in each environment. Deny direct client access to the catalog in Firestore rules. The existing owner guard checks the Firebase bearer token before any database access, and the Worker derives the catalog path from the verified UID. This keeps validation and write invariants in the Worker and avoids putting an administrative SDK in the runtime. [Firestore REST authentication](https://firebase.google.com/docs/firestore/use-rest-api#authentication_and_authorization)

### Store tags with stable IDs and reserve names transactionally

Under the verified owner's catalog, store one document per tag with an opaque ID, display name, and canonical uppercase hex color. Store a separate reservation per normalized name keyed by its hash. Create the tag and reservation in the same transaction. Renaming moves the reservation atomically unless the normalized name is unchanged. Delete the tag and its reservation together. This permits name reuse after deletion and allows renames without changing IDs.

Use a durable initialization marker in the owner catalog document. Before any tag operation, ensure the marker exists with a transaction that creates the marker, all five starter records, and their reservations together. The marker survives an empty catalog. Retry aborted transactions within a bounded budget and return a recoverable service error if the retry budget is exhausted. A GET can perform this idempotent initialization on first access.

### Use the existing route, schema, and session patterns

Define shared Zod schemas for tag records and mutations, with an opaque ID, trimmed name, and validated hex color. Require both fields on create and at least one on update. The list returns 200, create returns 201, update returns 200, and delete returns 204. Invalid inputs return 400, unknown IDs on update or delete return 404, duplicate names return 409, and unavailable storage returns 503. Use the existing authorization statuses and error shape. Register the four operations with the current OpenAPI generator.

Reuse the Planner Google session flow on the Tags route. Scope TanStack Query data to the current verified session, cancel and remove protected queries when that session ends, and discard late responses from the old session. After successful mutations, refresh the list. Sort by name and render names in normal text beside the chosen color swatch and hex value. Provide an editable hex field and a color picker with a shared displayed value.

## Risks / Trade-offs

- Concurrent catalog writes can conflict. Firestore transactions and name reservations make conflicts retryable and preserve uniqueness.
- Firestore requires its own IAM and rules configuration. Use separate non-production and production configuration and verify direct client access is denied before rollout.
- A service-account credential grants database access through IAM. Keep it server-side, avoid logging it, and document its rotation.

## Migration Plan

Provision Firestore in the existing Firebase environments, configure rules and Worker secrets, and verify the setup against an emulator or isolated non-production project before releasing. The first successful access seeds the catalog and existing users have no tag data to migrate. A Worker rollback can remove the Tags UI and API while retaining catalog data, including the initialization marker, for a later release.
