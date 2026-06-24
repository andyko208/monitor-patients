# Backend Implementation Sequence Spec

## Purpose

Provide a practical build order for the backend pipeline without implementing it in this pass.

## Phase 1: Project Foundation

Create:

- Runtime config loader.
- Zod env validation.
- API server shell.
- Health endpoint.
- Structured logger with redaction defaults.

Acceptance:

- App starts locally.
- Missing required env variables fail fast.
- Health endpoint returns app version and status.

## Phase 2: Domain Model and Question Sets

Create:

- Cadence enum.
- Question definition schema.
- Daily, weekly, monthly question configs.
- Question set validation.
- Session state machine.

Acceptance:

- Duplicate question order fails validation.
- Session can return first question.
- Session can advance in order.
- Session cannot skip required questions unless policy allows it.

## Phase 3: Persistence

Create:

- Database migrations.
- Repositories for sessions, transcripts, answers, summaries, provider events, and audits.
- Encryption helper for sensitive text fields.

Acceptance:

- Transcript text is encrypted before storage.
- Repositories can write and read decrypted records through service layer.
- Audit event is written for each mutation.

## Phase 4: Gemini Processing

Create:

- Gemini client wrapper.
- Structured output schema.
- Prompt builder.
- Response validator.
- Retry/repair flow for invalid JSON.

Acceptance:

- Given a transcript segment, Gemini output validates against schema.
- Backend rejects illegal next actions.
- Backend stores structured answer and safety signals.

## Phase 5: Voice Session Support

Create one of:

- Gemini Live ephemeral-token endpoint for client-to-Gemini voice sessions.
- Browser transcript ingestion path for simpler MVP.

Acceptance:

- Browser can start a voice session without receiving `GEMINI_API_KEY`.
- Backend receives final transcript segments.
- Typed fallback can submit transcript text.

## Phase 6: BizCrush Summary Worker

Create:

- BizCrush client wrapper.
- Summary job queue.
- Worker.
- Provider event logging.
- Normalized summary persistence.

Acceptance:

- Completing a session queues a BizCrush job.
- Worker sends transcript package to BizCrush.
- Worker stores normalized summary.
- Failure is retryable and visible in provider events.

## Phase 7: Dashboard Read API

Create:

- Session read model composer.
- Patient timeline endpoint.
- Session detail endpoint.

Acceptance:

- Dashboard can fetch sessions by patient.
- Dashboard can fetch transcript, structured answers, summary, and safety signals.
- API does not expose raw provider payloads.

## Phase 8: Verification

Add tests for:

- Question-set validation.
- Session state transitions.
- Gemini output validation.
- Illegal next-action rejection.
- Transcript encryption.
- BizCrush summary normalization.
- Dashboard read model composition.

Manual test:

1. Start a daily check-in.
2. Submit patient transcript.
3. Process with Gemini.
4. Advance through questions.
5. Complete session.
6. Run BizCrush summary worker.
7. Fetch dashboard read model.
