# API reference

Use the repository-root `.env` for local Scalar configuration. Start from the
root `.env.example` template if you have no root `.env` yet. Move any
existing Scalar settings from `.dev.vars` into the root `.env` and enable
the reference there.

```dotenv
APP_ENV=development
API_DOCS_ENABLED=true
```

Start both dev servers with `pnpm dev` from the repository root, or restart
them if they are already running. Open `/docs` on the Vite origin. Scalar loads the same-origin
`/openapi.yaml` and sends test requests directly to the API. The session, tag,
and habit operations require a Firebase ID token. The Worker generates the OpenAPI 3.1 document from
the registered Hono operations and shared Zod schemas.

The reference page loads `@scalar/api-reference@1.89.0` from jsDelivr.
When upgrading `@scalar/hono-api-reference`, re-pin the browser script to an
exact release and open `/docs` to confirm it renders and loads the same-origin
`/openapi.yaml`.

Run `pnpm --filter @repo/api validate:openapi` to validate the generated YAML
and its operation inventory without starting the dev servers.

Cloudflare's production Worker uses `APP_ENV=production`. Both documentation
paths return HTTP 404 in production, even if the enable flag is set. An existing
non-production Cloudflare environment can opt in using Worker variables
`APP_ENV=staging` and `API_DOCS_ENABLED=true`.

## Authentication

Send the owner's Firebase ID token as `Authorization: Bearer <token>`. Both
authentication endpoints return `Cache-Control: no-store`.

- GET `/api/auth/session` returns HTTP 200 with the verified UID and any email
  in the token.
- POST `/api/auth/sign-out` takes an empty request body and returns an empty
  HTTP 204 after recording sign-out. Sign out ends the owner's session on every
  device. The Worker isolate that records the sign-out refuses the token
  immediately; another isolate may accept a pre-sign-out token for at most 5
  seconds. The owner must sign in again to access protected data.

Both endpoints return JSON errors with HTTP 401 for a missing, invalid, or
revoked token, HTTP 403 for a valid token belonging to another UID, and HTTP
503 when authorization or its storage is unavailable. Sign-out also returns
503 when the write fails.

The Worker stores the latest sign-out second as the decimal string
`signOutAt` in Firestore at `ownerSessions/{encodedOwnerUid}`. A missing
document means no sign-out is on record. Every protected request rejects a
token whose Firebase `auth_time` is at or before the latest recorded second.

After verifying the token and allowlisted UID, a Worker isolate caches a
successfully read sign-out time (including the absence of a record) for at most
5 seconds, keyed by project and UID. A successful same-isolate sign-out updates
that cache immediately. Failed reads are never cached, expired entries are
never used as a fallback, and missing, invalid or non-owner credentials are
refused before the cache or Firestore is consulted. This bounds cross-device
revocation delay to 5 seconds across isolates.

## Tag assignments

Habits, dated tasks, weekday templates and milestones refer to tags by ID in `tagIds`: zero to five distinct catalog UUIDs, treated as a set. UUID letters are case-insensitive and are stored lowercase. Release the SPA and Worker together, because older clients reject the added fields.

- **Omission preserves.** On an ordinary update, leaving `tagIds` out keeps the saved assignment. An explicit array replaces it, and `[]` clears it.
- **Validation happens in the write.** Every supplied ID is checked against the verified owner's catalog inside the transaction that writes the item, and again on each retry, so a tag deleted by another tab between attempts is still caught. A malformed selection, or one naming a tag that is not in the owner's catalog, returns 400. Nothing about the item is written.
- **Responses list live tags only.** Each read resolves the IDs it returns against the catalog in one batch. An ID whose tag has been deleted is omitted from the response until that assignment is next replaced, and it takes up none of the five slots.
- **A failed lookup is not a deletion.** If the catalog cannot be read, the whole operation returns 503. A response never drops tags because a lookup failed.

The body of the unavailable-tag rejection names the field, so a client can react without parsing the sentence:

```json
{
  "error": "A selected tag is no longer in your catalog. Refresh your tags and review the selection.",
  "field": "tagIds"
}
```

It never says whether the ID exists anywhere, because it may belong to another owner.

Deleting a tag removes the catalog entry and its name reservation only. Assigned items are not rewritten: each keeps the inert ID in storage until the owner next saves its tags, and until then the ID is filtered from responses. A tag created later with the same name is a different tag with a new ID. It appears on no item until the owner selects it.

## Habits

Every operation below requires the owner's Firebase bearer token. A habit is `boolean` or `quantity` and has one entry per owner date. Tags belong to the habit as a whole. They take no part in entries, targets, eligibility, streaks or heatmaps.

- GET `/api/habits` lists every habit, archived ones included, with today's entries. Each summary carries `tagIds` and `tagRevision`.
- POST `/api/habits` with `name` and `type`, plus `target` for a quantity habit.
- PATCH `/api/habits/{habitId}` with exactly one action: `setTarget`, `archive` or `setTags`.
- PUT and DELETE `/api/habits/{habitId}/entries/{date}` record or clear one day's `value`. Entry contracts carry no tags and are unchanged by tag assignment.

Create a quantity habit with two tags. Omit `tagIds` to create an untagged habit.

```json
{
  "name": "Walk 5,000 steps",
  "type": "quantity",
  "target": 5000,
  "tagIds": ["<first-tag-uuid>", "<second-tag-uuid>"]
}
```

Replace the whole set, quoting the `tagRevision` last read for that habit. The response is the updated summary with the next revision.

```json
{ "action": "setTags", "tagIds": ["<tag-uuid>"], "tagRevision": 0 }
```

`[]` clears the tags. `setTags` also works on an archived habit and keeps its original archive date. A `tagRevision` older than the saved one returns 409 and changes nothing: read the habit again, compare, then retry with the current revision. `setTarget` and `archive` carry no tag revision and keep the assignment, so a target edit in one tab and a tag edit in another both persist.

A missing habit returns 404. A `setTarget` on an archived habit returns 409. An entry for a date outside the habit's tracking period returns 400.

## Weekly planner

Every operation below requires the owner's Firebase bearer token. GET `/api/planner/week` accepts an optional `date=YYYY-MM-DD` and defaults to today in OWNER_TIME_ZONE. The response includes the ISO label, seven dates, text, tasks, active and upcoming schedules, and revisions. Every task row carries its effective `tagIds` and a `tagOverride` flag, and every schedule lists its dated `titles` and `tags` changes.

- PATCH `/api/planner/weeks/{monday}` with focus or notes. An empty string clears that field.
- PUT `/api/planner/tasks/{taskId}` with the full dated one-off task. DELETE uses the revision query parameter. An optional `tagIds` replaces the task's tags; leaving it out keeps them.
- PUT `/api/planner/templates/{templateId}` creates a weekday template, untagged unless `tagIds` is supplied. PATCH schedules a rename, a tag change or a stop.
- PUT `/api/planner/templates/{templateId}/occurrences/{date}` renames, checks, reopens, skips, restores, sets or resets the tags of one occurrence.

Supply revision zero and a fresh UUID for creation. Reuse the ID on retry. Occurrences and surviving one-offs also use the returned templateRevision. A 409 means the caller must refresh and compare before retrying. See the generated contract for payloads.

### Tags in the planner

Tags follow the shared [assignment rules](#tag-assignments): zero to five catalog UUIDs, validated in the write and filtered from responses when a tag is deleted.

**Templates.** A selection given at creation applies from the first date. `setTags` replaces the whole set from a matching date covered today or later until the next `setTags`. Titles and tags keep separate change dates, so a rename never changes the tags and a tag change never changes the titles. A request for a date before today, outside coverage or on another weekday returns 400 and alters nothing. A schedule written before tags existed has no `tags` array and reads as untagged.

```json
{
  "revision": 1,
  "date": "2027-02-01",
  "action": "setTags",
  "tagIds": ["<first-tag-uuid>", "<second-tag-uuid>"]
}
```

**Single dates.** An open, unskipped occurrence can replace its tags for that date only. `[]` keeps the date untagged until `resetTags` returns it to the template's tags. Both quote the occurrence `revision` and the template `templateRevision`; an older value for either returns 409. A completed or skipped date rejects both actions until it is reopened or restored.

```json
{ "revision": 0, "templateRevision": 2, "action": "setTags", "tagIds": [] }
{ "revision": 1, "templateRevision": 2, "action": "resetTags" }
```

The row reports an individual selection even when it equals the template's, so the two can be told apart:

```json
{
  "id": "<template-id>_2027-02-08",
  "title": "Plan the week",
  "done": false,
  "templateId": "<template-id>",
  "revision": 2,
  "tagIds": [],
  "tagOverride": true
}
```

**Completion freezes tags.** Completing a date saves the tags in effect, as it saves the title. They do not follow later template changes until the date is reopened, which restores the individual selection when there is one and the template's current defaults otherwise. Renaming, reopening, skipping, restoring and moving a task all keep its selection.

**Stops.** After a stop, an unskipped date survives as a one-off only when it is completed, individually renamed or has its own selection, even an empty one. Skipped and untouched dates disappear. A survivor keeps the title and tags it showed immediately before the stop, and the first save that turns it into a one-off writes those values into its record. Earlier template edits no longer reach it.

### Storage and rollout

The Worker scopes `planners/{encodedOwnerUid}` to the verified UID. The weeks collection uses Monday dates, templates use UUIDs, and tasks use UUIDs or a template ID paired with its original date. Keep the default single-field index on the string field `tasks.date` for inclusive week reads. Task deletion retains a revision marker without a date or title. Deploy the SPA and Worker together. Firestore rules continue to deny direct client access. These collections are additive and require no conversion of habit or tag records. Roll back both builds together and retain the data.

## Yearly milestones

All three operations require the owner's Firebase bearer token. A milestone is independent of the weekly plan.

- GET `/api/planner/milestones?year=2028` returns the year, owner date, time zone and milestones. Omit the year for the current calendar year. Supply four digits from 0100 through 9999.
- PUT `/api/planner/milestones/{milestoneId}` accepts a UUID and a full body with `year`, `title` (1–200 characters), `notes` (up to 10,000 characters or an empty string), `targetDate` (a same-year ISO date or null), `done` and `revision`. Use revision zero to create (201) and the saved revision to replace (200). Both return the new revision. To move, keep the same ID, title, notes and completion and set a new year with a replacement date or null.
- DELETE `/api/planner/milestones/{milestoneId}?revision=2` requires the current positive revision and returns 204.

Reuse the UUID on retry. Refresh and review after 404 (missing record) or 409 (revision conflict or deleted ID). Invalid input returns 400. Authentication and authorization failures return 401 or 403. Calendar or storage failures return 503.

Tags follow the shared [assignment rules](#tag-assignments). `tagIds` is optional on a save: leaving it out keeps the saved selection, an array replaces it and `[]` clears it. Checking, reopening and moving a milestone therefore leave it out. A move must carry the selection as it is: a move that also sends a different `tagIds` returns 400, like a move that changes the title, notes or completion. Each listed milestone carries its current `tagIds`.

Create a milestone with two tags. Omit `tagIds` to create it untagged.

```json
{
  "year": "2028",
  "title": "Run a marathon",
  "notes": "",
  "targetDate": "2028-02-29",
  "done": false,
  "revision": 0,
  "tagIds": ["<first-tag-uuid>", "<second-tag-uuid>"]
}
```

### Storage and rollout

Each `planners/{encodedOwnerUid}/milestones/{uuid}` record stores a JSON string in `data` and a four-digit string in `year`. Keep the default single-field index on `milestones.year` for equality queries. Moving updates both fields in one transaction. Deleting replaces the record with a deletion flag and revision in `data`, removing the year and all user content so a delayed retry cannot recreate it. No existing data needs conversion. Keep direct client access denied. Deploy or roll back the Worker and SPA together, retaining the new collection.
