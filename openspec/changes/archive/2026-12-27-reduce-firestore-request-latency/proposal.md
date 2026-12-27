# Proposal

## Why

Addat's authenticated reads and saves wait for a Google OAuth exchange on every Firestore-backed API request. Planner Week and Habits Today also wait for independent reads in sequence. These waits affect local development against live Firebase and carry over to the Cloudflare Workers Free deployment.

## What Changes

- Reuse valid Google service-account access tokens within a Worker isolate. Every protected operation still verifies the owner's Firebase ID token before accessing Firestore.
- Run the independent Planner Week reads together inside the existing read-only Firestore transaction. Start the independent Today entry and tag reads together once the habit definitions are loaded.
- Measure real before and after latency with the same data and scenarios in local development and on an isolated Cloudflare Workers Free deployment. Publish the measurements, sample sizes, error counts, and a comparison visualization.
- Evaluate Cloudflare placement separately if the optimized Worker still spends substantial time waiting for Firestore. Keep placement changes only if a separate deployed comparison supports them.

## Capabilities

### New Capabilities

### Modified Capabilities

- `app-hosting` adds measurable performance requirements for Firestore-backed requests in development and on the Workers Free deployment.

## Impact

The change touches the API's Firestore adapter, Planner and Habits repositories, and performance verification tooling. The existing SPA, Hono routes, Firebase Authentication, Firestore rules and document format, and OpenAPI request and response contracts continue to apply.
