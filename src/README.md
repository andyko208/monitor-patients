# Source Guide

The source tree separates local development concerns from shared domain logic and the Cloudflare deployment runtime.

## Local Runtime

- `index.ts` loads environment variables, opens SQLite, wires repositories and services, and starts the Fastify server.
- `server.ts` defines the local HTTP API and serves built frontend assets from `dist/public` when available.
- `db/` owns the SQLite schema and repository implementations.

Use this path for local development and tests:

```bash
npm run dev
npm test
```

## Cloudflare Runtime

- `cloudflare/d1Worker.ts` is the Worker entrypoint.
- `migrations/` contains the D1 schema.
- `wrangler.jsonc` configures the Worker, D1 binding, static assets, and non-secret vars.

The Worker duplicates some route handling because it runs against D1 and the Fetch API rather than Fastify and SQLite.

## Shared Application Code

- `services/checkInService.ts` coordinates check-in lifecycle operations.
- `domain/` contains shared domain records, typed values, and dashboard read-model composition.
- `questions/` defines the check-in question sets.
- `gemini/` contains summary generation, prompt construction, Live API token minting, and tool definitions.
- `bizcrush/` contains BizCrush API and WebSocket clients used by the local runtime.

## Frontend

`public/` contains the Vite React app. Its code lives under `public/src/`, with browser-focused tests beside the components, hooks, and utilities they cover.
