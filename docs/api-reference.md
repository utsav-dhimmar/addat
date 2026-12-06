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
