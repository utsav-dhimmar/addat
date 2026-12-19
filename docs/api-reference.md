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

Run `pnpm --filter @repo/api validate:openapi` to validate the generated YAML
and its operation inventory without starting the dev servers.

Cloudflare's production Worker uses `APP_ENV=production`. Both documentation
paths return HTTP 404 in production, even if the enable flag is set. An existing
non-production Cloudflare environment can opt in using Worker variables
`APP_ENV=staging` and `API_DOCS_ENABLED=true`.

## Weekly planner

Every operation below requires the owner's Firebase bearer token. GET `/api/planner/week` accepts an optional `date=YYYY-MM-DD` and defaults to today in OWNER_TIME_ZONE. The response includes the ISO label, seven dates, text, tasks, active and upcoming schedules, and revisions.

- PATCH `/api/planner/weeks/{monday}` with focus or notes. An empty string clears that field.
- PUT `/api/planner/tasks/{taskId}` with the full dated one-off task. DELETE uses the revision query parameter.
- PUT `/api/planner/templates/{templateId}` creates a weekday template. PATCH schedules a rename or stop.
- PUT `/api/planner/templates/{templateId}/occurrences/{date}` renames, checks, reopens, skips or restores one occurrence.

Supply revision zero and a fresh UUID for creation. Reuse the ID on retry. Occurrences and surviving one-offs also use the returned templateRevision. A 409 means the caller must refresh and compare before retrying. See the generated contract for payloads.

### Storage and rollout

The Worker scopes `planners/{encodedOwnerUid}` to the verified UID. The weeks collection uses Monday dates, templates use UUIDs, and tasks use UUIDs or a template ID paired with its original date. Keep the default single-field index on the string field `tasks.date` for inclusive week reads. Task deletion retains a revision marker without a date or title. Deploy the SPA and Worker together. Firestore rules continue to deny direct client access. These collections are additive and require no conversion of habit or tag records. Roll back both builds together and retain the data.
