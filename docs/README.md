# Documentation

This directory captures the product and engineering context behind the prototype.

## Specs

The files in `docs/specs/` describe intended behavior, API shape, storage decisions, and deployment setup:

- `ai-voice-agent-flow-spec.md` - end-to-end voice check-in flow.
- `backend-api-contracts.md` - HTTP contracts between the frontend and backend.
- `backend-implementation-sequence.md` - planned backend build order.
- `backend-pipeline-overview.md` - high-level backend pipeline.
- `data-storage-security-spec.md` - storage model and security requirements.
- `env-and-db-setup-spec.md` - environment variables and database setup.
- `gemini-bizcrush-workflow-spec.md` - Gemini and BizCrush integration flow.
- `gemini-question-config-spec.md` - question configuration expectations.
- `question-cadence-spec.md` - daily, weekly, and monthly question cadence.

## Plans

The files in `docs/plans/` are dated implementation and design plans. They are useful for understanding why the current code is shaped the way it is, but the specs and source are the better references for current behavior.

## Maintenance

When behavior changes, update the relevant spec in the same change. If a plan is superseded, leave the historical file in place and add a short note to the newer spec or plan that replaces it.
