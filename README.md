# Monitor Patients

Monitor Patients is a prototype for AI-assisted patient check-ins. It gives patients a voice-first check-in flow, stores transcript and structured answer data, and produces a clinician-facing dashboard summary.

The project has two runtimes:

- Local development: Fastify API, SQLite storage, and a Vite React frontend.
- Cloudflare deployment: Worker API, D1 storage, and static assets served through Workers Assets.

## What This Demonstrates

- Voice check-in orchestration with Gemini Live token minting.
- Structured check-in questions for daily, weekly, and monthly cadences.
- Transcript, answer, safety signal, and summary persistence.
- Clinician dashboard read model for reviewing a completed session.
- BizCrush integration for local post-session transcription experiments.
- Specs and implementation plans under [`docs/`](docs/README.md).

## Product Experience

The prototype is organized around two user surfaces:

- Patient check-in: a guided voice-first flow that collects condition-specific answers and transcript segments.
- Clinical review: a dashboard-oriented view that turns the session into structured answers, safety signals, transcript context, and a concise summary.

## Architecture At A Glance

The project separates the prototype into a few clear layers:

- Frontend: a Vite React app under `src/public/`.
- API: Fastify routes for local development in `src/server.ts`.
- Cloudflare runtime: Worker and D1 implementation in `src/cloudflare/d1Worker.ts`.
- Application service: check-in lifecycle coordination in `src/services/checkInService.ts`.
- Domain model: shared records, types, and dashboard read-model composition in `src/domain/`.
- Integrations: Gemini and BizCrush clients under `src/gemini/` and `src/bizcrush/`.
- Persistence: SQLite schema/repositories for local development and D1 migrations for Cloudflare.

## Repository Layout

```text
.
├── docs/                 Product specs and implementation plans
├── migrations/           Cloudflare D1 schema migrations
├── src/
│   ├── bizcrush/         BizCrush archive and live transcription clients
│   ├── cloudflare/       Worker/D1 runtime entrypoint
│   ├── config/           Environment parsing
│   ├── db/               SQLite schema and repositories
│   ├── domain/           Shared domain types and dashboard read model
│   ├── gemini/           Gemini prompt, summary, tool, and token logic
│   ├── public/           React frontend
│   ├── questions/        Check-in question sets
│   ├── services/         Check-in application service
│   ├── index.ts          Local server bootstrap
│   └── server.ts         Fastify routes for local development
├── wrangler.jsonc        Cloudflare Worker, assets, vars, and D1 config
└── package.json          Scripts and dependencies
```

## API Overview

- `GET /healthz`
- `POST /api/check-ins`
- `GET /api/check-ins/:id`
- `POST /api/voice/gemini-live-token`
- `POST /api/check-ins/:id/transcript-segments`
- `POST /api/check-ins/:id/answers`
- `POST /api/check-ins/:id/complete`
- `GET /api/check-ins/:id/dashboard-read-model`
- `POST /api/check-ins/:id/bizcrush-transcription/start` local Fastify runtime only
- `POST /api/check-ins/:id/bizcrush-transcription/audio` local Fastify runtime only

See [`docs/specs/backend-api-contracts.md`](docs/specs/backend-api-contracts.md) for the contract-level details.
